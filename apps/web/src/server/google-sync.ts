import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { z } from "zod";
import {
  SYNCED_KEYS,
  addDays,
  birthdayEvent,
  changedKeys,
  createTaskSchema,
  fromEvent,
  syncedOf,
  toEvent,
  zonedNow,
  zonedToUtc,
  type GoogleEvent,
  type Synced,
  type SyncedKey,
  type Task,
} from "@gmt/core";
import { TIME_ZONE } from "./config";
import { sha256 } from "./crypto";
import { getDb } from "./db";
import { UserError } from "./errors";
import { GoogleError, accessToken, calendarApi, decrypt, encrypt, googleConfigured, listCalendars, revoke } from "./google";
import { googleLinks, googleSync, history, people, tasks } from "./schema";

const ID = "main";
/** Imported: ordinary events only. Contact birthdays and working places are not tasks. */
const EVENT_TYPES = ["default", "fromGmail", "focusTime", "outOfOffice"];
const EXPORT_PAST_DAYS = 30;

type Config = typeof googleSync.$inferSelect;
type Link = typeof googleLinks.$inferSelect;

export interface Report {
  imported: number;
  exported: number;
  removed: number;
  skipped: string[];
  errors: string[];
}

const now = () => new Date().toISOString();

async function config(): Promise<Config | undefined> {
  const db = await getDb();
  const [row] = await db.select().from(googleSync).where(eq(googleSync.id, ID));
  return row;
}

async function setConfig(values: Partial<Config>) {
  const db = await getDb();
  await db.update(googleSync).set(values).where(eq(googleSync.id, ID));
}

export async function getStatus() {
  const row = await config();
  const base = { configured: googleConfigured(), connected: !!row };
  if (!row) return base;
  let calendars: Awaited<ReturnType<typeof listCalendars>> = [];
  let error = "";
  try {
    calendars = await listCalendars(await accessToken(decrypt(row.refreshToken)));
  } catch (e) {
    error = (e as Error).message;
  }
  return {
    ...base,
    calendars,
    error,
    calendarId: row.calendarId,
    direction: row.direction,
    birthdays: row.birthdays,
    lastSyncAt: row.lastSyncAt,
    report: row.lastReport ? (JSON.parse(row.lastReport) as Report) : null,
  };
}

/** Saves a new connection. Nothing is synced until the user picks a direction. */
export async function connect(refreshToken: string, access: string) {
  const calendars = await listCalendars(access);
  const current = await config();
  const calendarId = calendars.some((c) => c.id === current?.calendarId)
    ? current!.calendarId
    : (calendars.find((c) => c.primary) ?? calendars[0])?.id;
  if (!calendarId) throw new UserError("Essa conta não tem agenda em que se possa escrever");
  const values = { refreshToken: encrypt(refreshToken), calendarId, syncToken: null, lockedUntil: null };
  const db = await getDb();
  await db.insert(googleSync).values({ id: ID, ...values }).onConflictDoUpdate({ target: googleSync.id, set: values });
}

/** The pairs are kept, so reconnecting the same calendar does not duplicate anything. */
export async function disconnect() {
  const row = await config();
  if (!row) return;
  await revoke(decrypt(row.refreshToken)).catch(() => {});
  const db = await getDb();
  await db.delete(googleSync).where(eq(googleSync.id, ID));
}

const settings = z
  .object({
    calendarId: z.string().min(1).max(300),
    direction: z.enum(["off", "import", "export", "both"]),
    birthdays: z.boolean(),
  })
  .partial();

export async function updateSettings(input: unknown) {
  const patch = settings.parse(input);
  const row = await config();
  if (!row) throw new UserError("Conecte o Google primeiro");
  // A new calendar or direction reads everything again.
  const reread =
    (patch.calendarId && patch.calendarId !== row.calendarId) || (patch.direction && patch.direction !== row.direction);
  await setConfig({ ...patch, ...(reread && { syncToken: null }) });
}

