"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ClipboardEvent, type FormEvent } from "react";
import { COLORS, MAX_PHOTOS, birthdaysBetween, zonedNow, addDays, type Circle, type Person, type Relationship, type Membership } from "@gmt/core";
import { Cake, FileText, ImagePlus, Plus, Search, Trash2, UserRound, Users, UsersRound, Waypoints, X } from "lucide-react";
import { toast } from "sonner";
import { request } from "./api";
import { COLOR_NAME, DOT } from "./colors";
import { Alert, Empty, Field, IconButton, Loading, Modal, PageHeader, Section, ask } from "./ui";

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
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString("pt-BR", { month: "long" }));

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

const toForm = (p: Person | null, circles: Map<string, string>) => ({
  name: p?.name ?? "",
  nickname: p?.nickname ?? "",
  photo: p?.photo ?? null,
  // Older records have only the profile picture.
  photos: p?.photos.length ? p.photos : p?.photo ? [p.photo] : [],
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
  // From the latest state: photos finish uploading while the user is still typing.
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [dragging, setDragging] = useState(false);
  const name = (id: string) => data.people.find((p) => p.id === id)?.name ?? "?";
  const relations = data.relationships.filter((r) => r.personId === person?.id || r.relatedId === person?.id);

  const send = async (file: Blob, kind: "photo" | "profile") => {
    const body = new FormData();
    body.set("file", file);
    body.set("kind", kind);
    return (await request<{ name: string }>("/api/uploads", "POST", body)).name;
  };

  const sending = async (work: () => Promise<unknown>) => {
    setUploading(true);
    setPhotoError("");
    try {
      await work();
    } catch (e) {
      setPhotoError((e as Error).message);
    }
    setUploading(false);
  };

  /** Each photo is kept; the first one of a person without a picture also becomes it. */
  const upload = (files: File[]) => {
    setDragging(false);
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (uploading || !images.length) return;
    sending(async () => {
      let needsProfile = !form.photo;
      let room = MAX_PHOTOS - form.photos.length;
      for (const file of images) {
        if (room-- <= 0) throw new Error(`Limite de ${MAX_PHOTOS} fotos por pessoa`);
        const name = await send(file, "photo");
        setForm((f) => ({ ...f, photos: [...f.photos, name] }));
        if (needsProfile) {
          set({ photo: await send(file, "profile") });
          needsProfile = false;
        }
      }
    });
  };

  const makeProfile = (name: string) =>
    sending(async () => {
      const response = await fetch(photoUrl(name));
      if (!response.ok) throw new Error("Não consegui abrir essa foto");
      set({ photo: await send(await response.blob(), "profile") });
    });

  const paste = (event: ClipboardEvent) => {
    const images = [...event.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    if (!images.length) return;
    event.preventDefault();
    upload(images);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const body = {
      name: form.name,
      nickname: form.nickname,
      photo: form.photo,
      photos: form.photos,
      emails: lines(form.emails),
      phones: lines(form.phones),
      birthday: form.day && form.month ? { day: Number(form.day), month: Number(form.month), year: form.year ? Number(form.year) : null } : null,
      city: form.city,
      notes: form.notes,
      circles: [...form.circles].map(([circleId, role]) => ({ circleId, role })),
    };
    const ok = await run(() => request(person ? `/api/people/${person.id}` : "/api/people", person ? "PATCH" : "POST", body));
    setBusy(false);
    if (ok) {
      toast.success(person ? "Pessoa salva" : "Pessoa cadastrada");
      onClose();
    }
  };

  return (
    <Modal
      side
      title={person ? person.name : "Nova pessoa"}
      onClose={onClose}
      onPaste={paste}
      onDrop={upload}
      footer={
        <>
          <button form="person-form" className="btn-primary" disabled={busy || uploading}>Salvar</button>
          <span className="flex-1" />
          {person && (
            <IconButton
              icon={Trash2}
              label="Excluir pessoa"
              className="hover:!text-red-600"
              onClick={async () => {
                if (await ask({ title: `Apagar "${person.name}"?`, message: "Não é possível desfazer.", confirm: "Apagar", danger: true }) && (await run(() => request(`/api/people/${person.id}`, "DELETE")))) onClose();
              }}
            />
          )}
        </>
      }
    >
      <form id="person-form" onSubmit={submit} className="space-y-3">
        {error && <Alert tone="error">{error}</Alert>}
        <div
          className={`space-y-2 rounded-xl border border-dashed p-3 ${dragging ? "border-violet-500 bg-violet-50 dark:bg-violet-950/30" : "border-zinc-300 dark:border-zinc-700"}`}
          onDragOver={() => setDragging(true)}
          onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragging(false)}
          onDrop={() => setDragging(false)}
        >
          <div className="flex items-center gap-3">
            <Avatar person={{ name: form.name || "?", photo: form.photo }} size="h-16 w-16 text-xl" />
            <div className="space-y-1">
              <div className="flex flex-wrap gap-2">
                <label className="btn cursor-pointer focus-within:ring-2 focus-within:ring-violet-500">
                  <ImagePlus className="size-4" aria-hidden /> Adicionar fotos
                  <input
                    type="file"
                    multiple
                    className="sr-only"
                    accept="image/png,image/jpeg,image/gif,image/webp"
                    disabled={uploading}
                    onChange={(e) => {
                      upload([...(e.target.files ?? [])]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {form.photo && <button type="button" className="btn" onClick={() => set({ photo: null })}>Tirar foto de perfil</button>}
              </div>
              <p className="text-xs text-zinc-500" role="status">{uploading ? "Tratando fotos…" : "Você também pode arrastar ou colar aqui."}</p>
            </div>
          </div>
          {photoError && <Alert tone="error">{photoError}</Alert>}
          {form.photos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {form.photos.map((name) => (
                <figure key={name} className="relative">
                  <a href={photoUrl(name)} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private files served by our own API */}
                    <img src={photoUrl(name)} alt="Foto da pessoa" className="size-24 rounded-lg object-cover" />
                  </a>
                  <IconButton icon={UserRound} label="Usar como foto de perfil" disabled={uploading} className="!absolute bottom-1 left-1 !size-6 bg-white/90 dark:bg-zinc-900/90" onClick={() => makeProfile(name)} />
                  <IconButton icon={X} label="Remover foto" className="!absolute top-1 right-1 !size-6 bg-white/90 dark:bg-zinc-900/90" onClick={() => set({ photos: form.photos.filter((p) => p !== name) })} />
                </figure>
              ))}
            </div>
          )}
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
        <Section icon={UsersRound} title="Círculos" summary={[...form.circles.keys()].map((id) => data.circles.find((c) => c.id === id)?.name).join(", ")} open={!person || form.circles.size > 0}>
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
        </Section>
      </form>

      {person && (
        <Section icon={Waypoints} title="Relações" summary={relations.length || ""} open={relations.length > 0}>
          {relations.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
              <span>
                <button type="button" className="underline" onClick={() => onOpen(r.personId)}>{name(r.personId)}</button> é {r.type} de{" "}
                <button type="button" className="underline" onClick={() => onOpen(r.relatedId)}>{name(r.relatedId)}</button>
              </span>
              <IconButton icon={X} label="Apagar relação" onClick={() => run(() => request(`/api/relationships/${r.id}`, "DELETE"))} />
            </div>
          ))}
          <form
            className="flex flex-wrap items-center gap-2 text-sm"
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
        </Section>
      )}
    </Modal>
  );
}

