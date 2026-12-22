import { describe, expect, it } from "vitest";
import {
  createTaskSchema,
  freeWindows,
  levelFor,
  rankForWindow,
  scheduleError,
  streak,
  suggestNext,
  updateTaskSchema,
  xpFor,
  zonedNow,
  type Task,
} from "../src/index.ts";

let n = 0;
const task = (over: Partial<Task> = {}): Task => ({
  id: `t${++n}`,
  title: "t",
  description: "",
  links: [],
  images: [],
  priority: 2,
  difficulty: "medium",
  estimateMin: 30,
  status: "pending",
  origin: "manual",
  date: null,
  startMin: null,
  endMin: null,
  startedAt: null,
  completedAt: null,
  createdAt: `2026-01-01T00:00:${String(n).padStart(2, "0")}Z`,
  updatedAt: "2026-01-01T00:00:00Z",
  allDay: false,
  endDate: null,
  recurrence: null,
  location: "",
  reminders: [],
  color: null,
  pinned: false,
  labels: [],
  checklist: [],
  projectId: null,
  parentId: null,
  blockedBy: [],
  trashedAt: null,
  ...over,
});

const day = { startMin: 8 * 60, endMin: 18 * 60 };

describe("freeWindows", () => {
  it("returns the gaps and merges overlapping blocks", () => {
    const busy = [
      { startMin: 600, endMin: 660 },
      { startMin: 540, endMin: 630 },
      { startMin: 720, endMin: 780 },
    ];
    expect(freeWindows(busy, day)).toEqual([
      { startMin: 480, endMin: 540 },
      { startMin: 660, endMin: 720 },
      { startMin: 780, endMin: 1080 },
    ]);
  });

  it("clips to the day bounds and to the start point", () => {
    const busy = [{ startMin: 0, endMin: 500 }, { startMin: 1000, endMin: 1440 }];
    expect(freeWindows(busy, day, 700)).toEqual([{ startMin: 700, endMin: 1000 }]);
  });
});

describe("rankForWindow", () => {
  it("drops tasks that do not fit, are done or are scheduled", () => {
    const fits = task();
    const list = [
      fits,
      task({ estimateMin: 61 }),
      task({ status: "done" }),
      task({ date: "2026-01-01", startMin: 1, endMin: 2 }),
    ];
    expect(rankForWindow(list, 60)).toEqual([fits]);
  });

  it("orders by priority, then by difficulty according to window size", () => {
    const easy = task({ difficulty: "easy" });
    const hard = task({ difficulty: "hard" });
    const urgent = task({ priority: 4 });
    const list = [easy, hard, urgent];
    expect(rankForWindow(list, 45)).toEqual([urgent, easy, hard]);
    expect(rankForWindow(list, 120)).toEqual([urgent, hard, easy]);
  });
});

describe("suggestNext", () => {
  const meeting = task({ date: "2026-01-02", startMin: 600, endMin: 660 });

  it("uses the time left until the next fixed task and honours skips", () => {
    const short = task({ estimateMin: 20 });
    const long = task({ estimateMin: 60, priority: 4 });
    const result = suggestNext([meeting, short, long], "2026-01-02", 570, [], day);
    expect(result.window).toEqual({ startMin: 570, endMin: 600 });
    expect(result.task).toBe(short);
    expect(suggestNext([meeting, short], "2026-01-02", 570, [short.id], day).task).toBeNull();
  });

  it("suggests nothing during a fixed task or outside the day", () => {
    expect(suggestNext([meeting, task()], "2026-01-02", 610, [], day).window).toBeNull();
    expect(suggestNext([task()], "2026-01-02", 60, [], day).window).toBeNull();
  });
});

describe("schemas", () => {
  it("applies defaults on create but never on update", () => {
    expect(createTaskSchema.parse({ title: " a " })).toMatchObject({ title: "a", priority: 2 });
    expect(updateTaskSchema.parse({ title: "b" })).toEqual({ title: "b" });
  });

  it("rejects impossible dates, unsafe links and half schedules", () => {
    expect(createTaskSchema.safeParse({ title: "a", date: "2026-02-30" }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: "a", links: ["javascript:alert(1)"] }).success).toBe(false);
    expect(scheduleError({ date: "2026-01-01", startMin: null, endMin: null })).toBeTruthy();
    expect(scheduleError({ date: "2026-01-01", startMin: 60, endMin: 60 })).toBeTruthy();
    expect(scheduleError({ date: null, startMin: null, endMin: null })).toBeNull();
  });
});

describe("gamification", () => {
  it("rewards priority, difficulty and finishing within the estimate", () => {
    const base = { priority: 4, difficulty: "hard" as const, estimateMin: 30, completedAt: "2026-01-01T10:20:00Z" };
    expect(xpFor({ ...base, startedAt: null })).toBe(35);
    expect(xpFor({ ...base, startedAt: "2026-01-01T10:00:00Z" })).toBe(38);
  });

  it("levels up at the thresholds", () => {
    expect(levelFor(49).level).toBe(1);
    expect(levelFor(50).level).toBe(2);
    expect(levelFor(200).level).toBe(3);
  });

  it("keeps the streak through one missed day a week", () => {
    expect(streak([], "2026-01-10")).toBe(0);
    expect(streak(["2026-01-09", "2026-01-08"], "2026-01-10")).toBe(2);
    expect(streak(["2026-01-10", "2026-01-08", "2026-01-07"], "2026-01-10")).toBe(3);
    expect(streak(["2026-01-10", "2026-01-08", "2026-01-06"], "2026-01-10")).toBe(2);
  });
});

describe("zonedNow", () => {
  it("converts to the requested zone", () => {
    expect(zonedNow("America/Sao_Paulo", new Date("2026-01-02T01:30:00Z"))).toEqual({
      date: "2026-01-01",
      minute: 22 * 60 + 30,
    });
  });
});