/** Keeps two runs, or two containers during a deploy, from creating the same things twice. */
async function lock() {
  const db = await getDb();
  const rows = await db
    .update(googleSync)
    .set({ lockedUntil: new Date(Date.now() + 10 * 60_000).toISOString() })
    .where(and(eq(googleSync.id, ID), or(isNull(googleSync.lockedUntil), lt(googleSync.lockedUntil, now()))))
    .returning({ id: googleSync.id });
  return rows.length === 1;
}

class Run {
  report: Report = { imported: 0, exported: 0, removed: 0, skipped: [], errors: [] };
  private links = new Map<string, Link>();
  private tasks = new Map<string, Task>();
  private path: string;

  constructor(
    private cfg: Config,
    private access: string,
  ) {
    this.path = `/calendars/${encodeURIComponent(cfg.calendarId)}/events`;
  }

  async load() {
    const db = await getDb();
    const links = await db.select().from(googleLinks).where(eq(googleLinks.calendarId, this.cfg.calendarId));
    this.links = new Map(links.map((l) => [l.key, l]));
    this.tasks = new Map((await db.select().from(tasks)).map((t) => [t.id, t]));
  }

  private byEvent(eventId: string) {
    return [...this.links.values()].find((l) => l.eventId === eventId);
  }

  private async putLink(link: Omit<Link, "calendarId">) {
    const row = { ...link, calendarId: this.cfg.calendarId };
    const db = await getDb();
    await db
      .insert(googleLinks)
      .values(row)
      .onConflictDoUpdate({ target: [googleLinks.calendarId, googleLinks.key], set: row });
    this.links.set(row.key, row);
  }

  private async dropLink(key: string) {
    const db = await getDb();
    await db.delete(googleLinks).where(and(eq(googleLinks.calendarId, this.cfg.calendarId), eq(googleLinks.key, key)));
    this.links.delete(key);
  }

  private async saveTask(task: Task, action: string, isNew = false) {
    const db = await getDb();
    if (isNew) await db.insert(tasks).values(task);
    else await db.update(tasks).set(task).where(eq(tasks.id, task.id));
    await db.insert(history).values({ taskId: task.id, action, at: now() });
    this.tasks.set(task.id, task);
  }

  private newTask(remote: Synced): Task {
    const { when } = remote;
    const at = now();
    const minutes = when.allDay ? 30 : when.endMin! - when.startMin!;
    const data = createTaskSchema.parse({
      title: remote.title,
      description: remote.description,
      location: remote.location,
      ...when,
      recurrence: remote.recurrence,
      estimateMin: Math.min(Math.max(minutes, 5), 12 * 60),
    });
    return {
      ...data,
      id: randomUUID(),
      status: "pending",
      origin: "google",
      startedAt: null,
      completedAt: null,
      trashedAt: null,
      createdAt: at,
      updatedAt: at,
    };
  }

  /** Moves a task to the trash because its event is gone. */
  private async removeFor(link: Link) {
    const task = this.tasks.get(link.key);
    const allowed = link.owner === "google" || this.cfg.direction === "both";
    if (task && !task.trashedAt && allowed) {
      await this.saveTask({ ...task, trashedAt: now(), updatedAt: now() }, "excluída no Google Agenda");
      this.report.removed++;
    }
    await this.dropLink(link.key);
  }

  /** Takes a day out of a series, on both the task and what was last seen of it. */
  private async except(seriesLink: Link, day: string) {
    const series = this.tasks.get(seriesLink.key);
    const rule = series?.recurrence;
    if (!series || !rule) return;
    if (!rule.exceptions.includes(day)) {
      await this.saveTask(
        { ...series, recurrence: { ...rule, exceptions: [...rule.exceptions, day] }, updatedAt: now() },
        `dia ${day} alterado no Google Agenda`,
      );
    }
    const seen = seriesLink.snapshot as Synced;
    if (seen.recurrence && !seen.recurrence.exceptions.includes(day)) {
      seen.recurrence.exceptions.push(day);
      await this.putLink(seriesLink);
    }
  }

