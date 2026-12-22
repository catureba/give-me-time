import { z } from "zod";
import { dateSchema } from "./date";
import { addDays } from "./time";

export const FREQUENCIES = ["daily", "weekly", "monthly", "yearly"] as const;
export const WEEKDAY_LABEL = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Weekdays are 0 (Sunday) to 6. A month day of -1 is the last day; a week of -1 is the last one. */
export const recurrenceSchema = z.object({
  freq: z.enum(FREQUENCIES),
  interval: z.number().int().min(1).max(99).default(1),
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  monthDays: z.array(z.number().int().min(-1).max(31).refine((d) => d !== 0)).max(31).optional(),
  nth: z
    .object({
      week: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(-1)]),
      weekday: z.number().int().min(0).max(6),
    })
    .optional(),
  until: dateSchema.nullable().optional(),
  count: z.number().int().min(1).max(1000).nullable().optional(),
  /** Days removed from the series, and days already completed. Managed by the server. */
  exceptions: z.array(dateSchema).default([]),
  done: z.array(dateSchema).default([]),
});

export type Recurrence = z.infer<typeof recurrenceSchema>;

const DAY_MS = 86_400_000;
const utc = (date: string) => new Date(`${date}T00:00:00Z`);
export const daysBetween = (from: string, to: string) => (utc(to).getTime() - utc(from).getTime()) / DAY_MS;
const monday = (date: string) => addDays(date, -((utc(date).getUTCDay() + 6) % 7));

function matches(rule: Recurrence, start: string, date: string) {
  const s = utc(start);
  const d = utc(date);
  const weekday = d.getUTCDay();
  const monthLength = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  const months = (d.getUTCFullYear() - s.getUTCFullYear()) * 12 + d.getUTCMonth() - s.getUTCMonth();

  switch (rule.freq) {
    case "daily":
      return daysBetween(start, date) % rule.interval === 0;
    case "weekly": {
      const days = rule.weekdays?.length ? rule.weekdays : [s.getUTCDay()];
      return days.includes(weekday) && (daysBetween(monday(start), monday(date)) / 7) % rule.interval === 0;
    }
    case "monthly": {
      if (months % rule.interval !== 0) return false;
      if (rule.nth) {
        if (weekday !== rule.nth.weekday) return false;
        return rule.nth.week === -1
          ? d.getUTCDate() + 7 > monthLength
          : Math.ceil(d.getUTCDate() / 7) === rule.nth.week;
      }
      const days = rule.monthDays?.length ? rule.monthDays : [s.getUTCDate()];
      // A day the month does not have (31 in April) is skipped, as calendars do.
      return days.some((m) => (m === -1 ? monthLength : m) === d.getUTCDate());
    }
    case "yearly":
      return (
        d.getUTCMonth() === s.getUTCMonth() &&
        d.getUTCDate() === s.getUTCDate() &&
        (d.getUTCFullYear() - s.getUTCFullYear()) % rule.interval === 0
      );
  }
}

/** Days of a series within [from, to], both included. `count` counts from the start of the series. */
export function occurrenceDates(rule: Recurrence, start: string, from: string, to: string) {
  const end = rule.until && rule.until < to ? rule.until : to;
  const out: string[] = [];
  let seen = 0;
  // Without a count there is no need to walk the days before the range.
  for (let date = rule.count || from < start ? start : from; date <= end; date = addDays(date, 1)) {
    if (!matches(rule, start, date)) continue;
    if (rule.count && ++seen > rule.count) break;
    if (date >= from && !rule.exceptions.includes(date)) out.push(date);
  }
  return out;
}

const short = (date: string) => date.split("-").reverse().join("/");
const list = (items: (string | number)[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} e ${items.at(-1)}`;

/** The rule in Portuguese, for screens and for the AI. */
export function describeRecurrence(rule: Recurrence, start: string) {
  const every = rule.interval > 1;
  const n = rule.interval;
  const s = utc(start);
  let text: string;
  if (rule.freq === "daily") text = every ? `A cada ${n} dias` : "Todos os dias";
  else if (rule.freq === "weekly") {
    const days = [...(rule.weekdays?.length ? rule.weekdays : [s.getUTCDay()])].sort();
    text = `${every ? `A cada ${n} semanas` : "Toda semana"}: ${list(days.map((d) => WEEKDAY_LABEL[d]))}`;
  } else if (rule.freq === "monthly") {
    const base = every ? `A cada ${n} meses` : "Todo mês";
    if (rule.nth) {
      const order = rule.nth.week === -1 ? "último(a)" : `${rule.nth.week}º(ª)`;
      text = `${base}: ${order} ${WEEKDAY_LABEL[rule.nth.weekday]}`;
    } else {
      const days = rule.monthDays?.length ? rule.monthDays : [s.getUTCDate()];
      text = `${base}: ${list(days.map((d) => (d === -1 ? "último dia" : `dia ${d}`)))}`;
    }
  } else {
    text = `${every ? `A cada ${n} anos` : "Todo ano"} em ${short(start).slice(0, 5)}`;
  }
  if (rule.until) text += `, até ${short(rule.until)}`;
  else if (rule.count) text += `, ${rule.count} vezes`;
  return text;
}
