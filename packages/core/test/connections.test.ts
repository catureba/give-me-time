import { describe, expect, it } from "vitest";
import { duplicateReason, pairKey, suggestConnections } from "../src";

const who = (name: string, phones: string[] = [], emails: string[] = []) => ({ name, phones, emails });

describe("duplicados", () => {
  it("reconhece o mesmo telefone com ou sem país e DDD", () => {
    expect(duplicateReason(who("Ana", ["+55 (11) 98888-7777"]), who("Aninha", ["11 98888 7777"]))).toBe("telefone");
    expect(duplicateReason(who("Ana", ["98888-7777"]), who("Aninha", ["11 98888 7777"]))).toBe("telefone");
    expect(duplicateReason(who("Ana", ["21 98888-7777"]), who("Bia", ["11 98888-7777"]))).toBeNull();
  });
  it("compara e-mail e nome sem caixa nem acento", () => {
    expect(duplicateReason(who("A", [], ["X@y.com"]), who("B", [], ["x@y.com"]))).toBe("e-mail");
    expect(duplicateReason(who("João  Lima"), who("joao lima"))).toBe("nome");
  });
});

describe("sugestões", () => {
  const person = (id: string, name: string, city = "") => ({ id, name, city });
  const people = [person("a", "Ana Prado"), person("b", "Bruno Prado"), person("c", "Carla Silva"), person("d", "Davi Silva")];
  const circles = [
    { id: "g", name: "Academia" },
    { id: "t", name: "Trabalho" },
  ];
  const members = [
    ...["a", "b", "c", "d"].map((personId) => ({ circleId: "g", personId })),
    ...["c", "d"].map((personId) => ({ circleId: "t", personId })),
  ];
  const names = (list: ReturnType<typeof suggestConnections<(typeof people)[number]>>) => list.map((s) => `${s.a.id}${s.b.id}`);
  const base = { people, circles, members, relationships: [] };

  it("põe primeiro quem tem mais em comum", () => {
    const list = suggestConnections(base);
    expect(names(list).slice(0, 2)).toEqual(["cd", "ab"]);
    expect(list[0].reasons).toEqual(["círculo Academia", "círculo Trabalho"]); // Silva is too common to count
    expect(list[1].reasons).toContain("mesmo sobrenome");
    expect(list).toHaveLength(6);
  });
  it("não repete quem já tem relação ou já foi respondido, e filtra por círculo", () => {
    const list = suggestConnections({ ...base, relationships: [{ personId: "b", relatedId: "a" }], answered: new Set([pairKey("d", "c")]) });
    expect(names(list)).not.toContain("ab");
    expect(names(list)).not.toContain("cd");
    expect(names(suggestConnections({ ...base, circleId: "t" }))).toEqual(["cd"]);
  });
  it("não junta gente só por morar na mesma cidade", () => {
    const city = [person("a", "Ana", "Natal"), person("b", "Bia", "Natal")];
    expect(suggestConnections({ ...base, people: city, members: [] })).toEqual([]);
  });
});