  /** Brings one changed event into the app. */
  async pull(event: GoogleEvent) {
    const link = this.byEvent(event.id);
    const gmtKey = event.extendedProperties?.private?.gmtKey;
    // People are the source of birthdays; they never come back from the calendar.
    if (gmtKey?.startsWith("birthday:") || link?.key.startsWith("birthday:")) return;
    if (event.eventType && !EVENT_TYPES.includes(event.eventType)) return;

    const cancelled =
      event.status === "cancelled" || !!event.attendees?.some((a) => a.self && a.responseStatus === "declined");
    const master = event.recurringEventId ? this.byEvent(event.recurringEventId) : undefined;
    const day = (event.originalStartTime?.date ?? event.originalStartTime?.dateTime)?.slice(0, 10);

    if (cancelled) {
      if (link) await this.removeFor(link);
      // Edited days go with their series.
      for (const child of [...this.links.values()].filter((l) => l.seriesEventId === event.id)) {
        await this.removeFor(child);
      }
      if (!link && master && day && (master.owner === "google" || this.cfg.direction === "both")) {
        await this.except(master, day);
      }
      return;
    }

    const remote = fromEvent(event, TIME_ZONE);
    if (!remote) return;
    if (remote === "unsupported") {
      this.report.skipped.push(`${event.summary ?? "(sem título)"}: repetição que o app não representa`);
      return;
    }

    if (link) return this.merge(link, remote, event.updated ?? "");

    if (event.recurringEventId) {
      // An edited day of a series the app does not have, or that was already changed here.
      const rule = master && this.tasks.get(master.key)?.recurrence;
      if (!master || !rule || !day || rule.exceptions.includes(day)) return;
      const task = this.newTask({ ...remote, recurrence: null });
      await this.saveTask(task, "importada do Google Agenda", true);
      await this.putLink({
        key: task.id,
        eventId: event.id,
        owner: master.owner,
        snapshot: syncedOf(task),
        seriesEventId: event.recurringEventId,
        day,
      });
      await this.except(master, day);
      this.report.imported++;
      return;
    }

    // An event this app created, whose pair was lost.
    const own = gmtKey ? this.tasks.get(gmtKey) : undefined;
    if (own && !this.links.has(own.id)) {
      return this.putLink({ key: own.id, eventId: event.id, owner: "gmt", snapshot: remote, seriesEventId: null, day: null });
    }
    const task = this.newTask(remote);
    await this.saveTask(task, "importada do Google Agenda", true);
    await this.putLink({
      key: task.id,
      eventId: event.id,
      owner: "google",
      snapshot: syncedOf(task),
      seriesEventId: null,
      day: null,
    });
    this.report.imported++;
  }

  /** Three-way merge: each part follows the side that changed it; if both did, the newest wins. */
  private async merge(link: Link, remote: Synced, remoteUpdated: string) {
    const task = this.tasks.get(link.key);
    if (!task || task.trashedAt || task.date === null) return;
    const seen = link.snapshot as Synced;
    // Days removed one by one arrive apart from the series, so they are only ever added.
    if (remote.recurrence) {
      remote.recurrence.exceptions = [
        ...new Set([...remote.recurrence.exceptions, ...(seen.recurrence?.exceptions ?? [])]),
      ].sort();
    }
    const changed = changedKeys(seen, remote);
    if (!changed.length) return;
    const local = changedKeys(seen, syncedOf(task));
    const localIsNewer = this.cfg.direction === "both" && Date.parse(task.updatedAt) > Date.parse(remoteUpdated);
    const take = changed.filter((k) => !(localIsNewer && local.includes(k)));

    const next: Task = { ...task, updatedAt: now() };
    for (const k of take) {
      if (k === "when") Object.assign(next, remote.when);
      else if (k === "recurrence") {
        next.recurrence = remote.recurrence && { ...remote.recurrence, done: task.recurrence?.done ?? [] };
      } else next[k] = remote[k];
    }
    if (take.length) {
      await this.saveTask(next, "alterada no Google Agenda");
      this.report.imported++;
    }
    const snapshot = { ...seen, ...Object.fromEntries(changed.map((k) => [k, remote[k]])) };
    await this.putLink({ ...link, snapshot });
  }

