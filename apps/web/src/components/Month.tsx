"use client";

import { addDays, coversDay, daysBetween, formatMinute, viewTasks } from "@gmt/core";
import { Birthdays } from "./Birthdays";
import { DOT, tint } from "./colors";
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
    <div className="card overflow-hidden">
      <div className="grid grid-cols-7 text-center text-xs text-zinc-500">
        {days.slice(0, 7).map((d) => (
          <span key={d} className="py-2 capitalize">{dayLabel(d, { weekday: "short" })}</span>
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
              className={`group min-h-16 min-w-0 space-y-0.5 border-t border-l border-zinc-100 p-1 sm:min-h-28 dark:border-zinc-800/70 ${date.startsWith(month.slice(0, 7)) ? "" : "opacity-50"}`}
              // On a phone the chips are too small to aim at: the whole day opens.
              onClickCapture={(e) => {
                if (window.matchMedia("(width < 40rem)").matches) {
                  e.preventDefault();
                  e.stopPropagation();
                  onDay(date);
                }
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const task = shown.find((t) => t.id === e.dataTransfer.getData(DRAG_TYPE));
                if (!task?.date || task.date === date) return;
                const endDate = task.endDate && addDays(date, daysBetween(task.date, task.endDate));
                actions.update(task.id, { date, endDate });
              }}
            >
              <div className="flex justify-between text-xs">
                <button className={date === now.date ? "rounded-full bg-violet-600 px-1.5 whitespace-nowrap text-white" : "px-1.5 whitespace-nowrap"} onClick={() => onDay(date)}>
                  {Number(date.slice(8))}
                </button>
                <button aria-label={`Nova tarefa em ${date}`} className="px-1 text-zinc-500 max-sm:hidden md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100" onClick={() => actions.draft({ date, allDay: true })}>
                  +
                </button>
              </div>
              <Birthdays people={people} date={date} />
              <div className="flex flex-wrap gap-0.5 px-1 sm:hidden" aria-hidden>
                {list.slice(0, 6).map((t) => (
                  <span key={t.id} className={`size-1.5 rounded-full ${t.color ? DOT[t.color] : "bg-violet-500"}`} />
                ))}
              </div>
              {list.slice(0, 3).map((t) => (
                <button
                  key={t.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, t.id)}
                  className={`block w-full truncate rounded border-l-2 max-sm:hidden px-1 text-left text-[11px] ${tint(t.color)} ${t.status === "done" ? "line-through opacity-60" : ""}`}
                  onClick={() => actions.open(t.id)}
                >
                  {t.startMin !== null && <span className="hidden opacity-70 sm:inline">{formatMinute(t.startMin)} </span>}
                  {t.title}
                </button>
              ))}
              {list.length > 3 && (
                <button className="text-[11px] text-zinc-500 max-sm:hidden" onClick={() => onDay(date)}>+{list.length - 3}</button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
