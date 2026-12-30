"use client";

import { useCallback, useEffect, useState } from "react";
import { addDays, type Weight } from "@gmt/core";
import { Scale, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { request } from "../api";
import { dayLabel } from "../types";
import { Empty, IconButton, Loading, ask } from "../ui";
import { ErrorText, Field, asText, card, num, parseNumber, useSubmit } from "./shared";

const short = (date: string) => dayLabel(date, { day: "2-digit", month: "2-digit" });
const kg = (n: number) => `${num(n, 1)} kg`;
const change = (n: number) => `${n > 0 ? "+" : ""}${kg(n)}`;
const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** A line, not bars: the scale follows the values so that small changes show. */
function Chart({ list }: { list: Weight[] }) {
  const values = list.map((w) => w.kg);
  const low = Math.min(...values) - 0.5;
  const high = Math.max(...values) + 0.5;
  const first = list[0].date;
  const span = days(first, list.at(-1)!.date);
  const x = (date: string) => (span ? (days(first, date) / span) * 100 : 50);
  const y = (value: number) => ((high - value) / (high - low)) * 100;
  return (
    <figure className={card}>
      <figcaption className="mb-4 text-sm font-semibold">Evolução do peso (kg)</figcaption>
      <div className="flex gap-2">
        <div className="flex h-48 flex-col justify-between text-right text-xs text-zinc-500 tabular-nums">
          <span>{num(high, 1)}</span>
          <span>{num(low, 1)}</span>
        </div>
        <div className="relative h-48 flex-1 border-b border-zinc-300 dark:border-zinc-700">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <polyline points={list.map((w) => `${x(w.date)},${y(w.kg)}`).join(" ")} fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" className="stroke-violet-600" />
          </svg>
          {list.map((w) => (
            <span key={w.date} title={`${short(w.date)}: ${kg(w.kg)}`} className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600" style={{ left: `${x(w.date)}%`, top: `${y(w.kg)}%` }} />
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between text-xs text-zinc-500">
        <span>{short(first)}</span>
        {span > 0 && <span>{short(list.at(-1)!.date)}</span>}
      </div>
    </figure>
  );
}

export function WeightLog({ today }: { today: string }) {
  const [range, setRange] = useState(30);
  const [list, setList] = useState<Weight[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [date, setDate] = useState(today);
  const [value, setValue] = useState("");
  const { busy, error, submit } = useSubmit();

  const load = useCallback(
    () =>
      request<Weight[]>(`/api/diet/weight?from=${addDays(today, 1 - range)}&to=${today}`)
        .then((l) => (setList(l), setLoadError("")))
        .catch((e: Error) => setLoadError(e.message)),
    [range, today],
  );
  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  if (!list) return loadError ? <ErrorText text={loadError} /> : <Loading />;

  const last = list.at(-1);
  const saved = list.find((w) => w.date === date);
  const week = list.filter((w) => w.date > addDays(today, -7));
  const tiles = last
    ? [
        [`Último (${short(last.date)})`, kg(last.kg)],
        ["Média de 7 dias", week.length ? kg(week.reduce((sum, w) => sum + w.kg, 0) / week.length) : "—"],
        ["Variação no período", list.length > 1 ? change(last.kg - list[0].kg) : "—"],
      ]
    : [];

  return (
    <div className="space-y-4">
      <form
        className={`${card} flex flex-wrap items-end gap-3`}
        onSubmit={(e) => {
          e.preventDefault();
          const weight = parseNumber(value);
          if (weight === null) return;
          submit(async () => {
            await request("/api/diet/weight", "PUT", { date, kg: weight });
            setValue("");
            await load();
            toast.success("Peso registrado");
          });
        }}
      >
        <div className="w-32">
          <Field label="Peso (kg)">
            <input inputMode="decimal" required placeholder={saved ? asText(saved.kg) : "72,5"} value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
        </div>
        <div className="w-40">
          <Field label="Dia">
            <input type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <button className="btn-primary h-9.5" disabled={busy || parseNumber(value) === null}>{saved ? "Corrigir" : "Registrar"}</button>
        <select className="!w-auto sm:ml-auto" aria-label="Período" value={range} onChange={(e) => setRange(Number(e.target.value))}>
          <option value={30}>Últimos 30 dias</option>
          <option value={90}>Últimos 90 dias</option>
          <option value={365}>Último ano</option>
        </select>
      </form>
      <ErrorText text={error || loadError} />

      {!last ? (
        <Empty icon={Scale} title="Nenhum peso no período" text="Registre o de hoje para começar a acompanhar." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {tiles.map(([label, text]) => (
              <div key={label} className={card}>
                <p className="text-xs text-zinc-500">{label}</p>
                <p className="text-2xl font-semibold tabular-nums">{text}</p>
              </div>
            ))}
          </div>
          <Chart list={list} />
          <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
            {[...list].reverse().map((w) => (
              <li key={w.date} className="flex items-center gap-3 px-4 py-1.5 text-sm">
                <span className="mr-auto">{dayLabel(w.date, { weekday: "short", day: "2-digit", month: "2-digit" })}</span>
                <span className="font-medium tabular-nums">{kg(w.kg)}</span>
                <IconButton
                  icon={Trash2}
                  label={`Apagar o peso de ${short(w.date)}`}
                  className="hover:!text-red-600"
                  onClick={async () => {
                    if (await ask({ title: `Apagar o peso de ${short(w.date)}?`, confirm: "Apagar", danger: true }))
                      submit(async () => {
                        await request(`/api/diet/weight?date=${w.date}`, "DELETE");
                        await load();
                      });
                  }}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
