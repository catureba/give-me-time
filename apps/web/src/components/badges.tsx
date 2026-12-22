import { DIFFICULTY_LABEL, PRIORITY_LABEL, isBlocked, subtasksOf, type Task } from "@gmt/core";
import { DOT } from "./colors";
import type { Project } from "./types";

const PRIORITY_COLOR: Record<number, string> = {
  1: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  2: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  3: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  4: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

const chip = "rounded bg-zinc-100 px-1.5 py-0.5 dark:bg-zinc-800";

export function Badges({ task, all = [], projects = [] }: { task: Task; all?: Task[]; projects?: Project[] }) {
  const project = projects.find((p) => p.id === task.projectId);
  const children = subtasksOf(task, all);
  const checked = task.checklist.filter((c) => c.done).length;
  return (
    <span className="flex flex-wrap gap-1 text-[11px] font-medium">
      <span className={`rounded px-1.5 py-0.5 ${PRIORITY_COLOR[task.priority]}`}>{PRIORITY_LABEL[task.priority]}</span>
      <span className={chip}>{DIFFICULTY_LABEL[task.difficulty]}</span>
      <span className={chip}>{task.estimateMin} min</span>
      {project && (
        <span className={`${chip} flex items-center gap-1`}>
          <span className={`h-2 w-2 rounded-full ${DOT[project.color ?? "gray"]}`} />
          {project.name}
        </span>
      )}
      {task.labels.map((l) => (
        <span key={l} className={chip}>#{l}</span>
      ))}
      {task.checklist.length > 0 && <span className={chip}>☑ {checked}/{task.checklist.length}</span>}
      {children.length > 0 && (
        <span className={chip}>↳ {children.filter((c) => c.status === "done").length}/{children.length}</span>
      )}
      {isBlocked(task, all) && <span className={chip}>⛔ Bloqueada</span>}
      {(task.recurrence || task.occurrenceOf) && <span className={chip}>↻</span>}
    </span>
  );
}
