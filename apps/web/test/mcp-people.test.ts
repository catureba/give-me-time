import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const dir = mkdtempSync(path.join(os.tmpdir(), "gmt-mcp-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;

const { getDb } = await import("../src/server/db");
const schema = await import("../src/server/schema");
const { buildServer } = await import("../src/server/mcp");
const { getPerson, updatePerson, getGame, answerConnections, undoAnswer } = await import("../src/server/people");
const { getStats } = await import("../src/server/tasks");

const handler = createMcpHandler(() => buildServer({ people: true }));

/** Calls a tool the way a connected AI does, through the protocol. */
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

beforeEach(async () => {
  const db = await getDb();
  for (const table of [schema.people, schema.circles, schema.circleMembers, schema.relationships, schema.connectionAnswers]) {
    await db.delete(table);
  }
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const add = async (pessoas: object[], circulo?: string) =>
  (await call("importar_pessoas", { pessoas, circulo, simular: false })).cadastradas as { id: string; nome: string }[];

describe("organizar pessoas pelo MCP", () => {
  it("mostra a prévia sem gravar e deixa duplicados de fora", async () => {
    const pessoas = [{ nome: "Ana Prado", telefones: ["11 98888-7777"] }, { nome: "Aninha", telefones: ["+55 11 988887777"] }];
    const preview = await call("importar_pessoas", { pessoas, circulo: "Academia" });
    expect(preview).toMatchObject({ gravado: false, circulos_novos: ["Academia"], duplicadas: [{ linha: 2 }] });
    expect(await call("listar_pessoas")).toEqual([]);
    expect(await add(pessoas, "Academia")).toHaveLength(1);
    expect((await call("importar_pessoas", { pessoas, simular: false })).duplicadas).toHaveLength(2);
    expect((await call("importar_pessoas", { pessoas, simular: false, criar_mesmo_assim: [2] })).cadastradas).toHaveLength(1);
  });

  it("não grava nada se uma linha estiver errada", async () => {
    const out = await call("importar_pessoas", { pessoas: [{ nome: "Ana" }, { nome: "Bia", emails: ["x"] }], simular: false });
    expect(out).toMatchObject({ gravado: false, erros: [{ linha: 2 }] });
    expect(await call("listar_pessoas")).toEqual([]);
  });

  it("aceita uma lista grande", async () => {
    const pessoas = Array.from({ length: 500 }, (_, i) => ({ nome: `Pessoa ${i}` }));
    expect(await add(pessoas, "Festa")).toHaveLength(500);
  });

  it("coloca no círculo sem tirar dos outros", async () => {
    const [ana, bia] = await add([{ nome: "Ana" }, { nome: "Bia" }]);
    expect((await call("pessoas_sem_lugar")).total).toBe(2);
    await call("colocar_no_circulo", { circulo: "Trabalho", pessoas_ids: [ana.id], papel: "chefe" });
    const out = await call("colocar_no_circulo", { circulo: "academia", pessoas_ids: [ana.id, bia.id] });
    expect(out).toMatchObject({ adicionadas: 2 });
    await call("colocar_no_circulo", { circulo: "Trabalho", pessoas_ids: [ana.id] });
    const saved = await call("detalhar_pessoa", { id: ana.id });
    expect(saved.circulos).toHaveLength(2);
    expect(saved.circulos).toContainEqual({ nome: "Trabalho", papel: "chefe" });
    expect((await call("pessoas_sem_lugar")).total).toBe(0);
  });

  it("sugere pares e não repete o que já foi respondido", async () => {
    const [a, b, c] = await add([{ nome: "Ana" }, { nome: "Bia" }, { nome: "Caio" }], "Academia");
    expect((await call("sugerir_conexoes")).total).toBe(3);
    await call("responder_conexoes", {
      respostas: [
        { pessoa_a_id: a.id, pessoa_b_id: b.id, resposta: "relacionados", relacao: "amiga" },
        { pessoa_a_id: c.id, pessoa_b_id: a.id, resposta: "nao_se_conhecem" },
        { pessoa_a_id: b.id, pessoa_b_id: c.id, resposta: "pular" },
      ],
    });
    expect((await call("sugerir_conexoes", { circulo: "Academia" })).total).toBe(0);
    expect((await call("detalhar_pessoa", { id: a.id })).relacoes).toMatchObject([{ quem: "Ana", relacao: "amiga", de_quem: "Bia" }]);
  });

  it("conta o jogo no XP e desfaz uma resposta", async () => {
    const [a, b] = await add([{ nome: "Ana" }, { nome: "Bia" }], "Academia");
    const before = (await getStats()).xp;
    await answerConnections([{ personId: a.id, relatedId: b.id, answer: "related", type: "colega" }]);
    expect(await getGame()).toMatchObject({ today: 1, total: 0 });
    expect((await getStats()).xp).toBe(before + 2);
    await undoAnswer({ personId: b.id, relatedId: a.id });
    expect(await getGame()).toMatchObject({ today: 0, total: 1 });
    expect((await call("detalhar_pessoa", { id: a.id })).relacoes).toBeUndefined();
  });

  it("leva as fotos do cadastro apagado", async () => {
    const [ana, dup] = await add([{ nome: "Ana" }, { nome: "Ana Maria" }]);
    const photo = "00000000-0000-0000-0000-000000000000.webp";
    await updatePerson(dup.id, { photo, photos: [photo] });
    await call("mesclar_pessoas", { manter_id: ana.id, remover_id: dup.id, simular: false });
    expect(await getPerson(ana.id)).toMatchObject({ photo, photos: [photo] });
  });

  it("junta dois cadastros sem perder contatos, círculos e relações", async () => {
    const [ana, dup, bia] = await add([
      { nome: "Ana Prado", cidade: "Natal", emails: ["ana@x.com"] },
      { nome: "Aninha", cidade: "Recife", telefones: ["11 98888-7777"], anotacoes: "gosta de café", circulos: [{ nome: "Yoga" }] },
      { nome: "Bia" },
    ]);
    await call("responder_conexoes", {
      respostas: [{ pessoa_a_id: bia.id, pessoa_b_id: dup.id, resposta: "relacionados", relacao: "irmã" }],
    });
    const preview = await call("mesclar_pessoas", { manter_id: ana.id, remover_id: dup.id });
    expect(preview).toMatchObject({ gravado: false, descartado: { nome: "Aninha", cidade: "Recife" } });
    expect(await call("listar_pessoas")).toHaveLength(3);
    await call("mesclar_pessoas", { manter_id: ana.id, remover_id: dup.id, simular: false });
    expect(await call("listar_pessoas")).toHaveLength(2);
    expect(await call("detalhar_pessoa", { id: ana.id })).toMatchObject({
      cidade: "Natal",
      emails: ["ana@x.com"],
      telefones: ["11 98888-7777"],
      anotacoes: "gosta de café",
      circulos: [{ nome: "Yoga" }],
      relacoes: [{ quem: "Bia", relacao: "irmã", de_quem: "Ana Prado" }],
    });
  });
});
