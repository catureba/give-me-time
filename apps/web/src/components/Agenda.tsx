"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  DEFAULT_DAY,
  coversDay,
  formatMinute,
  freeWindows,
  layoutBlocks,
  rankForWindow,
  viewTasks,
  type Task,
  type Window,
} from "@gmt/core";
import { Birthdays } from "./Birthdays";
import { tint } from "./colors";
import { DRAG_TYPE, dayLabel, type ViewProps } from "./types";
import { Modal } from "./ui";

const PX_PER_MIN = 0.9;
const SNAP = 15;

export function Agenda({ days, tasks, all, people, now, actions }: ViewProps & { days: string[] }) {
  const [picker, setPicker] = useState<{ date: string; window: Window } | null>(null);
  const today = useRef<HTMLDivElement>(null);
  const shown = viewTasks(tasks, days[0], days.at(-1)!).filter((t) => days.some((d) => coversDay(t, d)));
  const timed = shown.filter((t) => t.startMin !== null);
  const top = Math.floor(Math.min(DEFAULT_DAY.startMin, ...timed.map((t) => t.startMin!)) / 60) * 60;
  const bottom = Math.ceil(Math.max(DEFAULT_DAY.endMin, ...timed.map((t) => t.endMin!)) / 60) * 60;
  const y = (minute: number) => (minute - top) * PX_PER_MIN;
  const hours = Array.from({ length: (bottom - top) / 60 + 1 }, (_, i) => top + i * 60);

  // On narrow screens the week scrolls sideways: start at today.
  useEffect(() => {
    const column = today.current;
    const scroller = column?.parentElement?.parentElement;
    if (column && scroller) scroller.scrollLeft = column.offsetLeft - 56;
  }, [days[0]]); // eslint-disable-line react-hooks/exhaustive-deps

  const schedule = (task: Task, date: string, window: Window, at: number) => {
    const length = task.startMin === null ? task.estimateMin : task.endMin! - task.startMin;
    const latest = window.endMin - length;
    if (latest < window.startMin) return;
    // Land on a quarter hour when the window has room for it.
    const earliest = Math.min(Math.ceil(window.startMin / SNAP) * SNAP, latest);
    const startMin = Math.min(Math.max(Math.round(at / SNAP) * SNAP, earliest), latest);
    actions.update(task.id, { date, startMin, endMin: startMin + length, allDay: false });
  };

  const drop = (event: DragEvent<HTMLElement>, date: string, window: Window) => {
    event.preventDefault();
    const id = event.dataTransfer.getData(DRAG_TYPE);
    const task = shown.find((t) => t.id === id) ?? tasks.find((t) => t.id === id);
    if (!task) return;
    const offset = event.clientY - event.currentTarget.getBoundingClientRect().top;
    schedule(task, date, window, window.startMin + offset / PX_PER_MIN);
  };

  const fitting = picker ? rankForWindow(all, picker.window.endMin - picker.window.startMin) : [];

  return (
    <div className="card snap-x snap-mandatory scroll-pl-14 overflow-x-auto md:snap-none">
      <div className={`flex items-stretch ${days.length > 1 ? "min-w-[64rem] md:min-w-[44rem]" : ""}`}>
        <div className="sticky left-0 z-[5] flex w-14 shrink-0 flex-col justify-end bg-white dark:bg-zinc-900">
          <div className="relative" style={{ height: y(bottom) + 12 }}>
            {hours.map((h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-zinc-500" style={{ top: y(h) }}>
                {formatMinute(h)}
              </span>
            ))}
          </div>
        </div>
        {days.map((date) => {
          const onDay = shown.filter((t) => coversDay(t, date));
          const fixed = onDay.filter((t) => t.startMin !== null);
          const placed = layoutBlocks(fixed);
          const windows =
            date < now.date
              ? []
              : freeWindows(
                  fixed.filter((t) => t.status === "pending"),
                  DEFAULT_DAY,
                  date === now.date ? now.minute : undefined,
                );
          return (
            <div
              key={date}
              ref={date === now.date ? today : undefined}
              className="flex min-w-0 flex-1 snap-start flex-col border-l border-zinc-200 dark:border-zinc-800"
            >
              <h3 className={`h-10 py-2.5 text-center text-xs font-medium first-letter:uppercase ${date === now.date ? "text-violet-600 dark:text-violet-400" : "text-zinc-500"}`}>
                {dayLabel(date, { weekday: "short", day: "2-digit", month: "2-digit" })}
              </h3>
              <div className="group/day flex min-h-7 grow flex-col gap-0.5 px-1 pb-1">
                <Birthdays people={people} date={date} />
                {onDay.filter((t) => t.allDay).map((t) => (
                  <button
                    key={t.id}
                    className={`truncate rounded border-l-4 px-1.5 text-left text-xs ${tint(t.color)} ${t.status === "done" ? "line-through opacity-60" : ""}`}
                    onClick={() => actions.open(t.id)}
                  >
                    {t.title}
                  </button>
                ))}
                <button
                  className="self-start px-1 text-[11px] text-zinc-400 hover:text-violet-500 md:opacity-0 md:group-hover/day:opacity-100 md:focus-visible:opacity-100"
                  onClick={() => actions.draft({ date, allDay: true })}
                >
                  + dia inteiro
                </button>
              </div>
              <div className="relative" style={{ height: y(bottom) + 12 }}>
                {hours.map((h) => (
                  <div key={h} className="absolute inset-x-0 border-t border-zinc-100 dark:border-zinc-800" style={{ top: y(h) }} />
                ))}
                {windows.map((w) => (
                  <button
                    key={w.startMin}
                    className="absolute inset-x-1 flex flex-col overflow-hidden rounded-lg border border-dashed border-zinc-200 px-2 pt-1 text-left text-[11px] text-zinc-400 hover:border-violet-400 hover:bg-violet-500/5 hover:text-violet-600 dark:border-zinc-800"
                    style={{ top: y(w.startMin), height: (w.endMin - w.startMin) * PX_PER_MIN }}
                    onClick={() => setPicker({ date, window: w })}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => drop(e, date, w)}
                  >
                    Livre {formatMinute(w.startMin)}–{formatMinute(w.endMin)}
                  </button>
                ))}
                {placed.map(({ task, lane, lanes }) => (
                  <button
                    key={task.id}
                    draggable={task.status === "pending"}
                    onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, task.id)}
                    className={`absolute flex flex-wrap content-start gap-x-1 overflow-hidden rounded-lg border-l-4 px-2 pt-0.5 text-left text-xs ${
                      task.status === "done" ? "border-zinc-400 bg-zinc-100 text-zinc-500 line-through dark:bg-zinc-800" : tint(task.color)
                    }`}
                    style={{
                      top: y(task.startMin!),
                      height: Math.max(20, (task.endMin! - task.startMin!) * PX_PER_MIN - 2),
                      left: `calc(${(lane / lanes) * 100}% + 4px)`,
                      width: `calc(${100 / lanes}% - 8px)`,
                    }}
                    onClick={() => actions.open(task.id)}
                  >
                    <span className="font-medium">{task.recurrence ? "↻ " : ""}{task.title}</span>{" "}
                    <span className="opacity-70">
                      {formatMinute(task.startMin!)}–{formatMinute(task.endMin!)}
                    </span>
                  </button>
                ))}
                {date === now.date && now.minute >= top && now.minute <= bottom && (
                  <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t-2 border-red-500" style={{ top: y(now.minute) }} />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {picker && (
        <Modal title={`Livre das ${formatMinute(picker.window.startMin)} às ${formatMinute(picker.window.endMin)}`} onClose={() => setPicker(null)}>
          <button
            className="btn-primary mb-4 w-full"
            onClick={() => {
              const startMin = Math.min(Math.ceil(picker.window.startMin / SNAP) * SNAP, picker.window.endMin - 5);
              actions.draft({ date: picker.date, startMin, endMin: Math.min(startMin + 60, picker.window.endMin) });
              setPicker(null);
            }}
          >
            + Nova tarefa neste horário
          </button>
          {fitting.length > 0 && <p className="mb-2 text-xs font-medium text-zinc-500">Ou encaixe uma que já existe</p>}
          {fitting.map((t) => (
            <button
              key={t.id}
              className="btn mb-1.5 flex w-full !justify-between text-left !whitespace-normal"
              onClick={() => {
                schedule(t, picker.date, picker.window, picker.window.startMin);
                setPicker(null);
              }}
            >
              <span className="line-clamp-2 min-w-0">{t.title}</span>
              <span className="shrink-0 text-zinc-500">{t.estimateMin} min</span>
            </button>
          ))}
        </Modal>
      )}
    </div>
  );
}
