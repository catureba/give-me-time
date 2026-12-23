/** Translation between Give Me Time tasks and Google Calendar events. No network here. */
import type { Person } from "./people";
import { daysBetween, occurrenceDates, type Recurrence } from "./recurrence";
import { addDays } from "./time";
import type { Task } from "./task";

/** The parts of a task that exist on both sides. Each key is compared and copied as a whole. */
export interface Synced {
  title: string;
  description: string;
  location: string;
  when: { date: string; allDay: boolean; endDate: string | null; startMin: number | null; endMin: number | null };
  recurrence: Recurrence | null;
}
export type SyncedKey = keyof Synced;
export const SYNCED_KEYS: SyncedKey[] = ["title", "description", "location", "when", "recurrence"];

export interface GoogleTime {
  date?: string | null;
  dateTime?: string | null;
  timeZone?: string;
}

export interface GoogleEvent {
  id: string;
  status?: string;
  eventType?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: GoogleTime;
  end?: GoogleTime;
  originalStartTime?: GoogleTime;
  recurrence?: string[];
  recurringEventId?: string;
  updated?: string;
  attendees?: { self?: boolean; responseStatus?: string }[];
  extendedProperties?: { private?: Record<string, string> };
  transparency?: string;
}

/** Google always shows the start date of a series, so send the first day the rule really falls on. */
function firstDay(t: Task) {
  if (!t.recurrence) return t.date!;
  const rule = { ...t.recurrence, exceptions: [] };
  return occurrenceDates(rule, t.date!, t.date!, addDays(t.date!, 366 * 8))[0] ?? t.date!;
}

export function syncedOf(t: Task): Synced {
  const date = firstDay(t);
  const span = t.allDay && t.endDate ? daysBetween(t.date!, t.endDate) : 0;
  return {
    title: t.title,
    description: t.description,
    location: t.location,
    when: {
      date,
      allDay: !!t.allDay,
      endDate: span > 0 ? addDays(date, span) : null,
      startMin: t.startMin,
      endMin: t.endMin,
    },
    recurrence: t.recurrence ? { ...t.recurrence, done: [] } : null,
  };
}

/** A rule without the fields that are absent or default, so two equal rules compare equal. */
function canonical(key: SyncedKey, value: Synced[SyncedKey]) {
  if (key !== "recurrence" || !value) return JSON.stringify(value);
  const r = value as Recurrence;
  return JSON.stringify([
    r.freq,
    r.interval,
    [...(r.weekdays ?? [])].sort(),
    [...(r.monthDays ?? [])].sort(),
    r.nth ? [r.nth.week, r.nth.weekday] : null,
    r.until ?? null,
    r.count ?? null,
    [...r.exceptions].sort(),
  ]);
}

export const changedKeys = (a: Synced, b: Synced) =>
  SYNCED_KEYS.filter((k) => canonical(k, a[k]) !== canonical(k, b[k]));

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const compact = (date: string) => date.replaceAll("-", "");

/** The UTC instant of a wall-clock time in a time zone. */
export function zonedToUtc(date: string, minute: number, timeZone: string) {
  const wall = Date.parse(`${date}T00:00:00Z`) + minute * 60_000;
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(format.formatToParts(wall).map((x) => [x.type, x.value]));
  const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
  return new Date(wall - (shown - wall));
}

const wallTime = (date: string, minute: number) =>
  minute >= 24 * 60
    ? `${addDays(date, 1)}T00:00:00`
    : `${date}T${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}:00`;

