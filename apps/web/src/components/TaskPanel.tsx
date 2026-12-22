"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type ReactNode } from "react";
import Markdown from "react-markdown";
import {
  COLORS,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  PRIORITY_LABEL,
  formatMinute,
  parseTime,
  subtasksOf,
  type Task,
} from "@gmt/core";
import { request } from "./api";
import { COLOR_NAME, DOT } from "./colors";
import { RecurrenceEditor } from "./RecurrenceEditor";
import type { Project, Scope } from "./types";

interface Entry {
  id: number;
  action: string;
  at: string;
}

const REMINDERS = [[0, "Na hora"], [10, "10 min antes"], [30, "30 min antes"], [60, "1 hora antes"], [1440, "1 dia antes"]] as const;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-xs font-medium text-zinc-500">
      <span>{label}</span>
      {children}
    </label>
  );
}

interface Form {
  task: Task;
  start: string;
  end: string;
  links: string;
  labels: string;
}

const toForm = (task: Task): Form => ({
  task,
  start: task.startMin === null ? "" : formatMinute(task.startMin),
  end: task.endMin === null ? "" : formatMinute(task.endMin),
  links: task.links.join("\n"),
  labels: task.labels.join(", "),
});

const blank = (prefill: Partial<Task> = {}): Task => ({
  id: "",
  title: "",
  description: "",
  links: [],
  images: [],
  priority: 2,
  difficulty: "medium",
  estimateMin: 30,
  status: "pending",
  origin: "manual",
  date: null,
  startMin: null,
  endMin: null,
  startedAt: null,
  completedAt: null,
  createdAt: "",
  updatedAt: "",
  allDay: false,
  endDate: null,
  recurrence: null,
  location: "",
  reminders: [],
  color: null,
  pinned: false,
  labels: [],
  checklist: [],
  projectId: null,
  parentId: null,
  blockedBy: [],
  trashedAt: null,
  ...prefill,
});

