"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Circle, Membership, Person } from "@gmt/core";
import { ArrowLeft, Check, PartyPopper, Undo2, UsersRound } from "lucide-react";
import { request } from "./api";
import { CHANGED } from "./Shell";
import { Alert, Empty, Loading, PageHeader, Segmented, cx } from "./ui";

type Face = Pick<Person, "id" | "name" | "nickname" | "photo">;

interface Game {
  today: number;
  total: number;
  pairs: { a: Face; b: Face; reasons: string[] }[];
  people: Face[];
  circles: Pick<Circle, "id" | "name">[];
  members: Pick<Membership, "circleId" | "personId">[];
}

const GOAL = 10;
/** Saved as "A é <type> de B", so these read the same in both directions. */
const QUICK = [
  { label: "Amigos", type: "amigo(a)" },
  { label: "Colegas", type: "colega" },
  { label: "Família", type: "parente" },
];

function Avatar({ person, size }: { person: Face; size: string }) {
  return person.photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/api/uploads/${person.photo}`} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
  ) : (
    <span aria-hidden className={`${size} grid shrink-0 place-items-center rounded-full bg-zinc-200 font-semibold dark:bg-zinc-800`}>
      {person.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Connect() {
  const [mode, setMode] = useState<"pairs" | "circle">("pairs");
  const [circle, setCircle] = useState("");
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState("");
  const [last, setLast] = useState<{ a: Face; b: Face; said: string } | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());

  const load = useCallback(
    () => request<Game>(`/api/connect${mode === "pairs" && circle ? `?circle=${encodeURIComponent(circle)}` : ""}`).then(setGame),
    [mode, circle],
  );
  useEffect(() => {
    load().catch((e: Error) => setError(e.message));
  }, [load]);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      setError("");
      await work();
      await load();
      window.dispatchEvent(new Event(CHANGED));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  if (!game) return error ? <Alert tone="error">{error}</Alert> : <Loading />;

  const pair = game.pairs[0];
  const answer = (said: string, body: { answer: "related"; type: string } | { answer: "none" | "skip" }) =>
    run(async () => {
      await request("/api/connect", "POST", { personId: pair.a.id, relatedId: pair.b.id, ...body });
      setLast({ a: pair.a, b: pair.b, said });
      setOther("");
    });

  const target = game.circles.find((c) => c.name === circle);
  const inside = new Set(game.members.filter((m) => m.circleId === target?.id).map((m) => m.personId));
  const outside = game.people.filter((p) => !inside.has(p.id));
  const picked = outside.filter((p) => chosen.has(p.id));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Conectar pessoas" subtitle={`${game.today} de ${GOAL} respostas hoje`}>
        <Link href="/people" className="btn-ghost">
          <ArrowLeft className="size-4" aria-hidden /> Pessoas
        </Link>
      </PageHeader>
      <div role="progressbar" aria-label="Meta de hoje" aria-valuemin={0} aria-valuemax={GOAL} aria-valuenow={Math.min(game.today, GOAL)} className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div className="h-2 rounded-full bg-violet-600 transition-all" style={{ width: `${Math.min(100, (game.today / GOAL) * 100)}%` }} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Rodada"
          value={mode}
          onChange={(v) => {
            setMode(v);
            setChosen(new Set());
          }}
          options={[
            { value: "pairs", label: "Se conhecem?" },
            { value: "circle", label: "Quem é daqui?" },
          ]}
        />
        <select
          className="!w-auto !py-1.5"
          aria-label="Círculo"
          value={circle}
          onChange={(e) => {
            setCircle(e.target.value);
            setChosen(new Set());
          }}
        >
          <option value="">{mode === "pairs" ? "Todos os círculos" : "Escolha um círculo…"}</option>
          {game.circles.map((c) => (
            <option key={c.id} value={c.name}>{c.name}</option>
          ))}
        </select>
      </div>
      {error && <Alert tone="error">{error}</Alert>}

      {mode === "pairs" &&
        (pair ? (
          <div className="card space-y-5 p-5">
            <div className="grid grid-cols-2 gap-3">
              {[pair.a, pair.b].map((p) => (
                <Link key={p.id} href={`/people?id=${p.id}`} className="flex flex-col items-center gap-2 text-center">
                  <Avatar person={p} size="size-24 text-3xl" />
                  <span className="text-sm font-medium break-words">{p.name}</span>
                  {p.nickname && <span className="text-xs text-zinc-500">{p.nickname}</span>}
                </Link>
              ))}
            </div>
            <p className="text-center text-sm text-zinc-500 first-letter:uppercase">{pair.reasons.join(" · ")}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {QUICK.map((q) => (
                <button key={q.type} className="btn-primary" disabled={busy} onClick={() => answer(q.label, { answer: "related", type: q.type })}>
                  {q.label}
                </button>
              ))}
              <button className="btn" disabled={busy} onClick={() => answer("Não se conhecem", { answer: "none" })}>Não se conhecem</button>
              <button className="btn-ghost" disabled={busy} onClick={() => answer("Pulado", { answer: "skip" })}>Pular</button>
            </div>
            <form
              className="flex flex-wrap items-center justify-center gap-2 text-sm"
              onSubmit={(e) => {
                e.preventDefault();
                answer(other, { answer: "related", type: other });
              }}
            >
              <span>{pair.a.nickname || pair.a.name} é</span>
              <input className="!w-36" required maxLength={60} placeholder="mãe, chefe…" aria-label="Outra relação" value={other} onChange={(e) => setOther(e.target.value)} />
              <span>de {pair.b.nickname || pair.b.name}</span>
              <button className="btn" disabled={busy}>Salvar</button>
            </form>
            <p className="text-center text-xs text-zinc-400">{game.total === 1 ? "Último par" : `${game.total} pares na fila`}</p>
          </div>
        ) : (
          <Empty icon={PartyPopper} title="Nenhum par para perguntar" text="Coloque mais gente nos círculos, na rodada “Quem é daqui?”." />
        ))}

      {mode === "pairs" && last && (
        <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-zinc-500">
          <span>
            {last.a.name} e {last.b.name}: {last.said}
          </span>
          <button
            className="btn-ghost"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await request("/api/connect", "DELETE", { personId: last.a.id, relatedId: last.b.id });
                setLast(null);
              })
            }
          >
            <Undo2 className="size-4" aria-hidden /> Desfazer
          </button>
        </div>
      )}

      {mode === "circle" &&
        (!target ? (
          <Empty icon={UsersRound} title={game.circles.length ? "Escolha um círculo" : "Nenhum círculo ainda"} text={game.circles.length ? undefined : "Crie os círculos na tela Pessoas."} />
        ) : outside.length === 0 ? (
          <Empty icon={PartyPopper} title="Todo mundo já está neste círculo" />
        ) : (
          <>
            <p className="text-sm text-zinc-500">Toque em quem também é de {target.name}. {inside.size} já estão.</p>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {outside.map((p) => (
                <li key={p.id}>
                  <button
                    aria-pressed={chosen.has(p.id)}
                    className={cx("card relative flex w-full flex-col items-center gap-2 p-3", chosen.has(p.id) && "!border-violet-600 ring-2 ring-violet-600")}
                    onClick={() => {
                      const next = new Set(chosen);
                      if (!next.delete(p.id)) next.add(p.id);
                      setChosen(next);
                    }}
                  >
                    {chosen.has(p.id) && <Check className="absolute top-2 right-2 size-4 text-violet-600" aria-hidden />}
                    <Avatar person={p} size="size-12" />
                    <span className="w-full truncate text-xs font-medium">{p.nickname || p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="sticky bottom-20 flex justify-center md:bottom-4">
              <button
                className="btn-primary shadow-lg !whitespace-normal"
                disabled={busy || picked.length === 0}
                onClick={() =>
                  run(async () => {
                    await request("/api/connect/circle", "POST", { circle: target.name, personIds: picked.map((p) => p.id) });
                    setChosen(new Set());
                  })
                }
              >
                Adicionar {picked.length || ""} a {target.name}
              </button>
            </div>
          </>
        ))}
    </div>
  );
}
