"use client";

import { useState, type ReactNode } from "react";

function Copy({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-lg bg-zinc-200 p-2 dark:bg-zinc-800">
      <code className="min-w-0 flex-1 text-xs break-all">{text}</code>
      <button
        type="button"
        className="btn shrink-0"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}

function Client({ name, href, children }: { name: string; href?: string; children: ReactNode }) {
  return (
    <section className="space-y-2 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{name}</h2>
        {href && (
          <a className="btn-primary" href={href} target="_blank" rel="noreferrer">
            Abrir {name}
          </a>
        )}
      </div>
      {children}
    </section>
  );
}

export function ConnectGuide({ url }: { url: string }) {
  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-2">
        <p>
          <strong>Endereço do seu servidor.</strong> Copie e cole na IA. Ela abrirá uma página deste app para você
          autorizar.
        </p>
        <Copy text={url} />
        {!url.startsWith("https://") && (
          <p className="text-amber-700 dark:text-amber-400">
            Claude e ChatGPT na web não alcançam este endereço local. Use a versão publicada.
          </p>
        )}
      </div>

      <Client name="Claude" href="https://claude.ai/customize/connectors">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Abra os conectores pelo botão acima.</li>
          <li>Clique em “Add” e depois em “Add custom connector”.</li>
          <li>Dê o nome Give Me Time, cole o endereço e clique em “Continue”.</li>
          <li>Mantenha o login “OAuth” com registro automático (DCR) e clique em “Add”.</li>
          <li>Clique em “Connect” e depois em “Permitir”.</li>
        </ol>
      </Client>

      <Client name="ChatGPT" href="https://chatgpt.com/plugins">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Abra os plugins pelo botão acima.</li>
          <li>Clique no “+” e em “Add custom MCP server”.</li>
          <li>Dê o nome Give Me Time e cole o endereço em “Server URL”.</li>
          <li>Em autenticação, escolha “OAuth”, aceite o aviso e clique em “Create as a plugin”.</li>
          <li>Instale o plugin, faça o login e clique em “Permitir”.</li>
        </ol>
      </Client>

      <Client name="Claude Code">
        <p>Rode no terminal e, dentro do Claude Code, use /mcp para fazer o login.</p>
        <Copy text={`claude mcp add --transport http give-me-time ${url}`} />
      </Client>

      <p className="text-zinc-500">Depois, pergunte na conversa: “O que devo fazer agora?”</p>
    </div>
  );
}
