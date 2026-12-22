"use client";

import { useEffect, useState, type ClipboardEvent, type FormEvent, type ReactNode } from "react";
import Markdown from "react-markdown";
import { DIFFICULTIES, DIFFICULTY_LABEL, PRIORITY_LABEL, formatMinute, parseTime, type Task } from "@gmt/core";
import { request } from "./api";

interface Entry {
  id: number;
  action: string;
  at: string;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-xs font-medium text-zinc-500">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function TaskPanel({ id, onClose, onChange }: { id: string; onClose: () => void; onChange: () => Promise<void> }) {
  const [task, setTask] = useState<Task | null>(null);
  const [history, setHistory] = useState<Entry[]>([]);
  const [times, setTimes] = useState({ start: "", end: "" });
  const [links, setLinks] = useState("");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    request<{ task: Task; history: Entry[] }>(`/api/tasks/${id}`)
      .then((data) => {
        setTask(data.task);
        setHistory(data.history);
        setTimes({
          start: data.task.startMin === null ? "" : formatMinute(data.task.startMin),
          end: data.task.endMin === null ? "" : formatMinute(data.task.endMin),
        });
        setLinks(data.task.links.join("\n"));
        setPreview(data.task.description.length > 0);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (patch: Partial<Task>) => setTask((t) => t && { ...t, ...patch });

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      await onChange();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const save = (extra: Partial<Task> = {}) =>
    run(() => {
      const t = task!;
      return request(`/api/tasks/${id}`, "PATCH", {
        title: t.title,
        description: t.description,
        images: t.images,
        links: links.split("\n").map((l) => l.trim()).filter(Boolean),
        priority: t.priority,
        difficulty: t.difficulty,
        estimateMin: t.estimateMin,
        date: t.date,
        startMin: t.date ? parseTime(times.start) : null,
        endMin: t.date ? parseTime(times.end) : null,
        ...extra,
      });
    });

  const upload = async (files: Iterable<File>) => {
    setError("");
    try {
      for (const file of files) {
        const form = new FormData();
        form.set("file", file);
        const { name } = await request<{ name: string }>("/api/uploads", "POST", form);
        setTask((t) => t && { ...t, images: [...t.images, name] });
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

  return (
    <div className="fixed inset-0 z-20 flex justify-end bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Detalhe da tarefa"
        className="h-full w-full max-w-lg overflow-y-auto bg-white p-5 dark:bg-zinc-950"
        onClick={(e) => e.stopPropagation()}
        onPaste={paste}
      >
        <div className="mb-3 flex justify-between">
          <h2 className="font-semibold">Detalhe da tarefa</h2>
          <button className="btn" onClick={onClose}>
            Fechar
          </button>
        </div>
        {error && <p role="alert" className="mb-3 rounded-lg bg-red-100 p-2 text-sm text-red-800">{error}</p>}
        {task && (
          <form className="space-y-3" onSubmit={submit}>
            <Field label="Título">
              <input required maxLength={200} value={task.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>

            <div>
              <div className="mb-1 flex justify-between text-xs font-medium text-zinc-500">
                <span>Descrição (markdown)</span>
                <button type="button" className="underline" onClick={() => setPreview(!preview)}>
                  {preview ? "Editar" : "Visualizar"}
                </button>
              </div>
              {preview ? (
                <div className="markdown rounded-lg border border-zinc-200 px-3 text-sm break-words dark:border-zinc-800">
                  <Markdown components={{ a: (p) => <a href={p.href} target="_blank" rel="noreferrer">{p.children}</a> }}>
                    {task.description || "*Sem descrição*"}
                  </Markdown>
                </div>
              ) : (
                <textarea rows={6} aria-label="Descrição" value={task.description} onChange={(e) => set({ description: e.target.value })} />
              )}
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
              <Field label="Data">
                <input type="date" value={task.date ?? ""} onChange={(e) => set({ date: e.target.value || null })} />
              </Field>
              <Field label="Início">
                <input type="time" disabled={!task.date} required={!!task.date} value={times.start} onChange={(e) => setTimes({ ...times, start: e.target.value })} />
              </Field>
              <Field label="Fim">
                <input type="time" disabled={!task.date} required={!!task.date} value={times.end} onChange={(e) => setTimes({ ...times, end: e.target.value })} />
              </Field>
            </div>
            <p className="text-xs text-zinc-500">Sem data, a tarefa fica na caixa e pode ser encaixada nos intervalos livres.</p>

            <Field label="Links (um por linha)">
              <textarea rows={2} value={links} onChange={(e) => setLinks(e.target.value)} />
            </Field>
            {task.links.map((link) => (
              <a key={link} href={link} target="_blank" rel="noreferrer" className="block truncate rounded-lg border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-800">
                <span className="font-medium">{URL.parse(link)?.hostname}</span>{" "}
                <span className="text-zinc-500">{link}</span>
              </a>
            ))}

            <Field label="Imagens (anexe ou cole aqui)">
              <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple onChange={(e) => upload(e.target.files ?? [])} />
            </Field>
            <div className="flex flex-wrap gap-2">
              {task.images.map((name) => (
                <figure key={name} className="text-center">
                  <a href={`/api/uploads/${name}`} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private files served by our own API */}
                    <img src={`/api/uploads/${name}`} alt="Anexo" className="h-24 rounded-lg object-cover" />
                  </a>
                  <button type="button" className="text-xs underline" onClick={() => set({ images: task.images.filter((i) => i !== name) })}>
                    Remover
                  </button>
                </figure>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <button className="btn-primary" disabled={busy}>Salvar</button>
              <button type="button" className="btn" disabled={busy} onClick={() => save({ status: task.status === "done" ? "pending" : "done" })}>
                {task.status === "done" ? "Reabrir" : "Concluir"}
              </button>
              {task.date && (
                <button type="button" className="btn" disabled={busy} onClick={() => save({ date: null, startMin: null, endMin: null })}>
                  Voltar para a caixa
                </button>
              )}
              <button
                type="button"
                className="btn ml-auto text-red-600"
                disabled={busy}
                onClick={() => confirm("Excluir esta tarefa?") && run(() => request(`/api/tasks/${id}`, "DELETE"))}
              >
                Excluir
              </button>
            </div>

            <details className="text-xs text-zinc-500">
              <summary>Histórico</summary>
              {history.map((h) => (
                <p key={h.id}>
                  {new Date(h.at).toLocaleString("pt-BR")} · {h.action}
                </p>
              ))}
            </details>
          </form>
        )}
      </div>
    </div>
  );
}
