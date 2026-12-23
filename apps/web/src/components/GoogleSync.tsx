"use client";

import { useCallback, useEffect, useState } from "react";
import type { Report } from "@/server/google-sync";
import { request } from "./api";
import { RefreshCw, TriangleAlert, Unplug } from "lucide-react";
import { Alert, Loading, ask, cx } from "./ui";

type Direction = "off" | "import" | "export" | "both";

interface Status {
  configured: boolean;
  connected: boolean;
  calendars?: { id: string; summary: string }[];
  error?: string;
  calendarId?: string;
  direction?: Direction;
  birthdays?: boolean;
  lastSyncAt?: string | null;
  report?: Report | null;
}

const DIRECTIONS: [Direction, string, string][] = [
  ["off", "Pausado", "Nada é sincronizado."],
  ["import", "Google → Give Me Time", "Traz os eventos de hoje em diante. O Google Agenda não é alterado."],
  ["export", "Give Me Time → Google", "Envia tarefas com data e aniversários. Nada do Google vem para o app."],
  ["both", "Os dois sentidos", "Criar, alterar e excluir vale nos dois lados. Se o mesmo item mudar nos dois, vence a mudança mais recente."],
];

export function GoogleSync({ callbackUrl }: { callbackUrl: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => request<Status>("/api/google").then(setStatus), []);
  useEffect(() => {
    load().catch((e: Error) => setError(e.message));
  }, [load]);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
    await load().catch((e: Error) => setError(e.message));
    setBusy(false);
  };
  const save = (patch: Partial<Status>) => run(() => request("/api/google", "PATCH", patch));

  if (!status) return error ? <Alert tone="error">{error}</Alert> : <Loading />;
  if (!status.connected) {
    return (
      <div className="card space-y-4 p-5 text-sm">
        {!status.configured && (
          <Alert tone="error" icon={TriangleAlert}>Defina AUTH_SECRET, AUTH_GOOGLE_ID e AUTH_GOOGLE_SECRET no servidor.</Alert>
        )}
        <p>Antes de conectar, no Google Cloud Console do mesmo cliente OAuth do login:</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Ative a <strong>Google Calendar API</strong>.</li>
          <li>
            Adicione este URI de redirecionamento:
            <code className="mt-1 block overflow-x-auto rounded bg-zinc-200 p-2 text-xs dark:bg-zinc-800">{callbackUrl}</code>
          </li>
          <li>Publique a tela de consentimento (em “Teste”, o Google encerra o acesso a cada 7 dias).</li>
        </ol>
        {status.configured && (
          // A full navigation: the route answers with a redirect to Google.
          <a href="/api/google/connect" className="btn-primary inline-block">Conectar Google Agenda</a>
        )}
      </div>
    );
  }

  const report = status.report;
  return (
    <div className="space-y-4 text-sm">
      {(error || status.error) && <Alert tone="error" icon={TriangleAlert}>{error || status.error}</Alert>}
      <div className="card space-y-4 p-5">
      <label className="block space-y-1">
        <span className="font-medium">Agenda</span>
        <select value={status.calendarId} disabled={busy} onChange={(e) => save({ calendarId: e.target.value })}>
          {status.calendars?.map((c) => (
            <option key={c.id} value={c.id}>{c.summary}</option>
          ))}
        </select>
      </label>
      <fieldset className="space-y-2" disabled={busy}>
        <legend className="font-medium">Sentido</legend>
        {DIRECTIONS.map(([value, label, help]) => (
          <label key={value} className={cx("flex cursor-pointer gap-3 rounded-xl border p-3", status.direction === value ? "border-violet-500 bg-violet-500/5" : "border-zinc-200 dark:border-zinc-800")}>
            <input type="radio" name="direction" className="mt-0.5" checked={status.direction === value} onChange={() => save({ direction: value })} />
            <span>
              {label}
              <span className="block text-xs text-zinc-500">{help}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label className="flex items-center gap-2">
        <input type="checkbox" className="!w-auto" disabled={busy} checked={status.birthdays} onChange={(e) => save({ birthdays: e.target.checked })} />
        Colocar os aniversários no Google (vale quando o app envia)
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy || status.direction === "off"} onClick={() => run(() => request("/api/google/sync", "POST"))}>
          <RefreshCw className={cx("size-4", busy && "animate-spin")} aria-hidden />
          {busy ? "Aguarde…" : "Sincronizar agora"}
        </button>
        <a href="/api/google/connect" className="btn">Reconectar</a>
        <button
          className="btn-ghost ml-auto hover:!text-red-600"
          disabled={busy}
          onClick={async () => {
            if (await ask({ title: "Desconectar o Google?", message: "O que já foi sincronizado continua nos dois lados.", confirm: "Desconectar", danger: true })) run(() => request("/api/google", "DELETE"));
          }}
        >
          <Unplug className="size-4" aria-hidden /> Desconectar
        </button>
      </div>
      <p className="text-xs text-zinc-500">
        Com o app no ar, sincroniza sozinho a cada 5 minutos.
        {status.lastSyncAt && ` Última vez: ${new Date(status.lastSyncAt).toLocaleString("pt-BR")}.`}
      </p>
      </div>
      {report && (
        <div className="card space-y-1 p-4">
          <p>Vindos do Google: {report.imported} · Enviados: {report.exported} · Excluídos: {report.removed}</p>
          {report.skipped.map((s) => (
            <p key={s} className="text-amber-600">Ignorado: {s}</p>
          ))}
          {report.errors.map((s) => (
            <p key={s} className="text-red-600">{s}</p>
          ))}
        </div>
      )}
    </div>
  );
}
