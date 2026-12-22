"use client";

import { useState } from "react";
import { formatMinute, suggestNext } from "@gmt/core";
import type { ViewProps } from "./types";
import { Badges } from "./badges";

export function NextTask({ all: tasks, projects, now, actions }: ViewProps) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const { window, task } = suggestNext(tasks, now.date, now.minute, skipped);
  const started = tasks.find((t) => t.status === "pending" && t.startedAt);
  const shown = started ?? task;

  return (
    <section className="rounded-xl border border-violet-300 bg-violet-50 p-4 dark:border-violet-900 dark:bg-violet-950/40">
      <h2 className="text-xs font-semibold tracking-wide text-violet-700 uppercase dark:text-violet-300">
        {started ? "Em andamento" : "Próxima tarefa"}
        {window && !started && ` · livre até ${formatMinute(window.endMin)}`}
      </h2>
      {shown ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button className="text-left text-lg font-medium" onClick={() => actions.open(shown.id)}>
            {shown.title}
          </button>
          <Badges task={shown} all={tasks} projects={projects} />
          <span className="ml-auto flex gap-2">
            {!started && (
              <>
                <button className="btn" onClick={() => actions.start(shown.id)}>
                  Começar
                </button>
                <button className="btn" onClick={() => setSkipped([...skipped, shown.id])}>
                  Pular
                </button>
              </>
            )}
            {started && (
              <button className="btn" onClick={() => actions.stop(started.id)}>
                Pausar
              </button>
            )}
            <button className="btn-primary" onClick={() => actions.update(shown.id, { status: "done" })}>
              Concluir
            </button>
          </span>
        </div>
      ) : (
        <p className="mt-2 text-sm text-zinc-500">
          {!window
            ? "Sem intervalo livre agora."
            : "Nenhuma tarefa flexível cabe neste intervalo."}
          {skipped.length > 0 && (
            <button className="ml-2 underline" onClick={() => setSkipped([])}>
              Rever puladas
            </button>
          )}
        </p>
      )}
    </section>
  );
}
