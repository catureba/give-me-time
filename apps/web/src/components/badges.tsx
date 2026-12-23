import { PRIORITY_LABEL, isBlocked, subtasksOf, type Task } from "@gmt/core";
import { Ban, Clock, Flag, ListChecks, Network, Repeat } from "lucide-react";
import { DOT } from "./colors";
import type { Project } from "./types";

const icon = "size-3";

/** Only what changes a decision: ordinary priority and difficulty stay in the task itself. */
export function Badges({ task, all = [], projects = [] }: { task: Task; all?: Task[]; projects?: Project[] }) {
  const project = projects.find((p) => p.id === task.projectId);
  const children = subtasksOf(task, all);
  const checked = task.checklist.filter((c) => c.done).length;
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-normal text-zinc-500">
      {task.priority >= 3 && (
        <span className={`flex items-center gap-1 ${task.priority === 4 ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
          <Flag className={icon} aria-hidden />
          {PRIORITY_LABEL[task.priority]}
        </span>
      )}
      <span className="flex items-center gap-1">
        <Clock className={icon} aria-hidden />
        {task.estimateMin} min
      </span>
      {project && (
        <span className="flex items-center gap-1">
          <span className={`size-2 rounded-full ${DOT[project.color ?? "gray"]}`} />
          {project.name}
        </span>
      )}
      {task.labels.map((l) => (
        <span key={l}>#{l}</span>
      ))}
      {task.checklist.length > 0 && (
        <span className="flex items-center gap-1" title="Lista de verificação">
          <ListChecks className={icon} aria-hidden />
          {checked}/{task.checklist.length}
        </span>
      )}
      {children.length > 0 && (
        <span className="flex items-center gap-1" title="Subtarefas">
          <Network className={icon} aria-hidden />
          {children.filter((c) => c.status === "done").length}/{children.length}
        </span>
      )}
      {isBlocked(task, all) && (
        <span className="flex items-center gap-1">
          <Ban className={icon} aria-hidden />
          Bloqueada
        </span>
      )}
      {(task.recurrence || task.occurrenceOf) && <Repeat className={icon} aria-label="Se repete" />}
    </span>
  );
}
