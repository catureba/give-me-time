import { DIFFICULTY_LABEL, PRIORITY_LABEL, type Task } from "@gmt/core";

const PRIORITY_COLOR: Record<number, string> = {
  1: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  2: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  3: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  4: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

export function Badges({ task }: { task: Task }) {
  return (
    <span className="flex flex-wrap gap-1 text-[11px] font-medium">
      <span className={`rounded px-1.5 py-0.5 ${PRIORITY_COLOR[task.priority]}`}>
        {PRIORITY_LABEL[task.priority]}
      </span>
      <span className="rounded bg-zinc-100 px-1.5 py-0.5 dark:bg-zinc-800">
        {DIFFICULTY_LABEL[task.difficulty]}
      </span>
      <span className="rounded bg-zinc-100 px-1.5 py-0.5 dark:bg-zinc-800">{task.estimateMin} min</span>
    </span>
  );
}
