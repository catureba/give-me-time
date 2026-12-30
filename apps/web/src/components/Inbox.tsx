"use client";

import { useState } from "react";
import type { Task } from "@gmt/core";
import { Inbox as InboxIcon, Pin, Plus, SlidersHorizontal } from "lucide-react";
import { Badges } from "./badges";
import { cardTint } from "./colors";
import { DRAG_TYPE, type ViewProps } from "./types";
import { Empty, IconButton, Menu, cx } from "./ui";

const SORTS = { priority: "Por prioridade", time: "Mais rápidas primeiro" } as const;
const TIMES = { 0: "Qualquer duração", 15: "Até 15 min", 30: "Até 30 min", 60: "Até 1 hora" } as const;
const STATUSES = { pending: "Pendentes", done: "Incluir concluídas", archived: "Arquivadas" } as const;

/** Tasks without a date, as notes: pinned first, with colors and checklists. */
export function Inbox({ tasks, all, projects, actions, grid = false }: ViewProps & { grid?: boolean }) {
  const [title, setTitle] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("priority");
  const [maxMin, setMaxMin] = useState(0);
  const [status, setStatus] = useState<keyof typeof STATUSES>("pending");

  const list = tasks
    .filter((t) => t.date === null && (t.status === "pending" || t.status === status))
    .filter((t) => status !== "archived" || t.status === "archived")
    .filter((t) => !maxMin || t.estimateMin <= maxMin)
    .sort((a, b) => (sort === "priority" ? b.priority - a.priority : a.estimateMin - b.estimateMin));

  const toggle = (task: Task, index: number) =>
    actions.update(task.id, {
      checklist: task.checklist.map((c, i) => (i === index ? { ...c, done: !c.done } : c)),
    });

  const cards = (items: Task[]) => (
    <ul className={grid ? "columns-1 gap-3 sm:columns-2 lg:columns-3 xl:columns-4 [&>li]:mb-3 [&>li]:break-inside-avoid" : "space-y-2"}>
      {items.map((task) => (
        <li
          key={task.id}
          draggable={task.status === "pending"}
          onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, task.id)}
          className={`group rounded-xl border p-3 ${cardTint(task.color)}`}
        >
          <div className="flex gap-2.5">
            <input
              type="checkbox"
              className="mt-0.5"
              aria-label={`Concluir ${task.title}`}
              checked={task.status === "done"}
              onChange={(e) => actions.update(task.id, { status: e.target.checked ? "done" : "pending" })}
            />
            <button className="min-w-0 flex-1 space-y-1 text-left" onClick={() => actions.open(task.id)}>
              <span className={`line-clamp-3 text-sm font-medium ${task.status === "done" ? "text-zinc-500 line-through" : ""}`}>
                {task.title}
              </span>
              {grid && task.description && <span className="line-clamp-3 text-xs text-zinc-500">{task.description}</span>}
              <Badges task={task} all={all} projects={projects} />
            </button>
            <IconButton
              icon={Pin}
              label={task.pinned ? "Desafixar" : "Fixar no topo"}
              aria-pressed={task.pinned}
              className={cx("-mt-1.5 -mr-1.5", task.pinned ? "!text-violet-600 [&>svg]:fill-current" : "md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100")}
              onClick={() => actions.update(task.id, { pinned: !task.pinned })}
            />
          </div>
          {grid && task.checklist.slice(0, 5).map((item, i) => (
            <label key={i} className="mt-1.5 flex items-start gap-2 pl-6.5 text-xs">
              <input type="checkbox" className="sm:!size-3.5" checked={item.done} onChange={() => toggle(task, i)} />
              <span className={cx("line-clamp-2 min-w-0", item.done && "text-zinc-500 line-through")}>{item.text}</span>
            </label>
          ))}
        </li>
      ))}
    </ul>
  );

  const filtered = sort !== "priority" || maxMin !== 0 || status !== "pending";
  const pinned = list.filter((t) => t.pinned);
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-sm font-semibold">
          Sem data <span className="font-normal text-zinc-500">{list.length}</span>
        </h2>
        <Menu
          items={[
            ...Object.entries(SORTS).map(([v, label]) => ({ label, checked: sort === v, onSelect: () => setSort(v as keyof typeof SORTS) })),
            ...Object.entries(TIMES).map(([v, label]) => ({ label, checked: maxMin === Number(v), onSelect: () => setMaxMin(Number(v)) })),
            ...Object.entries(STATUSES).map(([v, label]) => ({ label, checked: status === v, onSelect: () => setStatus(v as keyof typeof STATUSES) })),
          ]}
          trigger={
            <button className={cx("icon-btn", filtered && "!text-violet-600")} aria-label="Ordenar e filtrar">
              <SlidersHorizontal className="size-4" aria-hidden />
            </button>
          }
        />
      </div>
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          actions.create({ title });
          setTitle("");
        }}
      >
        <Plus className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
        <input className="!pl-9" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Anotar tarefa e apertar Enter" aria-label="Nova tarefa rápida" maxLength={200} />
      </form>
      {list.length === 0 && <Empty icon={InboxIcon} title="Caixa vazia" text="O que não tem data fica aqui e é encaixado nos seus intervalos livres." />}
      {pinned.length > 0 && cards(pinned)}
      {cards(list.filter((t) => !t.pinned))}
    </section>
  );
}