function Circles({ circles, error, run, onClose }: { circles: Circle[]; error: string; run: Run; onClose: () => void }) {
  const [name, setName] = useState("");
  return (
    <Modal title="Círculos" onClose={onClose}>
      <div className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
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
              <IconButton
                icon={Trash2}
                label={`Excluir ${c.name}`}
                className="hover:!text-red-600"
                onClick={async () => {
                  if (await ask({ title: `Excluir o círculo "${c.name}"?`, message: "As pessoas continuam cadastradas.", confirm: "Excluir", danger: true })) run(() => request(`/api/circles/${c.id}`, "DELETE"));
                }}
              />
            </div>
            <textarea rows={2} defaultValue={c.places.join("\n")} placeholder="Lugares onde se encontra (um por linha)" aria-label={`Lugares de ${c.name}`} onBlur={(e) => e.target.value !== c.places.join("\n") && save({ places: lines(e.target.value) })} />
          </div>
        );
      })}
      </div>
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
  const [city, setCity] = useState("");
  const [month, setMonth] = useState("");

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

  if (!data) return error ? <Alert tone="error">{error}</Alert> : <Loading />;

  const today = zonedNow(Intl.DateTimeFormat().resolvedOptions().timeZone).date;
  const soon = birthdaysBetween(data.people, today, addDays(today, 30));
  const circlesOf = (id: string) =>
    data.circles.filter((c) => data.members.some((m) => m.circleId === c.id && m.personId === id));
  const term = fold(search.trim());
  const shown = data.people.filter(
    (p) =>
      (!term || fold([p.name, p.nickname, p.city, p.notes, ...p.emails, ...p.phones, ...circlesOf(p.id).flatMap((c) => [c.name, ...c.places])].join("\n")).includes(term)) &&
      (!circle || circlesOf(p.id).some((c) => c.id === circle)) &&
      (!city || fold(p.city?.trim() ?? "") === city) &&
      (!month || p.birthday?.month === Number(month)),
  );
  // One option per city, however it was typed (accents, capitals).
  const cities = [...new Map(data.people.flatMap((p) => (p.city?.trim() ? [[fold(p.city.trim()), p.city.trim()] as const] : [])))]
    .sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  const hasBirthdays = data.people.some((p) => p.birthday);
  const filtered = !!(search || circle || city || month);
  const clear = () => {
    setSearch("");
    setCircle("");
    setCity("");
    setMonth("");
  };
  const close = () => {
    setOpen(null);
    setError("");
  };
  const person = data.people.find((p) => p.id === open) ?? null;

  return (
    <div className="space-y-4">
      <PageHeader title="Pessoas">
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
          <input type="search" className="!py-1.5 !pl-9" placeholder="Nome, lugar, anotação" aria-label="Buscar pessoas" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Link href="/people/connect" className="btn">
          <Waypoints className="size-4" aria-hidden /> Conectar
        </Link>
        <IconButton icon={UsersRound} label="Gerenciar círculos" onClick={() => setManaging(true)} />
        <button className="btn-primary" onClick={() => setOpen("new")}>
          <Plus className="size-4" aria-hidden /> Nova pessoa
        </button>
      </PageHeader>
      {error && !open && !managing && <Alert tone="error">{error}</Alert>}
      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        {data.circles.length > 0 && (
          <select className="sm:!w-auto !py-1.5" aria-label="Círculo" value={circle} onChange={(e) => setCircle(e.target.value)}>
            <option value="">Todos os círculos</option>
            {data.circles.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}
        {cities.length > 0 && (
          <select className="sm:!w-auto !py-1.5" aria-label="Cidade ou bairro" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">Todas as cidades</option>
            {cities.map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        )}
        {hasBirthdays && (
          <select className="sm:!w-auto !py-1.5" aria-label="Mês de aniversário" value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">Aniversário</option>
            {MONTHS.map((label, i) => (
              <option key={label} value={i + 1}>Aniv. em {label}</option>
            ))}
          </select>
        )}
        {filtered && (
          <>
            <button type="button" className="btn" onClick={clear}>
              <X className="size-4" aria-hidden /> Limpar
            </button>
            <span className="col-span-2 text-xs text-zinc-500" role="status">{shown.length} de {data.people.length}</span>
          </>
        )}
      </div>
      {soon.length > 0 && (
        <Alert icon={Cake}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-medium">Próximos aniversários</span>
            {soon.map(({ date, age, person: p }) => (
              <button key={p.id} className="underline-offset-2 hover:underline" title={age === null ? undefined : `Faz ${age} anos`} onClick={() => setOpen(p.id)}>
                {p.nickname || p.name} <span className="text-zinc-500">{date.split("-").reverse().slice(0, 2).join("/")}</span>
              </button>
            ))}
          </div>
        </Alert>
      )}
      {shown.length === 0 &&
        (data.people.length ? (
          <Empty icon={Search} title="Ninguém encontrado" />
        ) : (
          <Empty icon={Users} title="Nenhuma pessoa ainda" text="Cadastre aqui ou peça para a sua IA." />
        ))}
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {shown.map((p) => (
          <li key={p.id} className="min-w-0">
            <button className="card relative flex h-full w-full flex-col items-center gap-2 p-3 text-center sm:flex-row sm:gap-3 sm:text-left hover:border-violet-400" onClick={() => setOpen(p.id)}>
              <Avatar person={p} size="size-16 text-xl sm:size-11 sm:text-base" />
              <span className="w-full min-w-0 sm:flex-1">
                <span className="block truncate text-sm font-medium">{p.name}</span>
                <span className="block truncate text-xs text-zinc-500">
                  {[...circlesOf(p.id).map((c) => c.name), p.city].filter(Boolean).join(" · ")}
                </span>
              </span>
              {p.notes && <FileText className="absolute top-2 right-2 size-4 shrink-0 text-zinc-400 sm:static" aria-label="Tem anotações" />}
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
