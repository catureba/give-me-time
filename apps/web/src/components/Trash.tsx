"use client";

import type { Task } from "@gmt/core";
import type { Actions } from "./types";

export function Trash({ tasks, actions }: { tasks: Task[]; actions: Actions }) {
  if (!tasks.length) return <p className="text-sm text-zinc-500">A lixeira está vazia.</p>;
  return (
    <ul className="max-w-2xl space-y-2">
      {tasks.map((t) => (
        <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-800">
          <span className="font-medium break-words">{t.title}</span>
          <span className="flex gap-2">
            <button className="btn" onClick={() => actions.restore(t.id)}>Restaurar</button>
            <button className="btn text-red-600" onClick={() => confirm(`Apagar "${t.title}" para sempre?`) && actions.erase(t.id)}>
              Apagar para sempre
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
