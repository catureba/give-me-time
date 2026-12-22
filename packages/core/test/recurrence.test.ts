import { describe, expect, it } from "vitest";
import { describeRecurrence, occurrenceDates, recurrenceSchema, scheduleError } from "../src/index.ts";

const rule = (r: object) => recurrenceSchema.parse(r);
const dates = (r: object, start: string, from: string, to: string) => occurrenceDates(rule(r), start, from, to);

describe("recurrence", () => {
  it("every Monday from March to April", () => {
    const got = dates({ freq: "weekly", weekdays: [1], until: "2027-04-30" }, "2027-03-01", "2027-01-01", "2027-12-31");
    expect(got).toHaveLength(9);
    expect([got[0], got.at(-1)]).toEqual(["2027-03-01", "2027-04-26"]);
  });

  it("every 10th, and skips months without the day", () => {
    expect(dates({ freq: "monthly", monthDays: [10] }, "2027-01-01", "2027-01-01", "2027-03-31")).toEqual([
      "2027-01-10", "2027-02-10", "2027-03-10",
    ]);
    expect(dates({ freq: "monthly" }, "2027-01-31", "2027-01-01", "2027-04-30")).toEqual(["2027-01-31", "2027-03-31"]);
    expect(dates({ freq: "monthly", monthDays: [-1] }, "2027-01-01", "2027-02-01", "2027-02-28")).toEqual(["2027-02-28"]);
  });

  it("nth and last weekday of the month", () => {
    expect(dates({ freq: "monthly", nth: { week: 2, weekday: 2 } }, "2027-03-01", "2027-03-01", "2027-04-30")).toEqual([
      "2027-03-09", "2027-04-13",
    ]);
    expect(dates({ freq: "monthly", nth: { week: -1, weekday: 5 } }, "2027-03-01", "2027-03-01", "2027-03-31")).toEqual([
      "2027-03-26",
    ]);
  });

  it("intervals, counts and exceptions", () => {
    expect(dates({ freq: "weekly", interval: 2, weekdays: [1, 3] }, "2027-03-01", "2027-03-01", "2027-03-21")).toEqual([
      "2027-03-01", "2027-03-03", "2027-03-15", "2027-03-17",
    ]);
    // The count runs from the start of the series, even when the range begins later.
    expect(dates({ freq: "daily", count: 3 }, "2027-03-01", "2027-03-02", "2027-03-31")).toEqual(["2027-03-02", "2027-03-03"]);
    expect(dates({ freq: "daily", exceptions: ["2027-03-02"] }, "2027-03-01", "2027-03-01", "2027-03-03")).toEqual([
      "2027-03-01", "2027-03-03",
    ]);
    expect(dates({ freq: "yearly" }, "2027-03-05", "2028-01-01", "2029-12-31")).toEqual(["2028-03-05", "2029-03-05"]);
  });

  it("is described in Portuguese and needs a start date", () => {
    expect(describeRecurrence(rule({ freq: "weekly", weekdays: [1, 2] }), "2027-03-01")).toBe("Toda semana: segunda e terça");
    expect(scheduleError({ date: null, startMin: null, endMin: null, recurrence: rule({ freq: "daily" }) })).toBeTruthy();
    expect(scheduleError({ date: "2027-03-01", startMin: null, endMin: null, allDay: true, endDate: "2027-03-05" })).toBeNull();
  });
});
