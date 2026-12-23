"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { addDays, isOverdue, zonedNow, type Person, type Task, type ZonedNow } from "@gmt/core";
import { Agenda } from "./Agenda";
import { request } from "./api";
import { Board } from "./Board";
import { Diet } from "./diet/Diet";
import { Inbox } from "./Inbox";
import { ListView } from "./ListView";
import { Month } from "./Month";
import { NextTask } from "./NextTask";
import { Projects } from "./Projects";
import { Table } from "./Table";
import { TaskPanel } from "./TaskPanel";
import { ThemeSelect } from "./ThemeSelect";
import { Trash } from "./Trash";
import { dayLabel, type Actions, type Project, type Stats, type ViewProps } from "./types";
import { useReminders } from "./useReminders";

const VIEWS = {
  today: "Dia",
  week: "Semana",
  month: "Mês",
  list: "Programação",
  inbox: "Caixa",
  board: "Quadro",
  table: "Tabela",
  diet: "Dieta",
  trash: "Lixeira",
} as const;
type View = keyof typeof VIEWS;

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const addMonths = (date: string, n: number) => {
  const d = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};

export function Dashboard({ signOut }: { signOut?: () => Promise<void> }) {
  const [view, setView] = useState<View>("today");
  const [data, setData] = useState<{ tasks: Task[]; stats: Stats; projects: Project[]; trash: Task[]; people: Person[] } | null>(null);
  const [now, setNow] = useState<ZonedNow | null>(null);
  const [offset, setOffset] = useState(0);
  const [panel, setPanel] = useState<{ id: string | null; prefill?: Partial<Task> } | null>(null);
  const [managing, setManaging] = useState(false);
  const [search, setSearch] = useState("");
  const [project, setProject] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const inDiet = useRef(false);
  useEffect(() => {
    inDiet.current = view === "diet";
  }, [view]);

  const refresh = useCallback(async () => {
    const [tasks, stats, projects, trash, { people }] = await Promise.all([
      request<Task[]>("/api/tasks"),
      request<Stats>("/api/stats"),
      request<Project[]>("/api/projects"),
      request<Task[]>("/api/tasks?trash=1"),
      request<{ people: Person[] }>("/api/people"),
    ]);
    setData({ tasks, stats, projects, trash, people });
    setNow(zonedNow(timeZone()));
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

  // "n" opens a new task from anywhere outside a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest("input, textarea, select, [role=dialog]");
      if (e.key === "n" && !inDiet.current && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setPanel({ id: null });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useReminders(data?.tasks ?? null, timeZone());
  const closePanel = useCallback(() => setPanel(null), []);

  if (!data || !now) {
    return <p className="p-8 text-sm text-zinc-500">{error || "Carregando…"}</p>;
  }
  const { tasks: all, stats, projects, trash, people } = data;

  const run = async (work: Promise<unknown>) => {
    try {
      setError("");
      await work;
    } catch (e) {
      setError((e as Error).message);
    }
    await refresh().catch((e: Error) => setError(e.message));
  };
  const at = (id: string) => `/api/tasks/${encodeURIComponent(id)}`;

  const actions: Actions = {
    open: (id) => setPanel({ id }),
    draft: (prefill) => setPanel({ id: null, prefill }),
    create: (input) => run(request("/api/tasks", "POST", { ...(project && { projectId: project }), ...input })),
    // Dragging or ticking one day of a series changes only that day.
    update: (id, patch) => run(request(at(id), "PATCH", patch)),
    start: (id) => run(request(`${at(id)}/start`, "POST")),
    stop: (id) => run(request(`${at(id)}/start`, "DELETE")),
    restore: (id) => run(request(`${at(id)}/restore`, "POST")),
    erase: (id) => run(request(`${at(id)}?permanent=1`, "DELETE")),
  };

  const term = fold(search.trim());
  const tasks = all.filter(
    (t) =>
      (!term || fold([t.title, t.description, t.location, ...t.labels, ...t.checklist.map((c) => c.text)].join("\n")).includes(term)) &&
      (!project || t.projectId === project) &&
      (!label || t.labels.includes(label)),
  );
  const labels = [...new Set(all.flatMap((t) => t.labels))].sort();
  const props: ViewProps = { tasks, all, projects, people, now, actions };

  const progress = ((stats.xp - stats.levelStart) / (stats.nextLevel - stats.levelStart)) * 100;
  const overdue = tasks.filter((t) => isOverdue(t, now.date));
  const day = addDays(now.date, view === "week" ? offset * 7 : view === "today" ? offset : 0);
  const month = addMonths(now.date, offset);
  // Weeks start on Monday.
  const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  const days = view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(monday, i)) : [day];
  const calendar = view === "today" || view === "week" || view === "month";

  const go = (next: View) => {
    setView(next);
    setOffset(0);
  };

  return (
    <div className="mx-auto max-w-7xl p-4 pb-24">
      <header className="mb-3 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Give Me Time</h1>
        <div className="ml-auto flex flex-wrap items-center gap-3 text-sm">
          <span title="Dias seguidos com tarefa concluída">🔥 {stats.streak}</span>
          <div className="w-32" title={`${stats.xp} XP de ${stats.nextLevel}`}>
            <div className="flex justify-between text-xs">
              <span>Nível {stats.level}</span>
              <span>{stats.xp} XP</span>
            </div>
            <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className="h-2 rounded-full bg-violet-600" style={{ width: `${progress}%` }} />
            </div>
          </div>
          <ThemeSelect />
          <Link href="/people" className="btn">Pessoas</Link>
          <Link href="/sync" className="btn">Google Agenda</Link>
          <Link href="/settings" className="btn">Conectar IA</Link>
          {signOut && (
            <form action={signOut}>
              <button className="btn">Sair</button>
            </form>
          )}
        </div>
      </header>

      <nav className="mb-3 flex gap-1 overflow-x-auto pb-1">
        {(Object.keys(VIEWS) as View[]).map((key) => (
          <button key={key} className={`shrink-0 ${view === key ? "btn-primary" : "btn"}`} aria-pressed={view === key} onClick={() => go(key)}>
            {VIEWS[key]}
            {key === "trash" && trash.length > 0 && ` (${trash.length})`}
          </button>
        ))}
      </nav>

      {view !== "trash" && view !== "diet" && (
        <div className="mb-3 flex flex-wrap gap-2">
          <input className="!w-full sm:!w-64" type="search" placeholder="Buscar…" aria-label="Buscar" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="!w-auto" aria-label="Projeto" value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">Todos os projetos</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          {labels.length > 0 && (
            <select className="!w-auto" aria-label="Etiqueta" value={label} onChange={(e) => setLabel(e.target.value)}>
              <option value="">Todas as etiquetas</option>
              {labels.map((l) => (
                <option key={l} value={l}>#{l}</option>
              ))}
            </select>
          )}
          <button className="btn" onClick={() => setManaging(true)}>Projetos</button>
          <button className="btn-primary ml-auto hidden sm:block" title="Atalho: n" onClick={() => actions.draft()}>+ Nova tarefa</button>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-red-100 p-2 text-sm text-red-800">{error}</p>
      )}

      {calendar ? (
        <div className={view === "month" ? "space-y-4" : "grid gap-4 lg:grid-cols-[1fr_20rem]"}>
          <main className="min-w-0 space-y-4">
            {view !== "month" && <NextTask {...props} />}
            {overdue.length > 0 && (
              <section className="rounded-xl border border-amber-300 p-3 text-sm dark:border-amber-800">
                <h2 className="mb-1 font-semibold">Ficaram para trás</h2>
                {overdue.map((t) => (
                  <span key={t.id} className="mr-2 mb-1 inline-flex gap-1">
                    <button className="btn" onClick={() => actions.open(t.id)}>{t.title}</button>
                    <button className="btn" title="Mover para hoje" onClick={() => actions.update(t.id, { date: now.date, endDate: null })}>→ hoje</button>
                  </span>
                ))}
              </section>
            )}
            <div className="flex items-center gap-2">
              <button className="btn" aria-label="Anterior" onClick={() => setOffset(offset - 1)}>‹</button>
              <button className="btn" onClick={() => setOffset(0)}>Hoje</button>
              <button className="btn" aria-label="Próximo" onClick={() => setOffset(offset + 1)}>›</button>
              {view === "month" && <h2 className="font-semibold first-letter:uppercase">{dayLabel(month, { month: "long", year: "numeric" })}</h2>}
            </div>
            {view === "month" ? (
              <Month
                {...props}
                month={month}
                onDay={(date) => {
                  setView("today");
                  setOffset(Math.round((Date.parse(date) - Date.parse(now.date)) / 86_400_000));
                }}
              />
            ) : (
              <Agenda {...props} days={days} />
            )}
          </main>
          {view !== "month" && (
            <aside>
              <Inbox {...props} />
            </aside>
          )}
        </div>
      ) : view === "inbox" ? (
        <Inbox {...props} grid />
      ) : view === "list" ? (
        <ListView {...props} />
      ) : view === "board" ? (
        <Board {...props} />
      ) : view === "table" ? (
        <Table {...props} />
      ) : view === "diet" ? (
        <Diet now={now} />
      ) : (
        <Trash tasks={trash} actions={actions} />
      )}

      {view !== "diet" && (
        <button className="btn-primary fixed right-4 bottom-4 h-14 w-14 rounded-full !text-2xl shadow-lg sm:hidden" aria-label="Nova tarefa" onClick={() => actions.draft()}>
          +
        </button>
      )}

      {managing && <Projects projects={projects} onClose={() => setManaging(false)} onChange={refresh} />}
      {panel && (
        <TaskPanel
          key={panel.id ?? "new"}
          id={panel.id}
          prefill={panel.prefill}
          all={all}
          projects={projects}
          today={now.date}
          onOpen={actions.open}
          onClose={closePanel}
          onChange={refresh}
        />
      )}
    </div>
  );
}
