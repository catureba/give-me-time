import { expect, test } from "vitest";
import { layoutBlocks } from "../src/views";
import type { Task } from "../src/task";

const block = (id: string, startMin: number, endMin: number) => ({ id, startMin, endMin }) as Task;

test("só divide a largura entre tarefas que se sobrepõem", () => {
  const placed = layoutBlocks([block("a", 720, 840), block("b", 960, 1320), block("c", 1200, 1260)]);
  expect(placed.map((p) => [p.task.id, p.lane, p.lanes])).toEqual([
    ["a", 0, 1],
    ["b", 0, 2],
    ["c", 1, 2],
  ]);
});
