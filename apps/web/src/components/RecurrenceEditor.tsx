"use client";

import { useState } from "react";
import { WEEKDAY_LABEL, describeRecurrence, type Recurrence } from "@gmt/core";

const UNIT = { daily: "dia(s)", weekly: "semana(s)", monthly: "mês(es)", yearly: "ano(s)" };
const WEEK = [["1", "1ª"], ["2", "2ª"], ["3", "3ª"], ["4", "4ª"], ["-1", "Última"]];

const parseDays = (text: string) =>
  [...new Set(text.split(/[,; ]+/).map(Number).filter((n) => Number.isInteger(n) && (n === -1 || (n >= 1 && n <= 31))))];

export function RecurrenceEditor({ value, date, onChange }: { value: Recurrence | null; date: string; onChange: (r: Recurrence | null) => void }) {
  const start = new Date(`${date}T00:00:00Z`);
  const [days, setDays] = useState((value?.monthDays ?? [start.getUTCDate()]).join(", "));
  const set = (patch: Partial<Recurrence>) => value && onChange({ ...value, ...patch });
  const weekdays = value?.weekdays?.length ? value.weekdays : [start.getUTCDay()];
  const end = value?.until != null ? "until" : value?.count != null ? "count" : "never";

  return (
    <fieldset className="space-y-2 text-sm">
      <label className="block space-y-1 text-xs font-medium text-zinc-500">
        <span>Repetir</span>
        <select
          value={value?.freq ?? ""}
          onChange={(e) =>
            onChange(e.target.value ? { freq: e.target.value as Recurrence["freq"], interval: 1, exceptions: [], done: [] } : null)
          }
        >
          <option value="">Não se repete</option>
          <option value="daily">Diariamente</option>
          <option value="weekly">Semanalmente</option>
          <option value="monthly">Mensalmente</option>
          <option value="yearly">Anualmente</option>
        </select>
      </label>

      {value && (
        <div className="space-y-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
          <label className="flex items-center gap-2">
            A cada
            <input type="number" min={1} max={99} className="!w-20" value={value.interval} onChange={(e) => set({ interval: Math.max(1, Number(e.target.value) || 1) })} />
            {UNIT[value.freq]}
          </label>

          {value.freq === "weekly" && (
            <div className="flex flex-wrap items-center gap-1">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={weekdays.includes(d) ? "btn-primary" : "btn"}
                  aria-pressed={weekdays.includes(d)}
                  onClick={() => {
                    const next = weekdays.includes(d) ? weekdays.filter((x) => x !== d) : [...weekdays, d];
                    if (next.length) set({ weekdays: next });
                  }}
                >
                  {WEEKDAY_LABEL[d].slice(0, 3)}
                </button>
              ))}
              <button type="button" className="text-xs underline" onClick={() => set({ weekdays: [1, 2, 3, 4, 5] })}>
                Dias úteis
              </button>
            </div>
          )}

          {value.freq === "monthly" && (
            <>
              <select
                aria-label="Tipo de repetição mensal"
                value={value.nth ? "nth" : "days"}
                onChange={(e) =>
                  set(
                    e.target.value === "nth"
                      ? { nth: { week: 1, weekday: start.getUTCDay() }, monthDays: undefined }
                      : { nth: undefined, monthDays: parseDays(days) },
                  )
                }
              >
                <option value="days">Nos dias do mês</option>
                <option value="nth">Em um dia da semana (ex.: 2ª terça)</option>
              </select>
              {value.nth ? (
                <div className="flex gap-2">
                  <select aria-label="Semana do mês" value={value.nth.week} onChange={(e) => set({ nth: { ...value.nth!, week: Number(e.target.value) as 1 } })}>
                    {WEEK.map(([v, label]) => (
                      <option key={v} value={v}>{label}</option>
                    ))}
                  </select>
                  <select aria-label="Dia da semana" value={value.nth.weekday} onChange={(e) => set({ nth: { ...value.nth!, weekday: Number(e.target.value) } })}>
                    {WEEKDAY_LABEL.map((label, d) => (
                      <option key={d} value={d}>{label}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <label className="block space-y-1 text-xs text-zinc-500">
                  <span>Dias, separados por vírgula (-1 é o último dia)</span>
                  <input
                    value={days}
                    onChange={(e) => {
                      setDays(e.target.value);
                      set({ monthDays: parseDays(e.target.value) });
                    }}
                  />
                </label>
              )}
            </>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span>Termina</span>
            <select
              className="!w-auto"
              aria-label="Fim da repetição"
              value={end}
              onChange={(e) => set({ until: e.target.value === "until" ? date : null, count: e.target.value === "count" ? 10 : null })}
            >
              <option value="never">Nunca</option>
              <option value="until">Em uma data</option>
              <option value="count">Depois de N vezes</option>
            </select>
            {end === "until" && (
              <input type="date" aria-label="Repetir até" className="!w-auto" min={date} required value={value.until ?? ""} onChange={(e) => set({ until: e.target.value })} />
            )}
            {end === "count" && (
              <input type="number" aria-label="Número de vezes" className="!w-24" min={1} max={1000} value={value.count ?? 1} onChange={(e) => set({ count: Math.max(1, Number(e.target.value) || 1) })} />
            )}
          </div>
          <p className="text-xs text-violet-600 dark:text-violet-400">{describeRecurrence(value, date)}</p>
        </div>
      )}
    </fieldset>
  );
}
