"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { addDays, isOverdue, zonedNow, type Person, type Task, type ZonedNow } from "@gmt/core";
import { AlertTriangle, ChevronLeft, ChevronRight, FolderKanban, LayoutGrid, ListFilter, Plus, Rows3, Search, StickyNote } from "lucide-react";
import { toast } from "sonner";
import { Agenda } from "./Agenda";
import { request } from "./api";
import { Board } from "./Board";
import { Diet } from "./diet/Diet";
import { Inbox } from "./Inbox";
import { ListView } from "./ListView";
import { Month } from "./Month";
import { NextTask } from "./NextTask";
import { Projects } from "./Projects";
import { CHANGED } from "./Shell";
import { Table } from "./Table";
import { TaskPanel } from "./TaskPanel";
import { Trash } from "./Trash";
import { dayLabel, type Actions, type Project, type ViewProps } from "./types";
import { Alert, Field, IconButton, Loading, PageHeader, Pop, Segmented, cx } from "./ui";
import { useReminders } from "./useReminders";

const CALENDAR = [
  { value: "day", label: "Dia" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
  { value: "list", label: "Agenda" },
] as const;
const TASKS = [
  { value: "inbox", label: "Caixa", icon: StickyNote },
  { value: "board", label: "Quadro", icon: LayoutGrid },
  { value: "table", label: "Tabela", icon: Rows3 },
] as const;
type CalendarView = (typeof CALENDAR)[number]["value"];
type TaskView = (typeof TASKS)[number]["value"];
type View = "" | CalendarView | TaskView | "diet" | "trash";
const ALL_VIEWS: string[] = ["", ...CALENDAR.map((c) => c.value), ...TASKS.map((t) => t.value), "diet", "trash"];

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const addMonths = (date: string, n: number) => {
  const d = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
const greeting = (minute: number) => (minute < 12 * 60 ? "Bom dia" : minute < 18 * 60 ? "Boa tarde" : "Boa noite");

interface Data {
  tasks: Task[];
  projects: Project[];
  trash: Task[];
  people: Person[];
}

export function Dashboard() {
  const router = useRouter();
  const param = useSearchParams().get("view") ?? "";
  const view = (ALL_VIEWS.includes(param) ? param : "") as View;
  const go = (next: View) => router.replace(next ? `/?view=${next}` : "/", { scroll: false });

  const [data, setData] = useState<Data | null>(null);
  const [now, setNow] = useState<ZonedNow | null>(null);
  /** Periods away from today, in the view it was set in. */
  const [moved, setMoved] = useState<{ view: View; by: number }>({ view: "", by: 0 });
  const [panel, setPanel] = useState<{ id: string | null; prefill?: Partial<Task> } | null>(null);
  const [managing, setManaging] = useState(false);
  const [search, setSearch] = useState("");
  const [project, setProject] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const [showOverdue, setShowOverdue] = useState(false);
  const canCreate = useRef(true);
  useEffect(() => {
    canCreate.current = view !== "diet" && view !== "trash";
  }, [view]);

  const refresh = useCallback(async () => {
    const [tasks, projects, trash, { people }] = await Promise.all([
      request<Task[]>("/api/tasks"),
      request<Project[]>("/api/projects"),
      request<Task[]>("/api/tasks?trash=1"),
      request<{ people: Person[] }>("/api/people"),
    ]);
    setData({ tasks, projects, trash, people });
    setNow(zonedNow(timeZone()));
    setError("");
    window.dispatchEvent(new Event(CHANGED));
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
      const typing = (e.target as HTMLElement).closest("input, textarea, select, [role=dialog], [role=alertdialog], [role=menu]");
      if (e.key === "n" && canCreate.current && !typing && !e.metaKey && !e.ctrlKey) {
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
    return error ? <Alert tone="error" icon={AlertTriangle}>{error}</Alert> : <Loading />;
  }
  const { tasks: all, projects, trash, people } = data;

  const run = async (work: Promise<unknown>) => {
    let ok = true;
    try {
      await work;
    } catch (e) {
      ok = false;
      toast.error((e as Error).message);
    }
    await refresh().catch((e: Error) => setError(e.message));
    return ok;
  };
  const at = (id: string) => `/api/tasks/${encodeURIComponent(id)}`;

  const actions: Actions = {
    open: (id) => setPanel({ id }),
    draft: (prefill) => setPanel({ id: null, prefill }),
    create: async (input) => void (await run(request("/api/tasks", "POST", { ...(project && { projectId: project }), ...input }))),
    // Dragging or ticking one day of a series changes only that day.
    update: async (id, patch) => {
      const ok = await run(request(at(id), "PATCH", patch));
      if (ok && patch.status === "done") {
        toast.success("Tarefa concluída", { action: { label: "Desfazer", onClick: () => run(request(at(id), "PATCH", { status: "pending" })) } });
      }
    },
    start: async (id) => void (await run(request(`${at(id)}/start`, "POST"))),
    stop: async (id) => void (await run(request(`${at(id)}/start`, "DELETE"))),
    restore: async (id) => void ((await run(request(`${at(id)}/restore`, "POST"))) && toast.success("Tarefa restaurada")),
    erase: async (id) => void (await run(request(`${at(id)}?permanent=1`, "DELETE"))),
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
  const overdue = tasks.filter((t) => isOverdue(t, now.date));
  const filters = (project ? 1 : 0) + (label ? 1 : 0);

  const by = moved.view === view ? moved.by : 0;
  const move = (n: number) => setMoved({ view, by: n });
  const day = addDays(now.date, view === "week" ? by * 7 : view === "day" ? by : 0);
  const month = addMonths(now.date, by);
  // Weeks start on Monday.
  const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  const days = view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(monday, i)) : [day];
  const period =
    view === "month"
      ? dayLabel(month, { month: "long", year: "numeric" })
      : view === "week"
        ? `${dayLabel(days[0], { day: "numeric", month: "short" })} – ${dayLabel(days[6], { day: "numeric", month: "short" })}`
        : dayLabel(day, { weekday: "long", day: "numeric", month: "long" });

  const isCalendar = CALENDAR.some((c) => c.value === view);
  const isTasks = TASKS.some((t) => t.value === view);
  const title = view === "" ? greeting(now.minute) : isCalendar ? "Calendário" : isTasks ? "Tarefas" : view === "diet" ? "Dieta" : "Lixeira";
  const creating = view !== "diet" && view !== "trash";

  const toolbar = creating && (
    <>
      <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-none">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
        <input className="!py-1.5 !pl-9" type="search" placeholder="Buscar" aria-label="Buscar tarefas" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <Pop
        trigger={
          <button className={cx("btn", filters > 0 && "!border-violet-500 !text-violet-600")} aria-label="Filtros">
            <ListFilter className="size-4" aria-hidden />
            {filters > 0 ? filters : <span className="max-sm:hidden">Filtros</span>}
          </button>
        }
      >
        <Field label="Projeto">
          <select value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">Todos</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </Field>
        {labels.length > 0 && (
          <Field label="Etiqueta">
            <select value={label} onChange={(e) => setLabel(e.target.value)}>
              <option value="">Todas</option>
              {labels.map((l) => (
                <option key={l} value={l}>#{l}</option>
              ))}
            </select>
          </Field>
        )}
        {filters > 0 && (
          <button className="btn w-full" onClick={() => (setProject(""), setLabel(""))}>Limpar filtros</button>
        )}
      </Pop>
      <IconButton icon={FolderKanban} label="Gerenciar projetos" onClick={() => setManaging(true)} />
      <button className="btn-primary hidden sm:inline-flex" title="Atalho: n" onClick={() => actions.draft()}>
        <Plus className="size-4" aria-hidden /> Nova tarefa
      </button>
    </>
  );

  return (
    <>
      <PageHeader title={title} subtitle={view === "" ? dayLabel(now.date, { weekday: "long", day: "numeric", month: "long" }) : undefined}>
        {toolbar}
      </PageHeader>

      {error && (
        <div className="mb-4">
          <Alert tone="error" icon={AlertTriangle}>{error}</Alert>
        </div>
      )}

      {(isCalendar || isTasks) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {isCalendar ? (
            <Segmented label="Visão do calendário" value={view as CalendarView} options={[...CALENDAR]} onChange={go} />
          ) : (
            <Segmented label="Visão das tarefas" value={view as TaskView} options={[...TASKS]} onChange={go} />
          )}
          {isCalendar && view !== "list" && (
            <div className="flex items-center gap-1 max-sm:w-full max-sm:justify-between">
              <IconButton icon={ChevronLeft} label="Anterior" onClick={() => move(by - 1)} />
              <h2 className="min-w-36 text-center text-sm font-medium first-letter:uppercase">{period}</h2>
              <IconButton icon={ChevronRight} label="Próximo" onClick={() => move(by + 1)} />
              <button className="btn" disabled={by === 0} onClick={() => move(0)}>Hoje</button>
            </div>
          )}
        </div>
      )}

      {overdue.length > 0 && (view === "" || view === "day" || view === "week") && (
        <div className="mb-4">
          <Alert tone="warning" icon={AlertTriangle}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto">
                {overdue.length === 1 ? "1 tarefa ficou para trás" : `${overdue.length} tarefas ficaram para trás`}
              </span>
              <button className="btn-ghost !py-0.5" aria-expanded={showOverdue} onClick={() => setShowOverdue(!showOverdue)}>
                {showOverdue ? "Ocultar" : "Ver"}
              </button>
              <button className="btn !py-0.5" onClick={() => overdue.forEach((t) => actions.update(t.id, { date: now.date, endDate: null }))}>
                Trazer para hoje
              </button>
            </div>
            {showOverdue && (
              <ul className="mt-2 space-y-1">
                {overdue.map((t) => (
                  <li key={t.id}>
                    <button className="text-left underline-offset-2 hover:underline" onClick={() => actions.open(t.id)}>
                      <span className="line-clamp-1">{t.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Alert>
        </div>
      )}

      {view === "" || view === "day" ? (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4">
            <NextTask {...props} />
            <Agenda {...props} days={days} />
          </div>
          <aside className="min-w-0">
            <Inbox {...props} />
          </aside>
        </div>
      ) : view === "week" ? (
        <Agenda {...props} days={days} />
      ) : view === "month" ? (
        <Month
          {...props}
          month={month}
          onDay={(date) => {
            setMoved({ view: "day", by: Math.round((Date.parse(date) - Date.parse(now.date)) / 86_400_000) });
            go("day");
          }}
        />
      ) : view === "list" ? (
        <ListView {...props} />
      ) : view === "inbox" ? (
        <Inbox {...props} grid />
      ) : view === "board" ? (
        <Board {...props} />
      ) : view === "table" ? (
        <Table {...props} />
      ) : view === "diet" ? (
        <Diet now={now} />
      ) : (
        <Trash tasks={trash} actions={actions} />
      )}

      {creating && (
        <button className="fixed right-4 bottom-20 z-10 grid size-14 place-items-center rounded-full bg-violet-600 text-white shadow-lg sm:hidden" aria-label="Nova tarefa" onClick={() => actions.draft()}>
          <Plus className="size-6" aria-hidden />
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
    </>
  );
}
