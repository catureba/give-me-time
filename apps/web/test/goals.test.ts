import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { afterAll, expect, it, vi } from "vitest";

const dir = mkdtempSync(path.join(os.tmpdir(), "gmt-goals-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;

const { buildServer } = await import("../src/server/mcp");
const { addEntries, getGoals, getHistory } = await import("../src/server/diet");

const handler = createMcpHandler(() => buildServer({ people: false }));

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
  const out = message.result.content[0].text;
  if (message.result.isError) throw new Error(out);
  return JSON.parse(out);
}

afterAll(() => {
  vi.useRealTimers();
  rmSync(dir, { recursive: true, force: true });
});

it("suggests from the profile without applying, and keeps past goals when they change", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T15:00:00Z"));
  await expect(call("calcular_metas")).rejects.toThrow(/Para calcular/);

  const r = await call("calcular_metas", { sexo: "masculino", ano_nascimento: 1996, altura_cm: 180, atividade: "moderado", objetivo: "manter", peso_kg: 80 });
  expect(r.metabolismo_basal).toBe(1780);
  expect(r.sugestao).toEqual({ calorias: 2760, proteina_g: 128, carboidrato_g: 389, gordura_g: 77, fibra_g: 39 });
  expect((await getGoals()).kcal).toBeNull();

  await call("definir_metas", { calorias: 2000, proteina_g: 100 });
  vi.setSystemTime(new Date("2026-12-20T15:00:00Z"));
  await call("definir_metas", { calorias: 1500 });
  expect(await getGoals("2026-12-15")).toMatchObject({ kcal: 2000, protein: 100 });
  expect(await getGoals("2026-12-20")).toMatchObject({ kcal: 1500, protein: 100 });

  const food = { name: "Prato", unit: "g", kcal: 500, protein: 25, carbs: 0, fat: 0 };
  await addEntries([
    { date: "2026-12-15", meal: "lunch", food, quantity: 400 },
    { date: "2026-12-20", meal: "lunch", food, quantity: 300 },
  ]);
  const history = await getHistory("2026-12-14", "2026-12-20");
  expect(history.adherence).toEqual([
    { key: "kcal", met: 2, days: 2 },
    { key: "protein", met: 1, days: 2 },
  ]);

  const screen = await call("ver_metas");
  expect(screen.historico).toHaveLength(2);
  expect(screen.perfil.objetivo).toBe("manter");
  await call("excluir_mudanca_de_meta", { desde: "2026-12-20", confirmar: true });
  expect((await getGoals()).kcal).toBe(2000);
});
