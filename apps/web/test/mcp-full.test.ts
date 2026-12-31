import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(path.join(os.tmpdir(), "gmt-full-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;

const { buildServer } = await import("../src/server/mcp");
const { createToken, verifyToken } = await import("../src/server/tokens");

const handler = createMcpHandler(() => buildServer({ people: true }));

async function call(name: string, args: object = {}) {
  const response = await handler.fetch(
    new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    }),
  );
  const text = await response.text();
  const message = JSON.parse(text.startsWith("{") ? text : text.split("data: ")[1]);
  if (!message.result) throw new Error(text);
  const out = message.result.content[0].text;
  if (message.result.isError) throw new Error(out);
  return JSON.parse(out);
}

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("MCP completo", () => {
  it("uma conexão nova já tem acesso a pessoas", async () => {
    expect(await verifyToken(await createToken("teste"))).toEqual({ people: true });
  });

  it("copia uma refeição e apaga uma pesagem", async () => {
    await call("registrar_consumo", {
      data: "2026-01-01",
      refeicao: "cafe",
      itens: [{ quantidade: 100, novo_alimento: { nome: "Pão", calorias: 250, proteina_g: 8, carboidrato_g: 50, gordura_g: 3 } }],
    });
    const out = await call("copiar_refeicao", { de: "2026-01-01", para: "2026-01-02", refeicao: "cafe" });
    expect(out.registrados).toMatchObject([{ data: "2026-01-02", refeicao: "cafe", alimento: "Pão" }]);
    await call("registrar_peso", { kg: 80, data: "2026-01-01" });
    await call("excluir_peso", { data: "2026-01-01", confirmar: true });
    expect((await call("historico_peso", { de: "2026-01-01", ate: "2026-01-02" })).pesagens).toEqual([]);
  });

  it("desfaz uma resposta sobre um par", async () => {
    const a = await call("salvar_pessoa", { nome: "Ana" });
    const b = await call("salvar_pessoa", { nome: "Bia" });
    const pair = { pessoa_a_id: a.id, pessoa_b_id: b.id };
    await call("responder_conexoes", { respostas: [{ ...pair, resposta: "relacionados", relacao: "amiga" }] });
    await call("desfazer_resposta_conexao", { ...pair, confirmar: true });
    expect((await call("detalhar_pessoa", { id: a.id })).relacoes).toBeUndefined();
  });

  it("recusa foto que não é da pessoa e Google sem conexão", async () => {
    const a = await call("salvar_pessoa", { nome: "Caio" });
    await expect(call("remover_foto", { id: a.id, foto: "x.webp", confirmar: true })).rejects.toThrow("não é desta pessoa");
    expect(await call("ver_google_agenda")).toMatchObject({ conectado: false });
    expect(await call("sincronizar_google_agenda")).toHaveProperty("aviso");
    await expect(call("configurar_google_agenda", { sentido: "ambos", confirmar: true })).rejects.toThrow("Conecte o Google");
  });
});