/** The RRULE and EXDATE lines. `keep` are excluded days that Google holds as edited instances. */
export function toRrule(rule: Recurrence, when: Synced["when"], timeZone: string, keep: string[] = []) {
  const parts = [`FREQ=${rule.freq.toUpperCase()}`];
  if (rule.interval > 1) parts.push(`INTERVAL=${rule.interval}`);
  if (rule.freq === "weekly") {
    parts.push("WKST=MO");
    if (rule.weekdays?.length) parts.push(`BYDAY=${rule.weekdays.map((d) => DAYS[d]).join(",")}`);
  }
  if (rule.freq === "monthly") {
    if (rule.nth) parts.push(`BYDAY=${rule.nth.week}${DAYS[rule.nth.weekday]}`);
    else if (rule.monthDays?.length) parts.push(`BYMONTHDAY=${rule.monthDays.join(",")}`);
  }
  if (rule.until) {
    const until = when.allDay
      ? compact(rule.until)
      : zonedToUtc(rule.until, 24 * 60 - 1, timeZone).toISOString().replace(/[-:]|\.\d{3}/g, "");
    parts.push(`UNTIL=${until}`);
  } else if (rule.count) parts.push(`COUNT=${rule.count}`);

  const lines = [`RRULE:${parts.join(";")}`];
  const skipped = rule.exceptions.filter((d) => !keep.includes(d)).sort();
  if (skipped.length) {
    lines.push(
      when.allDay
        ? `EXDATE;VALUE=DATE:${skipped.map(compact).join(",")}`
        : `EXDATE;TZID=${timeZone}:${skipped.map((d) => compact(wallTime(d, when.startMin!)).replaceAll(":", "")).join(",")}`,
    );
  }
  return lines;
}

const dashed = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;

/** The local day of an RRULE or EXDATE value: a date, a UTC instant or a local time. */
function localDay(value: string, timeZone: string) {
  if (!value.endsWith("Z")) return dashed(value);
  const iso = `${dashed(value)}T${value.slice(9, 11)}:${value.slice(11, 13)}:${value.slice(13, 15)}Z`;
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
}

/** The app's rule for an event's recurrence lines, or null when the app cannot express it. */
export function fromRrule(lines: string[], start: string, timeZone: string): Recurrence | null {
  const rules = lines.filter((l) => l.startsWith("RRULE:"));
  if (rules.length !== 1 || lines.some((l) => l.startsWith("RDATE") || l.startsWith("EXRULE"))) return null;
  const r = Object.fromEntries(rules[0].slice(6).split(";").map((p) => p.split("=")));
  const freqs: Record<string, Recurrence["freq"]> = { DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly", YEARLY: "yearly" };
  const freq = freqs[r.FREQ];
  const interval = Number(r.INTERVAL ?? 1);
  if (!freq || interval > 99) return null;
  const known = ["FREQ", "INTERVAL", "WKST", "UNTIL", "COUNT", "BYDAY", "BYMONTHDAY", "BYMONTH"];
  if (Object.keys(r).some((k) => !known.includes(k)) || Number(r.COUNT ?? 0) > 1000) return null;

  const rule: Recurrence = { freq, interval, until: null, count: null, exceptions: [], done: [] };
  const byDay: string[] = r.BYDAY?.split(",") ?? [];
  if (freq === "weekly") {
    if (r.BYMONTHDAY || r.BYMONTH || byDay.some((d) => !DAYS.includes(d))) return null;
    if (byDay.length) rule.weekdays = byDay.map((d) => DAYS.indexOf(d));
  } else if (freq === "monthly") {
    if (r.BYMONTH || (byDay.length && r.BYMONTHDAY)) return null;
    if (byDay.length) {
      const m = /^(-1|\+?[1-4])(SU|MO|TU|WE|TH|FR|SA)$/.exec(byDay[0]);
      if (byDay.length > 1 || !m) return null;
      rule.nth = { week: Number(m[1]) as 1, weekday: DAYS.indexOf(m[2]) };
    } else if (r.BYMONTHDAY) {
      rule.monthDays = r.BYMONTHDAY.split(",").map(Number);
      if (rule.monthDays!.some((d) => !d || d < -1 || d > 31)) return null;
    }
  } else if (freq === "yearly") {
    // Only "every year on the start date".
    if (byDay.length) return null;
    if (r.BYMONTH && Number(r.BYMONTH) !== Number(start.slice(5, 7))) return null;
    if (r.BYMONTHDAY && Number(r.BYMONTHDAY) !== Number(start.slice(8))) return null;
  } else if (byDay.length || r.BYMONTHDAY || r.BYMONTH) return null;

  if (r.UNTIL) rule.until = localDay(r.UNTIL, timeZone);
  else if (r.COUNT) rule.count = Number(r.COUNT);
  for (const line of lines.filter((l) => l.startsWith("EXDATE"))) {
    rule.exceptions.push(...line.slice(line.indexOf(":") + 1).split(",").map((v) => localDay(v, timeZone)));
  }
  return rule;
}

/** Google descriptions may carry HTML. */
export const plainText = (html: string) =>
  /<\/?(br|p|div|a|b|i|u|ul|ol|li|span|h\d|strong|em)\b[^>]*>/i.test(html)
    ? html
        .replace(/<br\s*\/?>|<\/(p|div|li|h\d)>/gi, "\n")
        .replace(/<li[^>]*>/gi, "- ")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, "&")
        .trim()
    : html;