  private async remove(link: Link) {
    try {
      await calendarApi(this.access, "DELETE", `${this.path}/${link.eventId}`);
    } catch (e) {
      if (!(e instanceof GoogleError && [404, 410].includes(e.status))) throw e;
    }
    await this.dropLink(link.key);
    this.report.removed++;
  }

  /** Creates the event under an id derived from the key, so a retry never makes a second one. */
  private async insert(key: string, body: Record<string, unknown>) {
    const id = sha256(`${this.cfg.calendarId}:${key}`).slice(0, 48);
    // The nulls only make sense in a patch, to clear the other kind of time.
    const filled = JSON.parse(JSON.stringify(body, (_, v) => v ?? undefined));
    const full = { ...filled, extendedProperties: { private: { gmtKey: key } } };
    try {
      await calendarApi(this.access, "POST", this.path, { id, ...full });
    } catch (e) {
      // The id existed before, possibly deleted: bring it back.
      if (!(e instanceof GoogleError && e.status === 409)) throw e;
      await calendarApi(this.access, "PATCH", `${this.path}/${id}`, { ...full, status: "confirmed" });
    }
    return id;
  }

  private async update(link: Link, body: Record<string, unknown>, whole: Record<string, unknown>) {
    try {
      await calendarApi(this.access, "PATCH", `${this.path}/${link.eventId}`, { ...body, status: "confirmed" });
      return link.eventId;
    } catch (e) {
      if (!(e instanceof GoogleError && [404, 410].includes(e.status))) throw e;
      return this.insert(link.key, whole);
    }
  }

  async pushTask(task: Task, since: string) {
    const link = this.links.get(task.id);
    if (task.date === null || task.trashedAt) return;
    const local = syncedOf(task);
    if (!link) {
      // What came from another calendar is not copied into this one.
      if (task.status === "archived" || task.origin === "google") return;
      if (!task.recurrence && (task.endDate ?? task.date) < since) return;
      const eventId = await this.insert(task.id, toEvent(local, SYNCED_KEYS, TIME_ZONE));
      await this.putLink({ key: task.id, eventId, owner: "gmt", snapshot: local, seriesEventId: null, day: null });
    } else {
      const changed: SyncedKey[] = changedKeys(link.snapshot as Synced, local);
      if (!changed.length) return;
      // Days edited in Google are exceptions here but must not be cancelled there.
      const keep = [...this.links.values()].filter((l) => l.seriesEventId === link.eventId).map((l) => l.day!);
      const eventId = await this.update(
        link,
        toEvent(local, changed, TIME_ZONE, keep),
        toEvent(local, SYNCED_KEYS, TIME_ZONE, keep),
      );
      await this.putLink({ ...link, eventId, snapshot: local });
    }
    this.report.exported++;
  }

  async push() {
    const db = await getDb();
    const since = addDays(zonedNow(TIME_ZONE).date, -EXPORT_PAST_DAYS);
    const attempt = async (label: string, work: () => Promise<unknown>) => {
      try {
        await work();
      } catch (e) {
        this.report.errors.push(`${label}: ${(e as Error).message}`);
      }
    };

    for (const task of this.tasks.values()) await attempt(task.title, () => this.pushTask(task, since));

    const everyone = this.cfg.birthdays ? await db.select().from(people) : [];
    const wanted = new Map(everyone.filter((p) => p.birthday).map((p) => [`birthday:${p.id}`, p]));
    for (const [key, person] of wanted) {
      await attempt(`Aniversário de ${person.name}`, async () => {
        const body = birthdayEvent(person);
        const link = this.links.get(key);
        if (link && JSON.stringify(link.snapshot) === JSON.stringify(body)) return;
        const eventId = link ? await this.update(link, body, body) : await this.insert(key, body);
        await this.putLink({ key, eventId, owner: "gmt", snapshot: body, seriesEventId: null, day: null });
        this.report.exported++;
      });
    }

    for (const link of [...this.links.values()]) {
      const task = this.tasks.get(link.key);
      const gone = link.key.startsWith("birthday:")
        ? !wanted.has(link.key)
        : !task || !!task.trashedAt || task.date === null;
      // Sending only, the app never deletes an event it did not create.
      if (!gone || (this.cfg.direction === "export" && link.owner !== "gmt")) continue;
      await attempt("Excluir evento", () => this.remove(link));
    }
  }

