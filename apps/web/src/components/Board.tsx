"use client";

import { useState } from "react";
import { PRIORITY_LABEL, viewTasks, type Task } from "@gmt/core";
import { Badges } from "./badges";
import { cardTint } from "./colors";
import { DRAG_TYPE, type Actions, type ViewProps } from "./types";
import { Plus } from "lucide-react";
import { Segmented } from "./ui";

interface Column {
  key: string;
  title: string;
  match: (t: Task) => boolean;
  move: (t: Task, actions: Actions) => void;
}

const GROUPS = { status: "Por status", priority: "Por prioridade", project: "Por projeto" } as const;

export function Board({ tasks, all, projects, now, actions }: ViewProps) {
  const [group, setGroup] = useState<keyof typeof GROUPS>("status");
  // Repeating tasks show only today's occurrence.
  const shown = viewTasks(tasks, now.date, now.date);

  const columns: Column[] =
    group === "status"
      ? [
          {
            key: "todo",
            title: "A fazer",
            match: (t) => t.status === "pending" && !t.startedAt,
            move: (t, a) => (t.status === "done" ? a.update(t.id, { status: "pending" }) : a.stop(t.id)),
          },
          { key: "doing", title: "Em andamento", match: (t) => t.status === "pending" && !!t.startedAt, move: (t, a) => a.start(t.id) },
          { key: "done", title: "Concluídas", match: (t) => t.status === "done", move: (t, a) => a.update(t.id, { status: "done" }) },
        ]
      : group === "priority"
        ? [4, 3, 2, 1].map((p) => ({
            key: String(p),
            title: PRIORITY_LABEL[p],
            match: (t) => t.status === "pending" && t.priority === p,
            move: (t, a) => a.update(t.id, { priority: p }),
          }))
        : [{ id: null as string | null, name: "Sem projeto" }, ...projects].map((p) => ({
            key: p.id ?? "none",
            title: p.name,
            match: (t) => t.status === "pending" && t.projectId === p.id,
            move: (t, a) => a.update(t.id, { projectId: p.id }),
          }));

  return (
    <div className="space-y-3">
      <Segmented
        label="Agrupar"
        value={group}
        onChange={setGroup}
        options={Object.entries(GROUPS).map(([value, label]) => ({ value: value as keyof typeof GROUPS, label }))}
      />
      <div className="flex snap-x snap-mandatory items-start gap-3 overflow-x-auto pb-2 md:snap-none">
        {columns.map((column) => {
          const list = shown.filter(column.match);
          return (
            <section
              key={column.key}
              className="w-[82%] shrink-0 snap-start sm:w-72 space-y-2 rounded-2xl bg-zinc-100 p-2 dark:bg-zinc-900/60"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const task = shown.find((t) => t.id === e.dataTransfer.getData(DRAG_TYPE));
                if (task && !column.match(task)) column.move(task, actions);
              }}
            >
              <h3 className="px-1 text-sm font-semibold">{column.title} <span className="text-zinc-500">{list.length}</span></h3>
              {list.map((t) => (
                <button
                  key={t.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, t.id)}
                  className={`block w-full space-y-1 rounded-lg border p-2 text-left text-sm ${cardTint(t.color)}`}
                  onClick={() => actions.open(t.id)}
                >
                  <span className="line-clamp-3 font-medium">{t.title}</span>
                  <Badges task={t} all={all} projects={projects} />
                </button>
              ))}
              <button
                className="btn-ghost w-full !justify-start"
                onClick={() =>
                  actions.draft(group === "priority" ? { priority: Number(column.key) } : group === "project" && column.key !== "none" ? { projectId: column.key } : {})
                }
              >
                <Plus className="size-4" aria-hidden /> Nova
              </button>
            </section>
          );
        })}
      </div>
    </div>
  );
}
