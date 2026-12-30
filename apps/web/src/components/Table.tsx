"use client";

import { useState } from "react";
import { PRIORITY_LABEL, describeRecurrence, formatMinute, type Task } from "@gmt/core";
import { DOT } from "./colors";
import { dayLabel, type ViewProps } from "./types";
import { Segmented } from "./ui";

type Key = "title" | "date" | "priority" | "estimateMin" | "project";

export function Table({ tasks, projects, actions }: ViewProps) {
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "date", dir: 1 });
  const [status, setStatus] = useState<"pending" | "done" | "archived" | "">("pending");
  const projectName = (t: Task) => projects.find((p) => p.id === t.projectId)?.name ?? "";
  const value = (t: Task) =>
    sort.key === "project" ? projectName(t) : sort.key === "date" ? (t.date ?? "9999") + String(t.startMin ?? 0).padStart(4, "0") : t[sort.key];
  const list = tasks
    .filter((t) => !status || t.status === status)
    .sort((a, b) => {
      const x = value(a);
      const y = value(b);
      return sort.dir * (typeof x === "number" ? x - (y as number) : x.localeCompare(y as string));
    });

  const head = (key: Key, label: string) => (
    <th className="px-3 py-2 text-left max-sm:px-2" aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button onClick={() => setSort({ key, dir: sort.key === key ? (-sort.dir as 1 | -1) : 1 })}>
        {label} {sort.key === key ? (sort.dir === 1 ? "↑" : "↓") : ""}
      </button>
    </th>
  );

  return (
    <div className="space-y-3">
      <Segmented
        label="Status"
        value={status}
        onChange={setStatus}
        options={[
          { value: "pending", label: "Pendentes" },
          { value: "done", label: "Concluídas" },
          { value: "archived", label: "Arquivadas" },
          { value: "", label: "Todas" },
        ]}
      />
      <div className="card overflow-x-auto">
        <table className="w-full text-sm max-sm:block sm:min-w-[36rem]">
          <thead className="text-xs text-zinc-500 max-sm:block">
            <tr className="max-sm:flex max-sm:flex-wrap">
              {head("title", "Tarefa")}
              {head("date", "Quando")}
              {head("priority", "Prioridade")}
              {head("estimateMin", "Tempo")}
              {head("project", "Projeto")}
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {list.map((t) => (
              <tr key={t.id} className="max-sm:flex max-sm:flex-wrap max-sm:items-baseline max-sm:gap-x-3 max-sm:px-3 max-sm:py-2 max-sm:[&>td]:p-0 cursor-pointer border-t border-zinc-200 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-800" onClick={() => actions.open(t.id)}>
                <td className="max-w-sm px-3 py-2 wrap-anywhere max-sm:w-full max-sm:max-w-full">
                  <button className="flex items-center gap-2 text-left font-medium">
                    {t.color && <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[t.color]}`} />}
                    <span className="line-clamp-2">{t.title}</span>
                  </button>
                  <span className="text-xs text-zinc-500">{t.labels.map((l) => `#${l}`).join(" ")}</span>
                </td>
                <td className="px-3 py-2 max-sm:text-xs max-sm:text-zinc-500">
                  {t.date ? `${dayLabel(t.date, { day: "2-digit", month: "2-digit", year: "2-digit" })}${t.startMin === null ? "" : ` ${formatMinute(t.startMin)}`}` : "—"}
                  {t.recurrence && t.date && <span className="block text-xs text-zinc-500">{describeRecurrence(t.recurrence, t.date)}</span>}
                </td>
                <td className="px-3 py-2 max-sm:text-xs max-sm:text-zinc-500">{PRIORITY_LABEL[t.priority]}</td>
                <td className="px-3 py-2 max-sm:text-xs max-sm:text-zinc-500">{t.estimateMin} min</td>
                <td className={`px-3 py-2 max-sm:text-xs max-sm:text-zinc-500 ${projectName(t) ? "" : "max-sm:hidden"}`}>{projectName(t) || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="p-3 text-sm text-zinc-500">Nenhuma tarefa.</p>}
      </div>
    </div>
  );
}
