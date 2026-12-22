"use client";

import { useEffect, useRef } from "react";
import { addDays, daysBetween, formatMinute, viewTasks, zonedNow, type Task } from "@gmt/core";

/** All-day tasks are reminded relative to 9 in the morning. */
const ALL_DAY_AT = 9 * 60;

/** Browser notifications while the app is open. */
export function useReminders(tasks: Task[] | null, timeZone: string) {
  const sent = useRef(new Set<string>());
  useEffect(() => {
    if (!tasks || typeof Notification === "undefined") return;
    const check = () => {
      if (Notification.permission !== "granted") return;
      const now = zonedNow(timeZone);
      for (const t of viewTasks(tasks, now.date, addDays(now.date, 28))) {
        if (!t.date || t.status !== "pending") continue;
        const left = daysBetween(now.date, t.date) * 1440 + (t.startMin ?? ALL_DAY_AT) - now.minute;
        for (const before of t.reminders) {
          const key = `${t.id}:${before}`;
          // A short grace period covers a tab that was asleep.
          if (left <= before && left > before - 5 && !sent.current.has(key)) {
            sent.current.add(key);
            new Notification(t.title, { body: t.startMin === null ? "Hoje" : `Às ${formatMinute(t.startMin)}`, tag: key });
          }
        }
      }
    };
    check();
    const timer = setInterval(check, 30_000);
    return () => clearInterval(timer);
  }, [tasks, timeZone]);
}