  /** Applies what changed in Google since the last run. Returns the point to resume from. */
  async pullAll(): Promise<string | null> {
    const events: GoogleEvent[] = [];
    let page = "";
    let syncToken = "";
    do {
      const query = new URLSearchParams({ maxResults: "250", showDeleted: "true", timeZone: TIME_ZONE });
      if (this.cfg.syncToken) query.set("syncToken", this.cfg.syncToken);
      // The first reading starts today: old events would only pile up as past tasks.
      else query.set("timeMin", zonedToUtc(zonedNow(TIME_ZONE).date, 0, TIME_ZONE).toISOString());
      if (page) query.set("pageToken", page);
      const data = await calendarApi<{ items?: GoogleEvent[]; nextPageToken?: string; nextSyncToken?: string }>(
        this.access,
        "GET",
        `${this.path}?${query}`,
      );
      events.push(...(data.items ?? []));
      page = data.nextPageToken ?? "";
      syncToken = data.nextSyncToken ?? syncToken;
    } while (page);

    // Series first: an edited day needs its series to exist.
    events.sort((a, b) => Number(!!a.recurringEventId) - Number(!!b.recurringEventId));
    for (const event of events) {
      try {
        await this.pull(event);
      } catch (e) {
        this.report.errors.push(`${event.summary ?? event.id}: ${(e as Error).message}`);
      }
    }
    // With failures, the same changes are read again next time.
    return this.report.errors.length ? this.cfg.syncToken : syncToken || null;
  }
}

/** One full pass in the chosen direction. Returns null when there is nothing to do. */
export async function sync(): Promise<Report | null> {
  const first = await config();
  if (!first || first.direction === "off" || !googleConfigured()) return null;
  if (!(await lock())) throw new UserError("A sincronização já está em andamento", 409);
  try {
    const cfg = (await config())!;
    const run = new Run(cfg, await accessToken(decrypt(cfg.refreshToken)));
    await run.load();
    let syncToken = cfg.syncToken;
    if (cfg.direction !== "export") {
      try {
        syncToken = await run.pullAll();
      } catch (e) {
        // Google forgot the resume point: read everything again.
        if (!(e instanceof GoogleError && e.status === 410)) throw e;
        cfg.syncToken = null;
        syncToken = await run.pullAll();
      }
    }
    if (cfg.direction !== "import") await run.push();
    const report = {
      ...run.report,
      skipped: run.report.skipped.slice(0, 10),
      errors: run.report.errors.slice(0, 10),
    };
    // The settings may have changed while running; then the next run starts over.
    const after = await config();
    const same = after?.calendarId === cfg.calendarId && after.direction === cfg.direction;
    await setConfig({ ...(same && { syncToken }), lastSyncAt: now(), lastReport: JSON.stringify(report) });
    return report;
  } catch (e) {
    const message = e instanceof GoogleError ? `Google: ${e.message}` : (e as Error).message;
    await setConfig({
      lastReport: JSON.stringify({ imported: 0, exported: 0, removed: 0, skipped: [], errors: [message] }),
    });
    throw e instanceof GoogleError ? new UserError(message, 502) : e;
  } finally {
    await setConfig({ lockedUntil: null });
  }
}
