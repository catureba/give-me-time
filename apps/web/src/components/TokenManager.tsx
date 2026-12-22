"use client";

import { useEffect, useState } from "react";
import { request } from "./api";

interface Token {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

const when = (iso: string) => new Date(iso).toLocaleString("pt-BR");

export function TokenManager({ url }: { url: string }) {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [name, setName] = useState("");
  const [created, setCreated] = useState("");
  const [error, setError] = useState("");

  const load = () => request<Token[]>("/api/tokens").then(setTokens).catch((e: Error) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4 text-sm">
      <p>Crie um token para cada IA ou computador. Ele dá acesso a todas as suas tarefas e aparece uma única vez.</p>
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
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Claude Code no Mac" aria-label="Nome do token" />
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
      <ul className="space-y-2">
        {tokens.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
            <span>
              <span className="font-medium">{t.name}</span>
              <span className="block text-xs text-zinc-500">
                Criado em {when(t.createdAt)} · {t.lastUsedAt ? `usado em ${when(t.lastUsedAt)}` : "nunca usado"}
              </span>
            </span>
            <button
              className="btn text-red-600"
              onClick={async () => {
                if (!confirm(`Revogar o token "${t.name}"?`)) return;
                await request(`/api/tokens/${t.id}`, "DELETE").catch((e: Error) => setError(e.message));
                await load();
              }}
            >
              Revogar
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
