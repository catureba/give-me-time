"use client";

import { useEffect, useState } from "react";
import { addDays, type Goals } from "@gmt/core";
import { request } from "../api";
import { dayLabel } from "../types";
import { ErrorText, card, num } from "./shared";

interface Data {
  days: { date: string; entries: number; kcal: number; protein: number; carbs: number; fat: number }[];
  average: { kcal: number; protein: number; carbs: number; fat: number };
  loggedDays: number;
  goals: Goals;
  adherence: { key: keyof Goals; met: number; days: number }[];
}

const GOAL_LABEL = { kcal: "Calorias", protein: "Proteína", carbs: "Carboidrato", fat: "Gordura", fiber: "Fibra" };

const short = (date: string) => dayLabel(date, { day: "2-digit", month: "2-digit" });

export function History({ today, onDay }: { today: string; onDay: (date: string) => void }) {
  const [range, setRange] = useState(14);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    request<Data>(`/api/diet/history?from=${addDays(today, 1 - range)}&to=${today}`)
      .then((d) => !stale && setData(d))
      .catch((e: Error) => setError(e.message));
    return () => {
      stale = true;
    };
  }, [range, today]);

  if (!data) return <p className="text-sm text-zinc-500">{error || "Carregando…"}</p>;
  const goal = data.goals.kcal;
  const max = Math.max(goal ?? 0, ...data.days.map((d) => d.kcal), 1) * 1.1;
  const tiles = [
    ["Média por dia", `${num(data.average.kcal)} kcal`],
    ["Proteína média", `${num(data.average.protein)} g`],
    ["Dias registrados", `${data.loggedDays} de ${data.days.length}`],
  ];

  return (
    <div className="space-y-4">
      <select className="!w-auto" aria-label="Período" value={range} onChange={(e) => setRange(Number(e.target.value))}>
        <option value={7}>Últimos 7 dias</option>
        <option value={14}>Últimos 14 dias</option>
        <option value={30}>Últimos 30 dias</option>
        <option value={90}>Últimos 90 dias</option>
      </select>
      <ErrorText text={error} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map(([label, value]) => (
          <div key={label} className={card}>
            <p className="text-xs text-zinc-500">{label}</p>
            <p className="text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      {data.adherence.length > 0 && (
        <section className={`${card} space-y-2`}>
          <div>
            <h3 className="text-sm font-semibold">Aderência às metas</h3>
            <p className="text-xs text-zinc-500">Dias registrados em que cada meta foi cumprida: proteína e fibra com 90% ou mais, as outras dentro de 10%.</p>
          </div>
          {data.adherence.map((a) => (
            <div key={a.key} className="grid grid-cols-[6rem_1fr_4.5rem] items-center gap-3 text-sm">
              <span>{GOAL_LABEL[a.key]}</span>
              <span className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800">
                <span className="block h-2 rounded-full bg-violet-600" style={{ width: `${(a.met / a.days) * 100}%` }} />
              </span>
              <span className="text-right text-zinc-500 tabular-nums">{a.met} de {a.days}</span>
            </div>
          ))}
        </section>
      )}

      <figure className={card}>
        <figcaption className="mb-6 text-sm font-semibold">Calorias por dia (kcal)</figcaption>
        <div className="relative flex h-56 items-end gap-0.5 border-b border-zinc-300 dark:border-zinc-700">
          {goal !== null && (
            <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-zinc-500" style={{ bottom: `${(goal / max) * 100}%` }}>
              <span className="absolute right-0 bottom-0.5 rounded bg-white px-1 text-xs text-zinc-500 dark:bg-zinc-900">meta {num(goal)}</span>
            </div>
          )}
          {data.days.map((d) => (
            <button
              key={d.date}
              className="group relative flex h-full flex-1 items-end justify-center"
              aria-label={`${short(d.date)}: ${d.entries ? `${num(d.kcal)} kcal` : "sem registro"}`}
              onClick={() => onDay(d.date)}
            >
              <span className="w-full max-w-8 rounded-t bg-violet-600 group-hover:bg-violet-500" style={{ height: `${(d.kcal / max) * 100}%` }} />
              <span className="pointer-events-none absolute -top-5 z-10 hidden rounded bg-zinc-900 px-2 py-1 text-xs whitespace-nowrap text-white group-hover:block group-focus-visible:block dark:bg-zinc-100 dark:text-zinc-900">
                {short(d.date)} · {d.entries ? `${num(d.kcal)} kcal` : "sem registro"}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-zinc-500">
          <span>{short(data.days[0].date)}</span>
          <span>{short(data.days.at(-1)!.date)}</span>
        </div>
      </figure>

      <details className={card}>
        <summary className="cursor-pointer text-sm font-semibold">Ver em tabela</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-sm tabular-nums">
            <thead className="text-xs text-zinc-500">
              <tr>
                {["Dia", "kcal", "Prot.", "Carb.", "Gord."].map((h) => (
                  <th key={h} className="px-2 py-1 text-right first:text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.days.filter((d) => d.entries).reverse().map((d) => (
                <tr key={d.date} className="border-t border-zinc-200 dark:border-zinc-800">
                  <td className="px-2 py-1"><button className="underline" onClick={() => onDay(d.date)}>{short(d.date)}</button></td>
                  {[d.kcal, d.protein, d.carbs, d.fat].map((v, i) => (
                    <td key={i} className="px-2 py-1 text-right">{num(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
