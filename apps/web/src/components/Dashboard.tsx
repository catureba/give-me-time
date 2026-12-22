"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { addDays, zonedNow, type Task, type ZonedNow } from "@gmt/core";
import { Agenda } from "./Agenda";
import { request } from "./api";
import { Inbox } from "./Inbox";
import { NextTask } from "./NextTask";
import { TaskPanel } from "./TaskPanel";

export interface Stats {
  xp: number;
  level: number;
  levelStart: number;
  nextLevel: number;
  streak: number;
}

export interface Actions {
  open: (id: string) => void;
  create: (input: Partial<Task>) => Promise<void>;
  update: (id: string, patch: Partial<Task>) => Promise<void>;
  start: (id: string) => Promise<void>;
}

const VIEWS = { today: "Hoje", week: "Semana", inbox: "Caixa" } as const;
type View = keyof typeof VIEWS;

const browserNow = () => zonedNow(Intl.DateTimeFormat().resolvedOptions().timeZone);

export function Dashboard() {
  const [view, setView] = useState<View>("today");
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [now, setNow] = useState<ZonedNow | null>(null);
  const [offset, setOffset] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const [list, numbers] = await Promise.all([
      request<Task[]>("/api/tasks"),
      request<Stats>("/api/stats"),
    ]);
    setTasks(list);
    setStats(numbers);
    setNow(browserNow());
  }, []);

  // Also picks up changes made by the AI through MCP.
  useEffect(() => {
    const load = () => refresh().catch((e: Error) => setError(e.message));
    load();
    const timer = setInterval(load, 60_000);
    window.addEventListener("focus", load);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [refresh]);

  const run = async (work: Promise<unknown>) => {
    try {
      setError("");
      await work;
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const actions: Actions = {
    open: setOpenId,
    create: (input) => run(request("/api/tasks", "POST", input)),
    update: (id, patch) => run(request(`/api/tasks/${id}`, "PATCH", patch)),
    start: (id) => run(request(`/api/tasks/${id}/start`, "POST")),
  };

  if (!tasks || !stats || !now) {
    return <p className="p-8 text-sm text-zinc-500">{error || "Carregando…"}</p>;
  }

  const progress = ((stats.xp - stats.levelStart) / (stats.nextLevel - stats.levelStart)) * 100;
  const overdue = tasks.filter((t) => t.date && t.date < now.date && t.status === "pending");
  const day = addDays(now.date, view === "week" ? offset * 7 : offset);
  // Weeks start on Monday.
  const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  const days = view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(monday, i)) : [day];

  return (
    <div className="mx-auto max-w-7xl p-4">
      <header className="mb-4 flex flex-wrap items-center gap-4">
        <h1 className="text-xl font-semibold">Give Me Time</h1>
        <nav className="flex gap-1">
          {(Object.keys(VIEWS) as View[]).map((key) => (
            <button
              key={key}
              className={view === key ? "btn-primary" : "btn"}
              onClick={() => {
                setView(key);
                setOffset(0);
              }}
            >
              {VIEWS[key]}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <span title="Dias seguidos com tarefa concluída">🔥 {stats.streak}</span>
          <div className="w-40" title={`${stats.xp} XP de ${stats.nextLevel}`}>
            <div className="flex justify-between text-xs">
              <span>Nível {stats.level}</span>
              <span>{stats.xp} XP</span>
            </div>
            <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className="h-2 rounded-full bg-violet-600" style={{ width: `${progress}%` }} />
            </div>
          </div>
          <Link href="/settings" className="btn">
            Conectar IA
          </Link>
        </div>
      </header>

      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-red-100 p-2 text-sm text-red-800">
          {error}
        </p>
      )}

      {view === "inbox" ? (
        <Inbox tasks={tasks} actions={actions} grid />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
          <main className="min-w-0 space-y-4">
            <NextTask tasks={tasks} now={now} actions={actions} />
            {overdue.length > 0 && (
              <section className="rounded-xl border border-amber-300 p-3 text-sm dark:border-amber-800">
                <h2 className="mb-1 font-semibold">Ficaram para trás</h2>
                {overdue.map((t) => (
                  <button key={t.id} className="btn mr-1 mb-1" onClick={() => actions.open(t.id)}>
                    {t.title}
                  </button>
                ))}
              </section>
            )}
            <div className="flex items-center gap-2">
              <button className="btn" aria-label="Anterior" onClick={() => setOffset(offset - 1)}>
                ‹
              </button>
              <button className="btn" onClick={() => setOffset(0)}>
                Hoje
              </button>
              <button className="btn" aria-label="Próximo" onClick={() => setOffset(offset + 1)}>
                ›
              </button>
            </div>
            <Agenda days={days} tasks={tasks} now={now} actions={actions} />
          </main>
          <aside>
            <Inbox tasks={tasks} actions={actions} />
          </aside>
        </div>
      )}

      {openId && (
        <TaskPanel key={openId} id={openId} onClose={() => setOpenId(null)} onChange={refresh} />
      )}
    </div>
  );
}
