"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy as CopyIcon, ExternalLink, TriangleAlert } from "lucide-react";
import { Alert, IconButton, Segmented } from "./ui";

function Copy({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-lg bg-zinc-100 p-2 pl-3 dark:bg-zinc-950">
      <code className="min-w-0 flex-1 text-xs break-all">{text}</code>
      <IconButton
        icon={copied ? Check : CopyIcon}
        label={copied ? "Copiado" : "Copiar"}
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      />
    </div>
  );
}

function Steps({ href, name, children }: { href?: string; name: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      {children}
      {href && (
        <a className="btn-primary" href={href} target="_blank" rel="noreferrer">
          Abrir {name} <ExternalLink className="size-4" aria-hidden />
        </a>
      )}
    </div>
  );
}

const CLIENTS = [
  { value: "claude", label: "Claude" },
  { value: "chatgpt", label: "ChatGPT" },
  { value: "code", label: "Claude Code" },
] as const;

export function ConnectGuide({ url }: { url: string }) {
  const [client, setClient] = useState<(typeof CLIENTS)[number]["value"]>("claude");
  const list = "list-decimal space-y-1.5 pl-5";
  return (
    <div className="card space-y-4 p-5 text-sm">
      <div className="space-y-2">
        <p className="font-medium">Endereço do seu servidor</p>
        <Copy text={url} />
        {!url.startsWith("https://") && (
          <Alert tone="warning" icon={TriangleAlert}>Claude e ChatGPT na web não alcançam este endereço local. Use a versão publicada.</Alert>
        )}
      </div>

      <Segmented label="Qual IA" value={client} options={[...CLIENTS]} onChange={setClient} />

      {client === "claude" ? (
        <Steps name="Claude" href="https://claude.ai/customize/connectors">
          <ol className={list}>
            <li>Abra os conectores pelo botão abaixo.</li>
            <li>Clique em “Add” e depois em “Add custom connector”.</li>
            <li>Dê o nome Give Me Time, cole o endereço e clique em “Continue”.</li>
            <li>Mantenha o login “OAuth” com registro automático (DCR) e clique em “Add”.</li>
            <li>Clique em “Connect” e depois em “Permitir”.</li>
          </ol>
        </Steps>
      ) : client === "chatgpt" ? (
        <Steps name="ChatGPT" href="https://chatgpt.com/plugins">
          <ol className={list}>
            <li>Abra os plugins pelo botão abaixo.</li>
            <li>Clique no “+” e em “Add custom MCP server”.</li>
            <li>Dê o nome Give Me Time e cole o endereço em “Server URL”.</li>
            <li>Em autenticação, escolha “OAuth”, aceite o aviso e clique em “Create as a plugin”.</li>
            <li>Instale o plugin, faça o login e clique em “Permitir”.</li>
          </ol>
        </Steps>
      ) : (
        <Steps name="Claude Code">
          <p>Rode no terminal e, dentro do Claude Code, use /mcp para fazer o login.</p>
          <Copy text={`claude mcp add --transport http give-me-time ${url}`} />
        </Steps>
      )}

      <p className="text-zinc-500">Depois, pergunte na conversa: “O que devo fazer agora?”</p>
    </div>
  );
}
