"use client";

import { useCallback, useEffect, useState } from "react";
import { request } from "./api";
import { ask } from "./ui";

interface Token {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  people: boolean;
}

const when = (iso: string) => new Date(iso).toLocaleString("pt-BR");

function Rows({ items, onRevoke, onPeople }: { items: Token[]; onRevoke: (item: Token) => void; onPeople: (item: Token, people: boolean) => void }) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map((t) => (
        <li key={t.id} className="flex items-center justify-between gap-2 card p-4">
          <span className="min-w-0">
            <span className="line-clamp-2 font-medium">{t.name}</span>
            <span className="block text-xs text-zinc-500">
              Criado em {when(t.createdAt)} · {t.lastUsedAt ? `usado em ${when(t.lastUsedAt)}` : "nunca usado"}
            </span>
            <label className="mt-1 flex items-center gap-2 text-xs">
              <input type="checkbox" className="!w-auto" checked={t.people} onChange={(e) => onPeople(t, e.target.checked)} />
              Acessar pessoas e círculos
            </label>
          </span>
          <button className="btn-ghost hover:!text-red-600" onClick={() => onRevoke(t)}>
            Revogar
          </button>
        </li>
      ))}
    </ul>
  );
}

function useAccess(endpoint: string) {
  const [items, setItems] = useState<Token[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(
    () => request<Token[]>(endpoint).then(setItems).catch((e: Error) => setError(e.message)),
    [endpoint],
  );
  useEffect(() => {
    load();
  }, [load]);

  const revoke = async (item: Token) => {
    if (!(await ask({ title: `Revogar o acesso de "${item.name}"?`, message: "A conexão para de funcionar na hora.", confirm: "Revogar", danger: true }))) return;
    await request(`${endpoint}/${item.id}`, "DELETE").catch((e: Error) => setError(e.message));
    await load();
  };
  const setPeople = async (item: Token, people: boolean) => {
    await request(`${endpoint}/${item.id}`, "PATCH", { people }).catch((e: Error) => setError(e.message));
    await load();
  };
  return { items, error, setError, load, revoke, setPeople };
}

/** Anything with access to the tasks, with a button to cut it off. */
export function AccessList({ endpoint, empty }: { endpoint: string; empty: string }) {
  const { items, error, revoke, setPeople } = useAccess(endpoint);
  return (
    <>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {items?.length === 0 && <p className="text-sm text-zinc-500">{empty}</p>}
      <Rows items={items ?? []} onRevoke={revoke} onPeople={setPeople} />
    </>
  );
}

export function TokenManager({ url }: { url: string }) {
  const { items, error, setError, load, revoke, setPeople } = useAccess("/api/tokens");
  const [name, setName] = useState("");
  const [created, setCreated] = useState("");

  return (
    <div className="space-y-4 text-sm">
      <p>Para programas sem login no navegador. O token dá acesso a todas as suas tarefas e aparece uma única vez.</p>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            setError("");
            setCreated((await request<{ token: string }>("/api/tokens", "POST", { name })).token);
            setName("");
            await load();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: script no servidor" aria-label="Nome do token" />
        <button className="btn-primary shrink-0">Criar token</button>
      </form>
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {created && (
        <div className="space-y-2 rounded-xl border border-violet-300 p-3 dark:border-violet-900">
          <p className="font-medium">Copie agora. No Claude Code, rode:</p>
          <pre className="overflow-x-auto rounded-lg bg-zinc-200 p-2 text-xs dark:bg-zinc-800">
            {`claude mcp add --transport http give-me-time ${url} --header "Authorization: Bearer ${created}"`}
          </pre>
        </div>
      )}
      <Rows items={items ?? []} onRevoke={revoke} onPeople={setPeople} />
    </div>
  );
}
