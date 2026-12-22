"use client";

import { useState } from "react";
import type { Task } from "@gmt/core";
import { Badges } from "./badges";
import { cardTint } from "./colors";
import { DRAG_TYPE, type ViewProps } from "./types";

/** Tasks without a date, as notes: pinned first, with colors and checklists. */
export function Inbox({ tasks, all, projects, actions, grid = false }: ViewProps & { grid?: boolean }) {
  const [title, setTitle] = useState("");
  const [sort, setSort] = useState<"priority" | "time">("priority");
  const [maxMin, setMaxMin] = useState(0);
  const [status, setStatus] = useState<"pending" | "done" | "archived">("pending");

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
    <ul className={grid ? "columns-1 gap-3 sm:columns-2 lg:columns-4 [&>li]:mb-3 [&>li]:break-inside-avoid" : "space-y-2"}>
      {items.map((task) => (
        <li
          key={task.id}
          draggable={task.status === "pending"}
          onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, task.id)}
          className={`rounded-xl border p-3 ${cardTint(task.color)}`}
        >
          <div className="flex gap-2">
            <input
              type="checkbox"
              className="mt-1 !h-4 !w-4 shrink-0"
              aria-label={`Concluir ${task.title}`}
              checked={task.status === "done"}
              onChange={(e) => actions.update(task.id, { status: e.target.checked ? "done" : "pending" })}
            />
            <button className="min-w-0 flex-1 space-y-1 text-left" onClick={() => actions.open(task.id)}>
              <span className={`block text-sm font-medium break-words ${task.status === "done" ? "text-zinc-500 line-through" : ""}`}>
                {task.title}
              </span>
              {grid && task.description && <span className="line-clamp-4 block text-xs text-zinc-500">{task.description}</span>}
              <Badges task={task} all={all} projects={projects} />
            </button>
            <button
              aria-label={task.pinned ? "Desafixar" : "Fixar"}
              aria-pressed={task.pinned}
              className={`self-start text-sm ${task.pinned ? "" : "opacity-30 grayscale hover:opacity-100"}`}
              onClick={() => actions.update(task.id, { pinned: !task.pinned })}
            >
              📌
            </button>
          </div>
          {grid && task.checklist.slice(0, 8).map((item, i) => (
            <label key={i} className="mt-1 flex items-start gap-2 pl-6 text-xs">
              <input type="checkbox" className="mt-0.5 !h-3.5 !w-3.5 shrink-0" checked={item.done} onChange={() => toggle(task, i)} />
              <span className={item.done ? "text-zinc-500 line-through" : ""}>{item.text}</span>
            </label>
          ))}
        </li>
      ))}
    </ul>
  );

  const pinned = list.filter((t) => t.pinned);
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
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nova tarefa rápida…" aria-label="Nova tarefa rápida" maxLength={200} />
        <button className="btn-primary" aria-label="Adicionar tarefa">+</button>
      </form>
      <div className={`mb-3 flex flex-wrap gap-2 ${grid ? "[&>select]:w-auto" : ""}`}>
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
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Mostrar">
          <option value="pending">Pendentes</option>
          <option value="done">Com concluídas</option>
          <option value="archived">Arquivadas</option>
        </select>
      </div>
      {list.length === 0 && <p className="text-sm text-zinc-500">Nada por aqui.</p>}
      {pinned.length > 0 && (
        <div className="mb-4">
          <h3 className="mb-1 text-xs font-semibold text-zinc-500 uppercase">Fixadas</h3>
          {cards(pinned)}
        </div>
      )}
      {cards(list.filter((t) => !t.pinned))}
    </section>
  );
}
