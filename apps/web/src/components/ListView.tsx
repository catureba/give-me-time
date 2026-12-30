"use client";

import { addDays, birthdaysBetween, coversDay, formatMinute, viewTasks } from "@gmt/core";
import { Badges } from "./badges";
import { Birthdays } from "./Birthdays";
import { tint } from "./colors";
import { dayLabel, type ViewProps } from "./types";
import { CalendarDays, MapPin } from "lucide-react";
import { Empty } from "./ui";

const DAYS = 60;

export function ListView({ tasks, all, projects, people, now, actions }: ViewProps) {
  const last = addDays(now.date, DAYS - 1);
  const shown = viewTasks(tasks, now.date, last);
  const birthdays = new Set(birthdaysBetween(people, now.date, last).map((b) => b.date));
  const days = Array.from({ length: DAYS }, (_, i) => addDays(now.date, i))
    .map((date) => ({
      date,
      list: shown.filter((t) => coversDay(t, date)).sort((a, b) => (a.startMin ?? -1) - (b.startMin ?? -1)),
    }))
    .filter((d) => d.list.length || birthdays.has(d.date));

  if (!days.length) return <Empty icon={CalendarDays} title="Agenda livre" text={`Nada marcado nos próximos ${DAYS} dias.`} />;
  return (
    <div className="max-w-3xl space-y-5">
      {days.map(({ date, list }) => (
        <section key={date}>
          <h3 className="mb-1.5 text-sm font-semibold first-letter:uppercase">{dayLabel(date, { weekday: "long", day: "numeric", month: "long" })}</h3>
          <div className="mb-1 space-y-1">
            <Birthdays people={people} date={date} />
          </div>
          <ul className="space-y-1">
            {list.map((t) => (
              <li key={t.id}>
                <button className={`flex w-full flex-wrap items-center gap-2 rounded-lg border-l-4 px-3 py-2 text-left text-sm ${tint(t.color)} ${t.status === "done" ? "line-through opacity-60" : ""}`} onClick={() => actions.open(t.id)}>
                  <span className="w-24 shrink-0 opacity-70">
                    {t.startMin === null ? "Dia inteiro" : `${formatMinute(t.startMin)}–${formatMinute(t.endMin!)}`}
                  </span>
                  <span className="line-clamp-2 min-w-0 font-medium">{t.title}</span>
                  {t.location && (
                    <span className="flex items-center gap-1 opacity-70">
                      <MapPin className="size-3 shrink-0" aria-hidden />
                      <span className="line-clamp-1">{t.location}</span>
                    </span>
                  )}
                  <Badges task={t} all={all} projects={projects} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
