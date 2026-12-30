"use client";

import { useState } from "react";
import { formatMinute, suggestNext } from "@gmt/core";
import { Check, Pause, Play, SkipForward, Sparkles } from "lucide-react";
import { Badges } from "./badges";
import type { ViewProps } from "./types";
import { IconButton, cx } from "./ui";

export function NextTask({ all: tasks, projects, now, actions }: ViewProps) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const { window, task } = suggestNext(tasks, now.date, now.minute, skipped);
  const started = tasks.find((t) => t.status === "pending" && t.startedAt);
  const shown = started ?? task;

  return (
    <section className="card flex flex-wrap items-center gap-4 p-5">
      <span className={cx("grid size-10 shrink-0 place-items-center rounded-xl", started ? "bg-emerald-500/15 text-emerald-600" : "bg-violet-500/15 text-violet-600 dark:text-violet-300")}>
        {started ? <Play className="size-5" aria-hidden /> : <Sparkles className="size-5" aria-hidden />}
      </span>
      <div className="min-w-48 flex-1">
        <h2 className="text-xs font-medium text-zinc-500">
          {started ? "Em andamento" : "Faça agora"}
          {window && !started && ` · você está livre até ${formatMinute(window.endMin)}`}
        </h2>
        {shown ? (
          <>
            <button className="block text-left text-lg font-semibold" onClick={() => actions.open(shown.id)}>
              <span className="line-clamp-2">{shown.title}</span>
            </button>
            <Badges task={shown} all={tasks} projects={projects} />
          </>
        ) : (
          <p className="text-sm">
            {!window ? "Sem intervalo livre agora." : "Nenhuma tarefa solta cabe neste intervalo."}
            {skipped.length > 0 && (
              <button className="ml-2 text-violet-600 underline" onClick={() => setSkipped([])}>
                Rever puladas
              </button>
            )}
          </p>
        )}
      </div>
      {shown && (
        <span className="flex items-center gap-2">
          {started ? (
            <button className="btn" onClick={() => actions.stop(started.id)}>
              <Pause className="size-4" aria-hidden /> Pausar
            </button>
          ) : (
            <>
              <IconButton icon={SkipForward} label="Sugerir outra" onClick={() => setSkipped([...skipped, shown.id])} />
              <button className="btn" onClick={() => actions.start(shown.id)}>
                <Play className="size-4" aria-hidden /> Começar
              </button>
            </>
          )}
          <button className="btn-primary" onClick={() => actions.update(shown.id, { status: "done" })}>
            <Check className="size-4" aria-hidden /> Concluir
          </button>
        </span>
      )}
    </section>
  );
}
