"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { COLORS, birthdaysBetween, zonedNow, addDays, type Circle, type Person, type Relationship, type Membership } from "@gmt/core";
import { request } from "./api";
import { COLOR_NAME, DOT } from "./colors";

interface Directory {
  people: Person[];
  circles: Circle[];
  members: Membership[];
  relationships: Relationship[];
}

type Run = (work: () => Promise<unknown>) => Promise<boolean>;

const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
const photoUrl = (name: string) => `/api/uploads/${name}`;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-xs font-medium text-zinc-500">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Avatar({ person, size }: { person: Pick<Person, "name" | "photo">; size: string }) {
  return person.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photoUrl(person.photo)} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
  ) : (
    <span aria-hidden className={`${size} grid shrink-0 place-items-center rounded-full bg-zinc-200 font-semibold dark:bg-zinc-800`}>
      {person.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-20 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-label={title} className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-xl bg-white p-4 dark:bg-zinc-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between gap-2">
          <h2 className="font-semibold">{title}</h2>
          <button type="button" className="btn" onClick={onClose}>Fechar</button>
        </div>
        {children}
      </div>
    </div>
  );
}

const toForm = (p: Person | null, circles: Map<string, string>) => ({
  name: p?.name ?? "",
  nickname: p?.nickname ?? "",
  photo: p?.photo ?? null,
  emails: p?.emails.join("\n") ?? "",
  phones: p?.phones.join("\n") ?? "",
  day: p?.birthday?.day.toString() ?? "",
  month: p?.birthday?.month.toString() ?? "",
  year: p?.birthday?.year?.toString() ?? "",
  city: p?.city ?? "",
  notes: p?.notes ?? "",
  circles,
});

