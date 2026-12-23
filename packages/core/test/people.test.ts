import { describe, expect, it } from "vitest";
import {
  birthdayEvent,
  birthdaysBetween,
  changedKeys,
  createPersonSchema,
  fromEvent,
  fromRrule,
  toEvent,
  syncedOf,
  toRrule,
  type Task,
  zonedToUtc,
  type Synced,
} from "../src";

const TZ = "America/Sao_Paulo";
const timed = { date: "2026-03-02", allDay: false, endDate: null, startMin: 22 * 60, endMin: 23 * 60 };

describe("aniversários", () => {
  const people = [
    { name: "Bia", birthday: { day: 29, month: 2, year: 2000 } },
    { name: "Ana", birthday: { day: 1, month: 1, year: null } },
    { name: "Sem data", birthday: null },
  ];

  it("cruza a virada do ano e calcula a idade", () => {
    expect(birthdaysBetween(people, "2026-12-31", "2027-03-01").map((b) => [b.date, b.person.name, b.age])).toEqual([
      ["2027-01-01", "Ana", null],
      ["2027-02-28", "Bia", 27],
    ]);
  });

  it("comemora 29/02 no próprio dia em ano bissexto", () => {
    expect(birthdaysBetween(people, "2028-02-28", "2028-02-29").map((b) => b.date)).toEqual(["2028-02-29"]);
    expect(birthdayEvent(people[0]).recurrence).toEqual(["RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1"]);
  });

  it("recusa datas inexistentes", () => {
    expect(() => createPersonSchema.parse({ name: "X", birthday: { day: 31, month: 4 } })).toThrow();
  });
});

describe("Google Agenda", () => {
  it("converte o horário local para UTC", () => {
    expect(zonedToUtc("2026-03-02", 22 * 60, TZ).toISOString()).toBe("2026-03-03T01:00:00.000Z");
  });

  it("leva e traz uma repetição sem perder nada", () => {
    const rule = fromRrule(["RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20260401T025959Z"], "2026-03-02", TZ)!;
    expect(rule).toMatchObject({ freq: "weekly", weekdays: [1, 3], until: "2026-03-31" });
    const lines = toRrule({ ...rule, exceptions: ["2026-03-04"] }, timed, TZ);
    expect(lines).toEqual([
      "RRULE:FREQ=WEEKLY;WKST=MO;BYDAY=MO,WE;UNTIL=20260401T025900Z",
      `EXDATE;TZID=${TZ}:20260304T220000`,
    ]);
    expect(fromRrule(lines, "2026-03-02", TZ)).toEqual({ ...rule, exceptions: ["2026-03-04"] });
  });

  it("entende a 2ª terça do mês e recusa o que não sabe representar", () => {
    expect(fromRrule(["RRULE:FREQ=MONTHLY;BYDAY=2TU"], "2026-03-10", TZ)?.nth).toEqual({ week: 2, weekday: 2 });
    expect(fromRrule(["RRULE:FREQ=MONTHLY;BYDAY=MO,TU;BYSETPOS=-1"], "2026-03-31", TZ)).toBeNull();
  });

  it("lê um evento de vários dias e um que passa da meia-noite", () => {
    const allDay = fromEvent({ id: "1", start: { date: "2026-05-01" }, end: { date: "2026-05-04" } }, TZ) as Synced;
    expect(allDay.when).toMatchObject({ allDay: true, endDate: "2026-05-03" });
    const night = fromEvent(
      { id: "2", start: { dateTime: "2026-05-01T23:00:00-03:00" }, end: { dateTime: "2026-05-02T01:00:00-03:00" } },
      TZ,
    ) as Synced;
    expect(night.when).toMatchObject({ date: "2026-05-01", startMin: 1380, endMin: 1440 });
  });

  it("começa a série no primeiro dia que a regra alcança", () => {
    const series = {
      title: "Aula",
      description: "",
      location: "",
      date: "2026-03-01", // domingo
      allDay: false,
      startMin: 600,
      endMin: 660,
      recurrence: { freq: "weekly", interval: 1, weekdays: [1], exceptions: ["2026-03-02"], done: [] },
    } as unknown as Task;
    expect(syncedOf(series).when.date).toBe("2026-03-02");
  });

  it("envia só o que mudou", () => {
    const before: Synced = { title: "A", description: "", location: "", when: timed, recurrence: null };
    const after = { ...before, title: "B" };
    expect(changedKeys(before, after)).toEqual(["title"]);
    expect(toEvent(after, ["title"], TZ)).toEqual({ summary: "B" });
  });
});
