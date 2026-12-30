"use client";

import type { Task } from "@gmt/core";
import { RotateCcw, Trash2 } from "lucide-react";
import type { Actions } from "./types";
import { Empty, IconButton, ask } from "./ui";

export function Trash({ tasks, actions }: { tasks: Task[]; actions: Actions }) {
  if (!tasks.length) return <Empty icon={Trash2} title="A lixeira está vazia" text="Tarefas excluídas ficam aqui até você apagar de vez." />;
  return (
    <ul className="card max-w-3xl divide-y divide-zinc-200 dark:divide-zinc-800">
      {tasks.map((t) => (
        <li key={t.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
          <span className="line-clamp-2 min-w-0 flex-1">{t.title}</span>
          <IconButton icon={RotateCcw} label={`Restaurar ${t.title}`} onClick={() => actions.restore(t.id)} />
          <IconButton
            icon={Trash2}
            label={`Apagar ${t.title} para sempre`}
            className="hover:!text-red-600"
            onClick={async () => {
              if (await ask({ title: "Apagar para sempre?", message: `"${t.title}" não poderá ser recuperada.`, confirm: "Apagar", danger: true })) actions.erase(t.id);
            }}
          />
        </li>
      ))}
    </ul>
  );
}