function PersonForm({ person, data, error, run, onClose, onOpen }: {
  person: Person | null;
  data: Directory;
  error: string;
  run: Run;
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const [form, setForm] = useState(() =>
    toForm(person, new Map(data.members.filter((m) => m.personId === person?.id).map((m) => [m.circleId, m.role]))),
  );
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState("");
  const [other, setOther] = useState("");
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const name = (id: string) => data.people.find((p) => p.id === id)?.name ?? "?";
  const relations = data.relationships.filter((r) => r.personId === person?.id || r.relatedId === person?.id);

  const upload = async (file: File) => {
    const body = new FormData();
    body.set("file", file);
    await run(async () => set({ photo: (await request<{ name: string }>("/api/uploads", "POST", body)).name }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const body = {
      name: form.name,
      nickname: form.nickname,
      photo: form.photo,
      emails: lines(form.emails),
      phones: lines(form.phones),
      birthday: form.day && form.month ? { day: Number(form.day), month: Number(form.month), year: form.year ? Number(form.year) : null } : null,
      city: form.city,
      notes: form.notes,
      circles: [...form.circles].map(([circleId, role]) => ({ circleId, role })),
    };
    const ok = await run(() => request(person ? `/api/people/${person.id}` : "/api/people", person ? "PATCH" : "POST", body));
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal title={person ? person.name : "Nova pessoa"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex items-center gap-3">
          <Avatar person={{ name: form.name || "?", photo: form.photo }} size="h-16 w-16 text-xl" />
          <div className="space-y-1">
            <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" aria-label="Foto" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            {form.photo && <button type="button" className="btn" onClick={() => set({ photo: null })}>Tirar foto</button>}
          </div>
        </div>
        <Field label="Nome"><input required maxLength={200} value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Apelido"><input value={form.nickname} onChange={(e) => set({ nickname: e.target.value })} /></Field>
          <Field label="Cidade ou bairro"><input value={form.city} onChange={(e) => set({ city: e.target.value })} /></Field>
          <Field label="E-mails (um por linha)"><textarea rows={2} value={form.emails} onChange={(e) => set({ emails: e.target.value })} /></Field>
          <Field label="Telefones (um por linha)"><textarea rows={2} value={form.phones} onChange={(e) => set({ phones: e.target.value })} /></Field>
        </div>
        <fieldset className="grid grid-cols-3 gap-2">
          <Field label="Aniversário: dia"><input type="number" min={1} max={31} required={!!form.month} value={form.day} onChange={(e) => set({ day: e.target.value })} /></Field>
          <Field label="Mês"><input type="number" min={1} max={12} required={!!form.day} value={form.month} onChange={(e) => set({ month: e.target.value })} /></Field>
          <Field label="Ano (opcional)"><input type="number" min={1900} max={2100} value={form.year} onChange={(e) => set({ year: e.target.value })} /></Field>
        </fieldset>
        <Field label="Anotações"><textarea rows={4} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
        <fieldset className="space-y-1">
          <legend className="text-xs font-medium text-zinc-500">Círculos</legend>
          {data.circles.length === 0 && <p className="text-sm text-zinc-500">Crie círculos em “Círculos”.</p>}
          {data.circles.map((c) => (
            <div key={c.id} className="flex items-center gap-2 text-sm">
              <label className="flex flex-1 items-center gap-2">
                <input
                  type="checkbox"
                  className="!w-auto"
                  checked={form.circles.has(c.id)}
                  onChange={(e) => {
                    const next = new Map(form.circles);
                    if (e.target.checked) next.set(c.id, "");
                    else next.delete(c.id);
                    set({ circles: next });
                  }}
                />
                {c.name}
              </label>
              {form.circles.has(c.id) && (
                <input className="!w-40" placeholder="Papel" aria-label={`Papel em ${c.name}`} maxLength={60} value={form.circles.get(c.id)} onChange={(e) => set({ circles: new Map(form.circles).set(c.id, e.target.value) })} />
              )}
            </div>
          ))}
        </fieldset>
        <div className="flex justify-between gap-2">
          <button className="btn-primary" disabled={busy}>Salvar</button>
          {person && (
            <button
              type="button"
              className="btn text-red-600"
              onClick={async () => {
                if (confirm(`Apagar "${person.name}" de vez?`) && (await run(() => request(`/api/people/${person.id}`, "DELETE")))) onClose();
              }}
            >
              Excluir
            </button>
          )}
        </div>
      </form>

      {person && (
        <section className="space-y-2 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
          <h3 className="font-semibold">Relações</h3>
          {relations.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2">
              <span>
                <button type="button" className="underline" onClick={() => onOpen(r.personId)}>{name(r.personId)}</button> é {r.type} de{" "}
                <button type="button" className="underline" onClick={() => onOpen(r.relatedId)}>{name(r.relatedId)}</button>
              </span>
              <button type="button" className="btn text-red-600" aria-label="Apagar relação" onClick={() => run(() => request(`/api/relationships/${r.id}`, "DELETE"))}>✕</button>
            </div>
          ))}
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => request("/api/relationships", "POST", { personId: person.id, type, relatedId: other }))) {
                setType("");
                setOther("");
              }
            }}
          >
            <span>{person.nickname || person.name} é</span>
            <input className="!w-32" required maxLength={60} placeholder="mãe, amigo…" aria-label="Relação" value={type} onChange={(e) => setType(e.target.value)} />
            <span>de</span>
            <select className="!w-48" required aria-label="Pessoa relacionada" value={other} onChange={(e) => setOther(e.target.value)}>
              <option value="">Escolha…</option>
              {data.people.filter((p) => p.id !== person.id).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <button className="btn">Adicionar</button>
          </form>
        </section>
      )}
    </Modal>
  );
}

function Circles({ circles, error, run, onClose }: { circles: Circle[]; error: string; run: Run; onClose: () => void }) {
  const [name, setName] = useState("");
  return (
    <Modal title="Círculos" onClose={onClose}>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => request("/api/circles", "POST", { name }))) setName("");
        }}
      >
        <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Novo círculo…" aria-label="Novo círculo" />
        <button className="btn-primary">Criar</button>
      </form>
      {circles.map((c) => {
        const save = (patch: Partial<Circle>) => run(() => request(`/api/circles/${c.id}`, "PATCH", patch));
        return (
          <div key={c.id} className="space-y-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <span className={`h-3 w-3 shrink-0 rounded-full ${DOT[c.color ?? "gray"]}`} />
              <input defaultValue={c.name} maxLength={60} aria-label={`Nome de ${c.name}`} onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && save({ name: e.target.value })} />
              <select className="!w-32" aria-label={`Cor de ${c.name}`} value={c.color ?? ""} onChange={(e) => save({ color: (e.target.value || null) as Circle["color"] })}>
                <option value="">Sem cor</option>
                {COLORS.map((color) => (
                  <option key={color} value={color}>{COLOR_NAME[color]}</option>
                ))}
              </select>
              <button className="btn text-red-600" aria-label={`Excluir ${c.name}`} onClick={() => confirm(`Excluir o círculo "${c.name}"? As pessoas continuam.`) && run(() => request(`/api/circles/${c.id}`, "DELETE"))}>✕</button>
            </div>
            <textarea rows={2} defaultValue={c.places.join("\n")} placeholder="Lugares onde se encontra (um por linha)" aria-label={`Lugares de ${c.name}`} onBlur={(e) => e.target.value !== c.places.join("\n") && save({ places: lines(e.target.value) })} />
          </div>
        );
      })}
    </Modal>
  );
}

