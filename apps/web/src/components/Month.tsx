"use client";

import { addDays, coversDay, daysBetween, formatMinute, viewTasks } from "@gmt/core";
import { Birthdays } from "./Birthdays";
import { tint } from "./colors";
import { DRAG_TYPE, dayLabel, type ViewProps } from "./types";

export const monthGrid = (month: string) => {
  const first = `${month.slice(0, 7)}-01`;
  const start = addDays(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};

export function Month({ month, tasks, people, now, actions, onDay }: ViewProps & { month: string; onDay: (date: string) => void }) {
  const days = monthGrid(month);
  const shown = viewTasks(tasks, days[0], days.at(-1)!);
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="grid grid-cols-7 text-center text-xs text-zinc-500">
        {days.slice(0, 7).map((d) => (
          <span key={d} className="py-1">{dayLabel(d, { weekday: "short" })}</span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((date) => {
          const list = shown
            .filter((t) => coversDay(t, date))
            .sort((a, b) => (a.startMin ?? -1) - (b.startMin ?? -1));
          return (
            <div
              key={date}
              className={`group min-h-24 min-w-0 space-y-0.5 border-t border-l border-zinc-200 p-1 dark:border-zinc-800 ${date.startsWith(month.slice(0, 7)) ? "" : "opacity-50"}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const task = shown.find((t) => t.id === e.dataTransfer.getData(DRAG_TYPE));
                if (!task?.date || task.date === date) return;
                const endDate = task.endDate && addDays(date, daysBetween(task.date, task.endDate));
                actions.update(task.id, { date, endDate });
              }}
            >
              <div className="flex justify-between text-xs">
                <button className={date === now.date ? "rounded-full bg-violet-600 px-1.5 text-white" : "px-1.5"} onClick={() => onDay(date)}>
                  {Number(date.slice(8))}
                </button>
                <button aria-label={`Nova tarefa em ${date}`} className="px-1 text-zinc-500 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100" onClick={() => actions.draft({ date, allDay: true })}>
                  +
                </button>
              </div>
              <Birthdays people={people} date={date} />
              {list.slice(0, 3).map((t) => (
                <button
                  key={t.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, t.id)}
                  className={`block w-full truncate rounded border-l-2 px-1 text-left text-[11px] ${tint(t.color)} ${t.status === "done" ? "line-through opacity-60" : ""}`}
                  onClick={() => actions.open(t.id)}
                >
                  {t.startMin !== null && <span className="hidden opacity-70 sm:inline">{formatMinute(t.startMin)} </span>}
                  {t.title}
                </button>
              ))}
              {list.length > 3 && (
                <button className="text-[11px] text-zinc-500" onClick={() => onDay(date)}>+{list.length - 3}</button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
