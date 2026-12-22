"use client";

import { useState } from "react";
import type { Task } from "@gmt/core";
import { DRAG_TYPE } from "./Agenda";
import type { Actions } from "./Dashboard";
import { Badges } from "./badges";

export function Inbox({ tasks, actions, grid = false }: { tasks: Task[]; actions: Actions; grid?: boolean }) {
  const [title, setTitle] = useState("");
  const [sort, setSort] = useState<"priority" | "time">("priority");
  const [maxMin, setMaxMin] = useState(0);
  const [showDone, setShowDone] = useState(false);

  const list = tasks
    .filter((t) => t.date === null && (showDone || t.status === "pending"))
    .filter((t) => !maxMin || t.estimateMin <= maxMin)
    .sort((a, b) =>
      sort === "priority" ? b.priority - a.priority : a.estimateMin - b.estimateMin,
    );

  return (
    <section>
      <h2 className="mb-2 font-semibold">Caixa de tarefas</h2>
      <form
        className="mb-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          actions.create({ title });
          setTitle("");
        }}
      >
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nova tarefa…" aria-label="Nova tarefa" maxLength={200} />
        <button className="btn-primary" aria-label="Adicionar tarefa">
          +
        </button>
      </form>
      <div className="mb-3 flex gap-2">
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Ordenar">
          <option value="priority">Por prioridade</option>
          <option value="time">Mais rápidas</option>
        </select>
        <select value={maxMin} onChange={(e) => setMaxMin(Number(e.target.value))} aria-label="Tempo disponível">
          <option value={0}>Qualquer tempo</option>
          <option value={15}>Até 15 min</option>
          <option value={30}>Até 30 min</option>
          <option value={60}>Até 1 hora</option>
        </select>
      </div>
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" className="!w-auto" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
        Mostrar concluídas
      </label>
      {list.length === 0 && <p className="text-sm text-zinc-500">Nada por aqui.</p>}
      <ul className={grid ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-4" : "space-y-2"}>
        {list.map((task) => (
          <li
            key={task.id}
            draggable={task.status === "pending"}
            onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, task.id)}
            className="flex gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <input
              type="checkbox"
              className="mt-1 !h-4 !w-4 shrink-0"
              aria-label={`Concluir ${task.title}`}
              checked={task.status === "done"}
              onChange={(e) => actions.update(task.id, { status: e.target.checked ? "done" : "pending" })}
            />
            <button className="min-w-0 flex-1 space-y-1 text-left" onClick={() => actions.open(task.id)}>
              <span className={`block text-sm font-medium break-words ${task.status === "done" ? "text-zinc-400 line-through" : ""}`}>
                {task.title}
              </span>
              {grid && task.description && (
                <span className="line-clamp-3 block text-xs text-zinc-500">{task.description}</span>
              )}
              <Badges task={task} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