export function People({ initialId }: { initialId?: string }) {
  const [data, setData] = useState<Directory | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(initialId ?? null);
  const [managing, setManaging] = useState(false);
  const [search, setSearch] = useState("");
  const [circle, setCircle] = useState("");

  const load = useCallback(() => request<Directory>("/api/people").then(setData), []);
  useEffect(() => {
    load().catch((e: Error) => setError(e.message));
  }, [load]);

  const run: Run = async (work) => {
    try {
      setError("");
      await work();
      await load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  if (!data) return <p className="text-sm text-zinc-500">{error || "Carregando…"}</p>;

  const today = zonedNow(Intl.DateTimeFormat().resolvedOptions().timeZone).date;
  const soon = birthdaysBetween(data.people, today, addDays(today, 30));
  const circlesOf = (id: string) =>
    data.circles.filter((c) => data.members.some((m) => m.circleId === c.id && m.personId === id));
  const term = fold(search.trim());
  const shown = data.people.filter(
    (p) =>
      (!term || fold([p.name, p.nickname, p.city, p.notes, ...p.emails, ...p.phones, ...circlesOf(p.id).flatMap((c) => [c.name, ...c.places])].join("\n")).includes(term)) &&
      (!circle || circlesOf(p.id).some((c) => c.id === circle)),
  );
  const close = () => {
    setOpen(null);
    setError("");
  };
  const person = data.people.find((p) => p.id === open) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <input type="search" className="!w-full sm:!w-64" placeholder="Nome, lugar, anotação…" aria-label="Buscar pessoas" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="!w-auto" aria-label="Círculo" value={circle} onChange={(e) => setCircle(e.target.value)}>
          <option value="">Todos os círculos</option>
          {data.circles.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button className="btn" onClick={() => setManaging(true)}>Círculos</button>
        <button className="btn-primary ml-auto" onClick={() => setOpen("new")}>+ Nova pessoa</button>
      </div>
      {error && !open && !managing && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {soon.length > 0 && (
        <section className="rounded-xl border border-pink-300 p-3 text-sm dark:border-pink-900">
          <h2 className="mb-1 font-semibold">Aniversários nos próximos 30 dias</h2>
          {soon.map(({ date, age, person: p }) => (
            <button key={p.id} className="btn mr-2 mb-1" onClick={() => setOpen(p.id)}>
              🎂 {date.split("-").reverse().slice(0, 2).join("/")} · {p.name}{age === null ? "" : ` (${age})`}
            </button>
          ))}
        </section>
      )}
      {shown.length === 0 && <p className="text-sm text-zinc-500">{data.people.length ? "Ninguém encontrado." : "Nenhuma pessoa cadastrada ainda."}</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {shown.map((p) => (
          <li key={p.id}>
            <button className="flex w-full items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 text-left dark:border-zinc-800 dark:bg-zinc-900" onClick={() => setOpen(p.id)}>
              <Avatar person={p} size="h-12 w-12" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block truncate text-xs text-zinc-500">
                  {[...circlesOf(p.id).map((c) => c.name), p.city].filter(Boolean).join(" · ")}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {(open === "new" || person) && (
        <PersonForm key={open} person={person} data={data} error={error} run={run} onClose={close} onOpen={setOpen} />
      )}
      {managing && <Circles circles={data.circles} error={error} run={run} onClose={() => { setManaging(false); setError(""); }} />}
    </div>
  );
}
