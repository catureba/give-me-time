import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, expect, it } from "vitest";

const dir = mkdtempSync(path.join(os.tmpdir(), "gmt-weight-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;

const { setWeight, getWeights, deleteWeight } = await import("../src/server/diet");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

it("keeps one weight a day, in date order", async () => {
  await setWeight({ date: "2026-12-02", kg: 80 });
  await setWeight({ date: "2026-12-01", kg: 81 });
  await setWeight({ date: "2026-12-02", kg: 79.5 });
  expect(await getWeights("2026-12-01", "2026-12-31")).toEqual([
    { date: "2026-12-01", kg: 81 },
    { date: "2026-12-02", kg: 79.5 },
  ]);
  await deleteWeight("2026-12-01");
  expect(await getWeights("2026-12-01", "2026-12-31")).toHaveLength(1);
  await expect(deleteWeight("2026-12-01")).rejects.toThrow();
  await expect(setWeight({ date: "2026-12-03", kg: 5 })).rejects.toThrow();
});
