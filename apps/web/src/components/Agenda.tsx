"use client";

import { useState, type DragEvent } from "react";
import {
  DEFAULT_DAY,
  formatMinute,
  freeWindows,
  rankForWindow,
  type Task,
  type Window,
  type ZonedNow,
} from "@gmt/core";
import type { Actions } from "./Dashboard";

export const DRAG_TYPE = "text/gmt-task";
const PX_PER_MIN = 0.9;
const SNAP = 15;

/** Puts overlapping blocks side by side. */
function layout(list: Task[]) {
  const lanes: number[] = [];
  const placed = [...list]
    .sort((a, b) => a.startMin! - b.startMin!)
    .map((task) => {
      let lane = lanes.findIndex((end) => end <= task.startMin!);
      if (lane === -1) lane = lanes.length;
      lanes[lane] = task.endMin!;
      return { task, lane };
    });
  return { placed, lanes: Math.max(1, lanes.length) };
}

export function Agenda(props: { days: string[]; tasks: Task[]; now: ZonedNow; actions: Actions }) {
  const { days, tasks, now, actions } = props;
  const [picker, setPicker] = useState<{ date: string; window: Window } | null>(null);
  const shown = tasks.filter((t) => t.date && days.includes(t.date));
  const top = Math.floor(Math.min(DEFAULT_DAY.startMin, ...shown.map((t) => t.startMin!)) / 60) * 60;
  const bottom = Math.ceil(Math.max(DEFAULT_DAY.endMin, ...shown.map((t) => t.endMin!)) / 60) * 60;
  const y = (minute: number) => (minute - top) * PX_PER_MIN;
  const hours = Array.from({ length: (bottom - top) / 60 + 1 }, (_, i) => top + i * 60);

  const schedule = (task: Task, date: string, window: Window, at: number) => {
    const latest = window.endMin - task.estimateMin;
    if (latest < window.startMin) return;
    // Land on a quarter hour when the window has room for it.
    const earliest = Math.min(Math.ceil(window.startMin / SNAP) * SNAP, latest);
    const startMin = Math.min(Math.max(Math.round(at / SNAP) * SNAP, earliest), latest);
    actions.update(task.id, { date, startMin, endMin: startMin + task.estimateMin });
  };

  const drop = (event: DragEvent<HTMLElement>, date: string, window: Window) => {
    event.preventDefault();
    const task = tasks.find((t) => t.id === event.dataTransfer.getData(DRAG_TYPE));
    if (!task) return;
    const offset = event.clientY - event.currentTarget.getBoundingClientRect().top;
    schedule(task, date, window, window.startMin + offset / PX_PER_MIN);
  };

  const fitting = picker ? rankForWindow(tasks, picker.window.endMin - picker.window.startMin) : [];

  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className={`flex ${days.length > 1 ? "min-w-[56rem]" : ""}`}>
        <div className="w-14 shrink-0 pt-10">
          <div className="relative" style={{ height: y(bottom) + 12 }}>
            {hours.map((h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-zinc-400" style={{ top: y(h) }}>
                {formatMinute(h)}
              </span>
            ))}
          </div>
        </div>
        {days.map((date) => {
          const fixed = shown.filter((t) => t.date === date);
          const { placed, lanes } = layout(fixed);
          const windows =
            date < now.date
              ? []
              : freeWindows(
                  fixed.filter((t) => t.status === "pending"),
                  DEFAULT_DAY,
                  date === now.date ? now.minute : undefined,
                );
          const label = new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", {
            weekday: "short",
            day: "2-digit",
            month: "2-digit",
          });
          return (
            <div key={date} className="min-w-0 flex-1 border-l border-zinc-200 dark:border-zinc-800">
              <h3 className={`h-10 py-2 text-center text-sm font-medium ${date === now.date ? "text-violet-600" : ""}`}>
                {label}
              </h3>
              <div className="relative" style={{ height: y(bottom) + 12 }}>
                {hours.map((h) => (
                  <div key={h} className="absolute inset-x-0 border-t border-zinc-100 dark:border-zinc-800" style={{ top: y(h) }} />
                ))}
                {windows.map((w) => (
                  <button
                    key={w.startMin}
                    className="absolute inset-x-1 flex flex-col overflow-hidden pt-1 rounded-lg border border-dashed border-emerald-400/70 px-2 text-left align-top text-[11px] text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                    style={{ top: y(w.startMin), height: (w.endMin - w.startMin) * PX_PER_MIN }}
                    onClick={() => setPicker({ date, window: w })}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => drop(e, date, w)}
                  >
                    Livre {formatMinute(w.startMin)}–{formatMinute(w.endMin)}
                  </button>
                ))}
                {placed.map(({ task, lane }) => (
                  <button
                    key={task.id}
                    className={`absolute flex flex-wrap content-start gap-x-1 overflow-hidden rounded-lg border-l-4 px-2 pt-0.5 text-left text-xs ${
                      task.status === "done"
                        ? "border-zinc-400 bg-zinc-100 text-zinc-500 line-through dark:bg-zinc-800"
                        : "border-violet-600 bg-violet-100 dark:bg-violet-950"
                    }`}
                    style={{
                      top: y(task.startMin!),
                      height: Math.max(20, (task.endMin! - task.startMin!) * PX_PER_MIN - 2),
                      left: `calc(${(lane / lanes) * 100}% + 4px)`,
                      width: `calc(${100 / lanes}% - 8px)`,
                    }}
                    onClick={() => actions.open(task.id)}
                  >
                    <span className="font-medium">{task.title}</span>{" "}
                    <span className="opacity-70">
                      {formatMinute(task.startMin!)}–{formatMinute(task.endMin!)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {picker && (
        <div className="fixed inset-0 z-10 grid place-items-center bg-black/40 p-4" onClick={() => setPicker(null)}>
          <div className="max-h-[70vh] w-full max-w-sm overflow-y-auto rounded-xl bg-white p-4 dark:bg-zinc-900" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-2 font-semibold">
              Cabem entre {formatMinute(picker.window.startMin)} e {formatMinute(picker.window.endMin)}
            </h3>
            {fitting.length === 0 && <p className="text-sm text-zinc-500">Nenhuma tarefa flexível cabe aqui.</p>}
            {fitting.map((t) => (
              <button
                key={t.id}
                className="btn mb-1 flex w-full justify-between gap-2 text-left"
                onClick={() => {
                  schedule(t, picker.date, picker.window, picker.window.startMin);
                  setPicker(null);
                }}
              >
                <span>{t.title}</span>
                <span className="shrink-0 text-zinc-500">{t.estimateMin} min</span>
              </button>
            ))}
            <button className="btn mt-2" onClick={() => setPicker(null)}>
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