function toPatch({ task: t, start, end, links, labels }: Form): Partial<Task> {
  const timed = !!t.date && !t.allDay;
  return {
    title: t.title,
    description: t.description,
    images: t.images,
    links: links.split("\n").map((l) => l.trim()).filter(Boolean),
    labels: [...new Set(labels.split(",").map((l) => l.trim().replace(/^#/, "")).filter(Boolean))],
    checklist: t.checklist.filter((c) => c.text.trim()),
    priority: t.priority,
    difficulty: t.difficulty,
    estimateMin: t.estimateMin,
    date: t.date,
    allDay: !!t.date && t.allDay,
    endDate: t.date && t.allDay ? t.endDate : null,
    startMin: timed ? parseTime(start) : null,
    endMin: timed ? parseTime(end) : null,
    recurrence: t.date ? t.recurrence : null,
    location: t.location,
    reminders: t.date ? t.reminders : [],
    color: t.color,
    pinned: t.pinned,
    projectId: t.projectId,
    parentId: t.parentId,
    blockedBy: t.blockedBy,
  };
}

interface Props {
  id: string | null;
  prefill?: Partial<Task>;
  all: Task[];
  projects: Project[];
  today: string;
  onOpen: (id: string) => void;
  onClose: () => void;
  onChange: () => Promise<void>;
}

export function TaskPanel({ id, prefill, all, projects, today, onOpen, onClose, onChange }: Props) {
  const [form, setForm] = useState<Form | null>(() => (id ? null : toForm(blank(prefill))));
  const [original, setOriginal] = useState(() => (id ? "" : JSON.stringify(toForm(blank(prefill)))));
  const [history, setHistory] = useState<Entry[]>([]);
  const [preview, setPreview] = useState(false);
  const [item, setItem] = useState("");
  const [sub, setSub] = useState("");
  const [asking, setAsking] = useState<"save" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    request<{ task: Task; history: Entry[] }>(`/api/tasks/${encodeURIComponent(id)}`)
      .then((data) => {
        const loaded = toForm(data.task);
        setOriginal(JSON.stringify(loaded));
        setForm(loaded);
        setHistory(data.history);
        setPreview(data.task.description.length > 0);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  const dirty = !!form && JSON.stringify(form) !== original;
  const leave = () => !dirty || confirm("Descartar as alterações?");
  const close = () => leave() && onClose();

  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const task = form?.task;
  const set = (patch: Partial<Task>) => setForm((f) => f && { ...f, task: { ...f.task, ...patch } });
  const occurrence = !!task?.occurrenceOf;
  const series = !!task?.recurrence && !occurrence && !!id;
  const ruleChanged = !!form && !!original && JSON.stringify(task?.recurrence) !== JSON.stringify(JSON.parse(original).task.recurrence);
  const url = `/api/tasks/${encodeURIComponent(id ?? "")}`;

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    setAsking(null);
    try {
      await work();
      await onChange();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const save = (scope?: Scope) => {
    if (id && occurrence && !scope) return setAsking("save");
    run(() =>
      id
        ? request(`${url}?scope=${scope ?? "one"}`, "PATCH", toPatch(form!))
        : request("/api/tasks", "POST", toPatch(form!)),
    );
  };

  const remove = (scope?: Scope) => {
    if (occurrence && !scope) return setAsking("delete");
    if (!occurrence && !confirm("Enviar esta tarefa para a lixeira?")) return;
    run(() => request(`${url}?scope=${scope ?? "one"}`, "DELETE"));
  };

  /** Completing saves pending edits first, on this day only. */
  const toggleDone = () =>
    run(async () => {
      let target = url;
      if (dirty) {
        const saved = await request<Task>(url, "PATCH", toPatch(form!));
        target = `/api/tasks/${encodeURIComponent(saved.id)}`;
      }
      await request(target, "PATCH", { status: task!.status === "done" ? "pending" : "done" });
    });

  const upload = async (files: Iterable<File>) => {
    setError("");
    try {
      for (const file of files) {
        const body = new FormData();
        body.set("file", file);
        const { name } = await request<{ name: string }>("/api/uploads", "POST", body);
        setForm((f) => f && { ...f, task: { ...f.task, images: [...f.task.images, name] } });
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const paste = (event: ClipboardEvent) => {
    const files = [...event.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    if (files.length) {
      event.preventDefault();
      upload(files);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save();
  };

  const addItem = () => {
    if (!item.trim()) return;
    set({ checklist: [...task!.checklist, { text: item.trim(), done: false }] });
    setItem("");
  };

  const sideEffect = async (work: Promise<unknown>) => {
    try {
      setError("");
      await work;
      await onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const addSubtask = () => {
    if (!sub.trim()) return;
    sideEffect(request("/api/tasks", "POST", { title: sub.trim(), parentId: task!.id, projectId: task!.projectId }));
    setSub("");
  };

  const others = all.filter((t) => t.id !== task?.id && !t.recurrence && t.status !== "archived");
  const children = task && id && !occurrence ? subtasksOf(task, all) : [];

  return (
    <div className="fixed inset-0 z-20 flex justify-end bg-black/40" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={id ? "Detalhe da tarefa" : "Nova tarefa"}
        className="h-full w-full max-w-lg overflow-y-auto bg-white p-5 dark:bg-zinc-950"
        onClick={(e) => e.stopPropagation()}
        onPaste={paste}
      >
        <div className="mb-3 flex justify-between">
          <h2 className="font-semibold">{id ? "Detalhe da tarefa" : "Nova tarefa"}</h2>
          <button className="btn" onClick={close}>Fechar</button>
        </div>
        {error && <p role="alert" className="mb-3 rounded-lg bg-red-100 p-2 text-sm text-red-800">{error}</p>}
        {form && task && (
          <form className="space-y-3" onSubmit={submit}>
            <Field label="Título">
              <textarea
                required
                autoFocus={!id}
                rows={2}
                maxLength={200}
                value={task.title}
                onChange={(e) => set({ title: e.target.value.replace(/\n/g, " ") })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
              />
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field label={task.recurrence ? "Começa em" : "Data"}>
                <input type="date" value={task.date ?? ""} onChange={(e) => set({ date: e.target.value || null })} />
              </Field>
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input
                  type="checkbox"
                  className="!h-4 !w-4"
                  checked={task.allDay}
                  onChange={(e) => set({ allDay: e.target.checked, date: task.date ?? today, endDate: null })}
                />
                Dia inteiro
              </label>
              {task.date && task.allDay && (
                <Field label="Até (vários dias)">
                  <input type="date" min={task.date} value={task.endDate ?? ""} onChange={(e) => set({ endDate: e.target.value || null })} />
                </Field>
              )}
              {task.date && !task.allDay && (
                <>
                  <Field label="Início">
                    <input type="time" required value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
                  </Field>
                  <Field label="Fim">
                    <input type="time" required value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
                  </Field>
                </>
              )}
            </div>
            {!task.date && <p className="text-xs text-zinc-500">Sem data, a tarefa fica na caixa e pode ser encaixada nos intervalos livres.</p>}

            <RecurrenceEditor value={task.recurrence} date={task.date ?? today} onChange={(recurrence) => set({ recurrence, date: task.date ?? today, allDay: task.date ? task.allDay : true })} />

            {task.date && (
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                <span className="font-medium text-zinc-500">Lembretes:</span>
                {REMINDERS.map(([minutes, label]) => (
                  <label key={minutes} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      className="!h-3.5 !w-3.5"
                      checked={task.reminders.includes(minutes)}
                      onChange={(e) => {
                        if (e.target.checked && typeof Notification !== "undefined") Notification.requestPermission();
                        set({ reminders: e.target.checked ? [...task.reminders, minutes] : task.reminders.filter((m) => m !== minutes) });
                      }}
                    />
                    {label}
                  </label>
                ))}
                <span className="w-full text-zinc-500">Avisam só com o app aberto no navegador.</span>
              </div>
            )}

            <div>
              <div className="mb-1 flex justify-between text-xs font-medium text-zinc-500">
                <span>Descrição (markdown)</span>
                <button type="button" className="underline" onClick={() => setPreview(!preview)}>{preview ? "Editar" : "Visualizar"}</button>
              </div>
              {preview ? (
                <div className="markdown rounded-lg border border-zinc-200 px-3 text-sm break-words dark:border-zinc-800">
                  <Markdown components={{ a: (p) => <a href={p.href} target="_blank" rel="noreferrer">{p.children}</a> }}>
                    {task.description || "*Sem descrição*"}
                  </Markdown>
                </div>
              ) : (
                <textarea rows={4} aria-label="Descrição" value={task.description} onChange={(e) => set({ description: e.target.value })} />
              )}
            </div>

            <div className="space-y-1">
              <span className="text-xs font-medium text-zinc-500">Lista de verificação</span>
              {task.checklist.map((c, i) => {
                const change = (patch: Partial<typeof c>) => set({ checklist: task.checklist.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                return (
                  <div key={i} className="flex items-center gap-2">
                    <input type="checkbox" aria-label={`Marcar ${c.text}`} className="!h-4 !w-4 shrink-0" checked={c.done} onChange={(e) => change({ done: e.target.checked })} />
                    <input aria-label="Item" maxLength={300} className={c.done ? "line-through opacity-60" : ""} value={c.text} onChange={(e) => change({ text: e.target.value })} />
                    <button type="button" aria-label="Remover item" className="btn" onClick={() => set({ checklist: task.checklist.filter((_, j) => j !== i) })}>✕</button>
                  </div>
                );
              })}
              <input
                placeholder="Novo item (Enter)"
                aria-label="Novo item"
                maxLength={300}
                value={item}
                onChange={(e) => setItem(e.target.value)}
                onBlur={addItem}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addItem();
                  }
                }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Field label="Prioridade">
                <select value={task.priority} onChange={(e) => set({ priority: Number(e.target.value) })}>
                  {Object.entries(PRIORITY_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Dificuldade">
                <select value={task.difficulty} onChange={(e) => set({ difficulty: e.target.value as Task["difficulty"] })}>
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>{DIFFICULTY_LABEL[d]}</option>
                  ))}
                </select>
              </Field>
              <Field label="Estimativa (min)">
                <input type="number" min={5} max={720} value={task.estimateMin} onChange={(e) => set({ estimateMin: Number(e.target.value) })} />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Projeto">
                <select value={task.projectId ?? ""} onChange={(e) => set({ projectId: e.target.value || null })}>
                  <option value="">Sem projeto</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Etiquetas (vírgula)">
                <input value={form.labels} placeholder="casa, estudo" onChange={(e) => setForm({ ...form, labels: e.target.value })} />
              </Field>
              <Field label="Local">
                <input maxLength={200} value={task.location} onChange={(e) => set({ location: e.target.value })} />
              </Field>
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input type="checkbox" className="!h-4 !w-4" checked={task.pinned} onChange={(e) => set({ pinned: e.target.checked })} />
                Fixar na caixa
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cor">
              <button type="button" className={task.color === null ? "btn-primary" : "btn"} onClick={() => set({ color: null })}>Sem cor</button>
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  title={COLOR_NAME[c]}
                  aria-label={COLOR_NAME[c]}
                  aria-pressed={task.color === c}
                  className={`h-7 w-7 rounded-full ${DOT[c]} ${task.color === c ? "ring-2 ring-offset-2 ring-violet-500 dark:ring-offset-zinc-950" : ""}`}
                  onClick={() => set({ color: c })}
                />
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Subtarefa de">
                <select value={task.parentId ?? ""} onChange={(e) => set({ parentId: e.target.value || null })}>
                  <option value="">Nenhuma</option>
                  {others.map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </select>
              </Field>
              <Field label="Depois de concluir">
                <select value="" onChange={(e) => e.target.value && set({ blockedBy: [...task.blockedBy, e.target.value] })}>
                  <option value="">Adicionar dependência…</option>
                  {others.filter((t) => t.status === "pending" && !task.blockedBy.includes(t.id)).map((t) => (
                    <option key={t.id} value={t.id}>{t.title}</option>
                  ))}
                </select>
              </Field>
            </div>
            {task.blockedBy.map((b) => (
              <div key={b} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {all.find((t) => t.id === b)?.status === "done" ? "✅" : "⛔"} {all.find((t) => t.id === b)?.title ?? "Tarefa removida"}
                </span>
                <button type="button" className="text-xs underline" onClick={() => set({ blockedBy: task.blockedBy.filter((x) => x !== b) })}>Remover</button>
              </div>
            ))}

            {id && !occurrence && !task.recurrence && (
              <div className="space-y-1">
                <span className="text-xs font-medium text-zinc-500">Subtarefas</span>
                {children.map((c) => (
                  <div key={c.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      aria-label={`Concluir ${c.title}`}
                      className="!h-4 !w-4 shrink-0"
                      checked={c.status === "done"}
                      onChange={(e) => sideEffect(request(`/api/tasks/${c.id}`, "PATCH", { status: e.target.checked ? "done" : "pending" }))}
                    />
                    <button type="button" className="text-left" onClick={() => leave() && onOpen(c.id)}>{c.title}</button>
                  </div>
                ))}
                <input
                  placeholder="Nova subtarefa (Enter)"
                  aria-label="Nova subtarefa"
                  maxLength={200}
                  value={sub}
                  onChange={(e) => setSub(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSubtask();
                    }
                  }}
                />
              </div>
            )}

            <Field label="Links (um por linha)">
              <textarea rows={2} value={form.links} onChange={(e) => setForm({ ...form, links: e.target.value })} />
            </Field>
            {task.links.map((link) => (
              <a key={link} href={link} target="_blank" rel="noreferrer" className="block truncate rounded-lg border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-800">
                <span className="font-medium">{URL.parse(link)?.hostname}</span> <span className="text-zinc-500">{link}</span>
              </a>
            ))}

            <div className="flex items-center gap-2 text-sm">
              <label className="btn cursor-pointer">
                Anexar imagem
                <input type="file" className="sr-only" accept="image/png,image/jpeg,image/gif,image/webp" multiple onChange={(e) => upload(e.target.files ?? [])} />
              </label>
              <span className="text-xs text-zinc-500">ou cole aqui</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {task.images.map((name) => (
                <figure key={name} className="text-center">
                  <a href={`/api/uploads/${name}`} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private files served by our own API */}
                    <img src={`/api/uploads/${name}`} alt="Anexo" className="h-24 rounded-lg object-cover" />
                  </a>
                  <button type="button" className="text-xs underline" onClick={() => set({ images: task.images.filter((i) => i !== name) })}>Remover</button>
                </figure>
              ))}
            </div>

            <div className="sticky -bottom-5 flex flex-wrap gap-2 border-t border-zinc-200 bg-white py-3 dark:border-zinc-800 dark:bg-zinc-950">
              <button className="btn-primary" disabled={busy}>{id ? "Salvar" : "Criar"}</button>
              {id && !series && (
                <button type="button" className="btn" disabled={busy} onClick={toggleDone}>
                  {task.status === "done" ? "Reabrir" : "Concluir"}
                </button>
              )}
              {id && !series && (
                <button type="button" className="btn" disabled={busy} onClick={() => run(() => request(url, "PATCH", { status: task.status === "archived" ? "pending" : "archived" }))} hidden={occurrence}>
                  {task.status === "archived" ? "Desarquivar" : "Arquivar"}
                </button>
              )}
              {id && (
                <button type="button" className="btn ml-auto text-red-600" disabled={busy} onClick={() => remove()}>Excluir</button>
              )}
            </div>
            {series && <p className="text-xs text-zinc-500">Você está editando a série inteira. Para concluir um dia, abra-o pelo calendário.</p>}

            {id && (
              <details className="text-xs text-zinc-500">
                <summary>Histórico</summary>
                {history.map((h) => (
                  <p key={h.id}>{new Date(h.at).toLocaleString("pt-BR")} · {h.action}</p>
                ))}
              </details>
            )}
          </form>
        )}
      </div>

      {asking && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-black/60 p-4" onClick={(e) => e.stopPropagation()}>
          <div role="alertdialog" aria-label="Tarefa que se repete" className="w-full max-w-xs space-y-2 rounded-xl bg-white p-4 dark:bg-zinc-900">
            <h3 className="font-semibold">{asking === "save" ? "Salvar em quais dias?" : "Excluir quais dias?"}</h3>
            {(
              [
                ["one", "Só este"],
                ["following", "Este e os próximos"],
                ["all", "Todos"],
              ] as const
            )
              .filter(([scope]) => !(asking === "save" && ruleChanged && scope === "one"))
              .map(([scope, label]) => (
                <button key={scope} className="btn w-full" autoFocus={scope === "one"} onClick={() => (asking === "save" ? save(scope) : remove(scope))}>
                  {label}
                </button>
              ))}
            <button className="w-full text-sm underline" onClick={() => setAsking(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}
