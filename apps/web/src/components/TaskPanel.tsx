"use client";

import { useEffect, useState, type ClipboardEvent, type FormEvent } from "react";
import Markdown from "react-markdown";
import { AlignLeft, Archive, ArchiveRestore, Check, History, Link2, ListChecks, MoreHorizontal, Paperclip, Pin, Repeat, RotateCcw, Tags, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  COLORS,
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  PRIORITY_LABEL,
  describeRecurrence,
  formatMinute,
  parseTime,
  subtasksOf,
  type Task,
} from "@gmt/core";
import { request } from "./api";
import { COLOR_NAME, DOT } from "./colors";
import { RecurrenceEditor } from "./RecurrenceEditor";
import type { Project, Scope } from "./types";
import { Alert, Field, IconButton, Loading, Modal, Section, Segmented, ask, cx } from "./ui";

interface Entry {
  id: number;
  action: string;
  at: string;
}

const DURATIONS = [15, 30, 60, 120];
const REMINDERS = [[0, "Na hora"], [10, "10 min antes"], [30, "30 min antes"], [60, "1 hora antes"], [1440, "1 dia antes"]] as const;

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
  const leave = async () =>
    !dirty || !!(await ask({ title: "Descartar as alterações?", message: "O que você mudou nesta tarefa não foi salvo.", confirm: "Descartar", danger: true }));
  const close = async () => {
    if (await leave()) onClose();
  };

  const task = form?.task;
  const set = (patch: Partial<Task>) => setForm((f) => f && { ...f, task: { ...f.task, ...patch } });
  const occurrence = !!task?.occurrenceOf;
  const series = !!task?.recurrence && !occurrence && !!id;
  const ruleChanged = !!form && !!original && JSON.stringify(task?.recurrence) !== JSON.stringify(JSON.parse(original).task.recurrence);
  const url = `/api/tasks/${encodeURIComponent(id ?? "")}`;

  const run = async (work: () => Promise<unknown>, done?: () => void) => {
    setBusy(true);
    setError("");
    try {
      await work();
      await onChange();
      onClose();
      done?.();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const askScope = async (title: string, danger: boolean, withOne: boolean) =>
    (await ask({
      title,
      danger,
      choices: [
        ...(withOne ? [{ value: "one", label: "Só este" }] : []),
        { value: "following", label: "Este e os próximos" },
        { value: "all", label: "Todos" },
      ],
    })) as Scope | null;

  const save = async () => {
    let scope: Scope = "one";
    if (id && occurrence) {
      const chosen = await askScope("Salvar em quais dias?", false, !ruleChanged);
      if (!chosen) return;
      scope = chosen;
    }
    run(() => (id ? request(`${url}?scope=${scope}`, "PATCH", toPatch(form!)) : request("/api/tasks", "POST", toPatch(form!))), () =>
      toast.success(id ? "Tarefa salva" : "Tarefa criada"),
    );
  };

  /** Going to the trash can be undone, so only a series asks which days. */
  const remove = async () => {
    let scope: Scope = "one";
    if (occurrence) {
      const chosen = await askScope("Excluir quais dias?", true, true);
      if (!chosen) return;
      scope = chosen;
    }
    run(
      () => request(`${url}?scope=${scope}`, "DELETE"),
      () =>
        toast.success("Tarefa excluída", {
          ...(!occurrence && {
            action: {
              label: "Desfazer",
              onClick: () => request(`${url}/restore`, "POST").then(onChange).catch((e: Error) => toast.error(e.message)),
            },
          }),
        }),
    );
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

  const duration = task && (DURATIONS.includes(task.estimateMin) ? String(task.estimateMin) : "other");
  const organization = task
    ? [task.location, ...task.labels, task.color && COLOR_NAME[task.color], task.pinned && "fixada"].filter(Boolean).join(" · ")
    : "";
  const attachments = task ? task.images.length + task.links.length : 0;

  const footer = form && task && (
    <>
      <button form="task-form" className="btn-primary" disabled={busy}>{id ? "Salvar" : "Criar tarefa"}</button>
      {id && !series && (
        <button type="button" className="btn" disabled={busy} onClick={toggleDone}>
          {task.status === "done" ? <RotateCcw className="size-4" aria-hidden /> : <Check className="size-4" aria-hidden />}
          {task.status === "done" ? "Reabrir" : "Concluir"}
        </button>
      )}
      <span className="flex-1" />
      {id && !series && !occurrence && (
        <IconButton
          icon={task.status === "archived" ? ArchiveRestore : Archive}
          label={task.status === "archived" ? "Desarquivar" : "Arquivar"}
          disabled={busy}
          onClick={() => run(() => request(url, "PATCH", { status: task.status === "archived" ? "pending" : "archived" }))}
        />
      )}
      {id && <IconButton icon={Trash2} label="Excluir" className="hover:!text-red-600" disabled={busy} onClick={remove} />}
    </>
  );

  return (
    <Modal side title={id ? "Detalhes da tarefa" : "Nova tarefa"} onClose={close} footer={footer} onPaste={paste}>
      {error && (
        <div className="mb-3">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {!form && !error && <Loading />}
      {form && task && (
        <form id="task-form" className="space-y-4" onSubmit={submit}>
          <textarea
            required
            autoFocus={!id}
            rows={2}
            maxLength={200}
            aria-label="Título"
            placeholder="O que precisa ser feito?"
            className="resize-none !text-base font-medium"
            value={task.title}
            onChange={(e) => set({ title: e.target.value.replace(/\n/g, " ") })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Field label={task.recurrence ? "Começa em" : "Data"}>
                <input type="date" value={task.date ?? ""} onChange={(e) => set({ date: e.target.value || null })} />
              </Field>
              <label className="flex items-end gap-2 pb-2.5 text-sm">
                <input type="checkbox" checked={task.allDay} onChange={(e) => set({ allDay: e.target.checked, date: task.date ?? today, endDate: null })} />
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
            {!task.date && <p className="text-xs text-zinc-500">Sem data, vai para a caixa e é sugerida nos intervalos livres.</p>}
          </div>

          <div className="space-y-1">
            <span className="text-xs font-medium text-zinc-500">Duração</span>
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                label="Duração"
                value={duration!}
                options={[...DURATIONS.map((m) => ({ value: String(m), label: m < 60 ? `${m} min` : `${m / 60} h` })), { value: "other", label: "Outra" }]}
                onChange={(v) => set({ estimateMin: v === "other" ? 45 : Number(v) })}
              />
              {duration === "other" && (
                <input className="!w-24" type="number" min={5} max={720} aria-label="Duração em minutos" value={task.estimateMin} onChange={(e) => set({ estimateMin: Number(e.target.value) })} />
              )}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-xs font-medium text-zinc-500">Prioridade</span>
            <div>
              <Segmented
                label="Prioridade"
                value={String(task.priority)}
                options={Object.entries(PRIORITY_LABEL).map(([value, label]) => ({ value, label }))}
                onChange={(v) => set({ priority: Number(v) })}
              />
            </div>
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
            <Field label="Dificuldade">
              <select value={task.difficulty} onChange={(e) => set({ difficulty: e.target.value as Task["difficulty"] })}>
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>{DIFFICULTY_LABEL[d]}</option>
                ))}
              </select>
            </Field>
          </div>

          <div>
            <Section
              icon={Repeat}
              title="Repetir e lembrar"
              summary={[task.recurrence && describeRecurrence(task.recurrence, task.date ?? today), task.reminders.length > 0 && `${task.reminders.length} lembrete(s)`].filter(Boolean).join(" · ")}
              open={!!task.recurrence}
            >
              <RecurrenceEditor value={task.recurrence} date={task.date ?? today} onChange={(recurrence) => set({ recurrence, date: task.date ?? today, allDay: task.date ? task.allDay : true })} />
              {task.date ? (
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  {REMINDERS.map(([minutes, label]) => (
                    <label key={minutes} className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={task.reminders.includes(minutes)}
                        onChange={(e) => {
                          if (e.target.checked && typeof Notification !== "undefined") Notification.requestPermission();
                          set({ reminders: e.target.checked ? [...task.reminders, minutes] : task.reminders.filter((m) => m !== minutes) });
                        }}
                      />
                      {label}
                    </label>
                  ))}
                  <span className="w-full text-xs text-zinc-500">Os lembretes avisam só com o app aberto no navegador.</span>
                </div>
              ) : (
                <p className="text-xs text-zinc-500">Defina uma data para receber lembretes.</p>
              )}
            </Section>

            <Section icon={AlignLeft} title="Descrição" summary={task.description.split("\n")[0]} open={!!task.description}>
              <div className="flex justify-end">
                <button type="button" className="btn-ghost !py-0.5 text-xs" onClick={() => setPreview(!preview)}>{preview ? "Editar" : "Visualizar"}</button>
              </div>
              {preview ? (
                <div className="markdown rounded-lg border border-zinc-200 px-3 text-sm break-words dark:border-zinc-800">
                  <Markdown components={{ a: (p) => <a href={p.href} target="_blank" rel="noreferrer">{p.children}</a> }}>
                    {task.description || "*Sem descrição*"}
                  </Markdown>
                </div>
              ) : (
                <textarea rows={4} aria-label="Descrição" placeholder="Aceita markdown" value={task.description} onChange={(e) => set({ description: e.target.value })} />
              )}
            </Section>

            <Section
              icon={ListChecks}
              title="Checklist e subtarefas"
              summary={[
                task.checklist.length > 0 && `${task.checklist.filter((c) => c.done).length}/${task.checklist.length}`,
                children.length > 0 && `${children.length} subtarefa(s)`,
              ].filter(Boolean).join(" · ")}
              open={task.checklist.length > 0 || children.length > 0}
            >
              {task.checklist.map((c, i) => {
                const change = (patch: Partial<typeof c>) => set({ checklist: task.checklist.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                return (
                  <div key={i} className="flex items-center gap-2">
                    <input type="checkbox" aria-label={`Marcar ${c.text}`} checked={c.done} onChange={(e) => change({ done: e.target.checked })} />
                    <input aria-label="Item" maxLength={300} className={c.done ? "line-through opacity-60" : ""} value={c.text} onChange={(e) => change({ text: e.target.value })} />
                    <IconButton icon={X} label="Remover item" onClick={() => set({ checklist: task.checklist.filter((_, j) => j !== i) })} />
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
              {id && !occurrence && !task.recurrence && (
                <div className="space-y-2">
                  <span className="text-xs font-medium text-zinc-500">Subtarefas</span>
                  {children.map((c) => (
                    <div key={c.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        aria-label={`Concluir ${c.title}`}
                        checked={c.status === "done"}
                        onChange={(e) => sideEffect(request(`/api/tasks/${c.id}`, "PATCH", { status: e.target.checked ? "done" : "pending" }))}
                      />
                      <button type="button" className="min-w-0 text-left" onClick={async () => (await leave()) && onOpen(c.id)}>
                        <span className="line-clamp-2">{c.title}</span>
                      </button>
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
            </Section>

            <Section icon={Paperclip} title="Anexos e links" summary={attachments > 0 ? attachments : ""} open={attachments > 0}>
              <div className="flex items-center gap-2 text-sm">
                <label className="btn cursor-pointer">
                  <Paperclip className="size-4" aria-hidden /> Anexar imagem
                  <input type="file" className="sr-only" accept="image/png,image/jpeg,image/gif,image/webp" multiple onChange={(e) => upload(e.target.files ?? [])} />
                </label>
                <span className="text-xs text-zinc-500">ou cole aqui</span>
              </div>
              {task.images.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {task.images.map((name) => (
                    <figure key={name} className="relative">
                      <a href={`/api/uploads/${name}`} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element -- private files served by our own API */}
                        <img src={`/api/uploads/${name}`} alt="Anexo" className="h-24 rounded-lg object-cover" />
                      </a>
                      <IconButton icon={X} label="Remover imagem" className="!absolute top-1 right-1 !size-6 bg-white/90 dark:bg-zinc-900/90" onClick={() => set({ images: task.images.filter((i) => i !== name) })} />
                    </figure>
                  ))}
                </div>
              )}
              <Field label="Links (um por linha)">
                <textarea rows={2} value={form.links} onChange={(e) => setForm({ ...form, links: e.target.value })} />
              </Field>
              {task.links.map((link) => (
                <a key={link} href={link} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-800">
                  <Link2 className="size-4 shrink-0 text-zinc-500" aria-hidden />
                  <span className="max-w-1/2 shrink-0 truncate font-medium">{URL.parse(link)?.hostname}</span> <span className="min-w-0 truncate text-zinc-500">{link}</span>
                </a>
              ))}
            </Section>

            <Section icon={Tags} title="Organização" summary={organization} open={!!(task.location || task.labels.length || task.color)}>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Etiquetas (vírgula)">
                  <input value={form.labels} placeholder="casa, estudo" onChange={(e) => setForm({ ...form, labels: e.target.value })} />
                </Field>
                <Field label="Local">
                  <input maxLength={200} value={task.location} onChange={(e) => set({ location: e.target.value })} />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cor">
                <button type="button" className={cx("btn !py-1", task.color === null && "!border-violet-500")} aria-pressed={task.color === null} onClick={() => set({ color: null })}>Sem cor</button>
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    title={COLOR_NAME[c]}
                    aria-label={COLOR_NAME[c]}
                    aria-pressed={task.color === c}
                    className={`size-6 rounded-full ${DOT[c]} ${task.color === c ? "ring-2 ring-violet-500 ring-offset-2 dark:ring-offset-zinc-900" : ""}`}
                    onClick={() => set({ color: c })}
                  />
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={task.pinned} onChange={(e) => set({ pinned: e.target.checked })} />
                <Pin className="size-4" aria-hidden /> Fixar no topo da caixa
              </label>
            </Section>

            <Section
              icon={MoreHorizontal}
              title="Relações"
              summary={[task.parentId && "subtarefa", task.blockedBy.length > 0 && `${task.blockedBy.length} dependência(s)`].filter(Boolean).join(" · ")}
              open={!!(task.parentId || task.blockedBy.length)}
            >
              <div className="grid grid-cols-2 gap-2">
                <Field label="Subtarefa de">
                  <select value={task.parentId ?? ""} onChange={(e) => set({ parentId: e.target.value || null })}>
                    <option value="">Nenhuma</option>
                    {others.map((t) => (
                      <option key={t.id} value={t.id}>{t.title}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Só depois de">
                  <select value="" onChange={(e) => e.target.value && set({ blockedBy: [...task.blockedBy, e.target.value] })}>
                    <option value="">Escolher tarefa…</option>
                    {others.filter((t) => t.status === "pending" && !task.blockedBy.includes(t.id)).map((t) => (
                      <option key={t.id} value={t.id}>{t.title}</option>
                    ))}
                  </select>
                </Field>
              </div>
              {task.blockedBy.map((b) => (
                <div key={b} className="flex items-center justify-between gap-2 text-sm">
                  <span className="line-clamp-2 min-w-0">
                    {all.find((t) => t.id === b)?.title ?? "Tarefa removida"}
                    {all.find((t) => t.id === b)?.status === "done" && <span className="text-emerald-600"> · concluída</span>}
                  </span>
                  <IconButton icon={X} label="Remover dependência" onClick={() => set({ blockedBy: task.blockedBy.filter((x) => x !== b) })} />
                </div>
              ))}
            </Section>

            {id && (
              <Section icon={History} title="Histórico">
                <div className="space-y-1 text-xs text-zinc-500">
                  {history.map((h) => (
                    <p key={h.id}>{new Date(h.at).toLocaleString("pt-BR")} · {h.action}</p>
                  ))}
                </div>
              </Section>
            )}
          </div>
          {series && <Alert>Você está editando a série inteira. Para concluir um dia, abra-o pelo calendário.</Alert>}
        </form>
      )}
    </Modal>
  );
}