const minuteOf = (dateTime: string) => Number(dateTime.slice(11, 13)) * 60 + Number(dateTime.slice(14, 16));

/**
 * The day and hours of an event, whose times must already be in the app's time zone.
 * The app has no events across midnight: those are cut at 24:00 on the first day.
 */
export function eventWhen(e: GoogleEvent): Synced["when"] | null {
  if (e.start?.date) {
    const last = e.end?.date ? addDays(e.end.date, -1) : e.start.date;
    return { date: e.start.date, allDay: true, endDate: last > e.start.date ? last : null, startMin: null, endMin: null };
  }
  if (!e.start?.dateTime || !e.end?.dateTime) return null;
  const date = e.start.dateTime.slice(0, 10);
  const startMin = minuteOf(e.start.dateTime);
  const endMin = e.end.dateTime.slice(0, 10) > date ? 24 * 60 : Math.max(minuteOf(e.end.dateTime), startMin + 1);
  return { date, allDay: false, endDate: null, startMin, endMin };
}

export function fromEvent(e: GoogleEvent, timeZone: string): Synced | "unsupported" | null {
  const when = eventWhen(e);
  if (!when) return null;
  let recurrence: Recurrence | null = null;
  if (e.recurrence?.length) {
    recurrence = fromRrule(e.recurrence, when.date, timeZone);
    if (!recurrence) return "unsupported";
  }
  return {
    title: (e.summary ?? "").trim().slice(0, 200) || "(sem título)",
    description: plainText(e.description ?? "").slice(0, 20_000),
    location: (e.location ?? "").trim().slice(0, 200),
    when,
    recurrence,
  };
}

/** The body to send to Google, holding only the given parts. */
export function toEvent(synced: Synced, keys: SyncedKey[], timeZone: string, keep: string[] = []) {
  const body: Record<string, unknown> = {};
  if (keys.includes("title")) body.summary = synced.title;
  if (keys.includes("description")) body.description = synced.description;
  if (keys.includes("location")) body.location = synced.location;
  const w = synced.when;
  if (keys.includes("when")) {
    // The unused field is sent as null so a patch can turn a timed event into an all-day one.
    body.start = w.allDay
      ? { date: w.date, dateTime: null }
      : { dateTime: wallTime(w.date, w.startMin!), timeZone, date: null };
    body.end = w.allDay
      ? { date: addDays(w.endDate ?? w.date, 1), dateTime: null }
      : { dateTime: wallTime(w.date, w.endMin!), timeZone, date: null };
  }
  if (keys.includes("recurrence") || (keys.includes("when") && synced.recurrence)) {
    body.recurrence = synced.recurrence ? toRrule(synced.recurrence, w, timeZone, keep) : [];
  }
  return body;
}

/** A birthday as a yearly all-day event. BYMONTHDAY=-1 keeps 29/02 on the last day of February. */
export function birthdayEvent(person: Pick<Person, "name" | "birthday">) {
  const b = person.birthday!;
  const date = `${b.year ?? 2000}-${String(b.month).padStart(2, "0")}-${String(b.day).padStart(2, "0")}`;
  const leap = b.month === 2 && b.day === 29;
  return {
    summary: `🎂 Aniversário de ${person.name}`,
    start: { date },
    end: { date: addDays(date, 1) },
    recurrence: [leap ? "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1" : "RRULE:FREQ=YEARLY"],
    transparency: "transparent",
  };
}
