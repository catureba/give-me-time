import type { Circle, Membership, Person, Relationship } from "./people";

const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");

/** Digits only, without the Brazilian country code or a trunk zero. */
function phoneDigits(phone: string) {
  const digits = phone.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length >= 12 && digits.startsWith("55") ? digits.slice(2) : digits;
}

/** The same number, with or without the area code. */
function samePhone(a: string, b: string) {
  const [short, long] = [phoneDigits(a), phoneDigits(b)].sort((x, y) => x.length - y.length);
  if (short.length < 8) return false;
  return short === long || (short.length <= 9 && long.length - short.length === 2 && long.endsWith(short));
}

export type Identity = Pick<Person, "name" | "emails" | "phones">;

/** Why two records look like the same person, or null. It is a hint: relatives may share a phone. */
export function duplicateReason(a: Identity, b: Identity): "e-mail" | "telefone" | "nome" | null {
  const emails = new Set(a.emails.map(fold));
  if (b.emails.some((e) => emails.has(fold(e)))) return "e-mail";
  if (a.phones.some((x) => b.phones.some((y) => samePhone(x, y)))) return "telefone";
  return fold(a.name) === fold(b.name) ? "nome" : null;
}

/** Surnames too frequent in Brazil to say anything about kinship. */
const COMMON = new Set(
  "silva santos souza sousa oliveira pereira lima carvalho ferreira rodrigues alves almeida costa gomes martins araujo ribeiro".split(" "),
);
const SUFFIX = new Set(["jr", "jr.", "junior", "filho", "filha", "neto", "neta", "sobrinho"]);

function surname(name: string) {
  const words = fold(name).split(" ").filter((w) => !SUFFIX.has(w));
  const last = words.length > 1 ? words.at(-1)! : "";
  return last.length >= 3 && !COMMON.has(last) ? last : "";
}

/** One key per pair of people, whatever the order. */
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export interface ConnectionSuggestion<P> {
  a: P;
  b: P;
  score: number;
  reasons: string[];
}

/**
 * Pairs that probably know each other and have no relationship yet. Being in the
 * same place is only a hint, so nothing here is stored: the user confirms.
 * A small circle says more than a crowded one.
 */
export function suggestConnections<P extends Pick<Person, "id" | "name" | "city">>(input: {
  people: P[];
  circles: Pick<Circle, "id" | "name">[];
  members: Pick<Membership, "circleId" | "personId">[];
  relationships: Pick<Relationship, "personId" | "relatedId">[];
  /** Pair keys already answered or put off. */
  answered?: Set<string>;
  circleId?: string;
}): ConnectionSuggestion<P>[] {
  const byId = new Map(input.people.map((p) => [p.id, p]));
  const pairs = new Map<string, { a: P; b: P; score: number; reasons: string[] }>();
  const known = new Set(input.relationships.map((r) => pairKey(r.personId, r.relatedId)));

  const add = (first: string, second: string, score: number, reason: string) => {
    const key = pairKey(first, second);
    if (first === second || known.has(key) || input.answered?.has(key)) return;
    let pair = pairs.get(key);
    if (!pair) {
      const [a, b] = [byId.get(first), byId.get(second)];
      if (!a || !b) return;
      const ordered = a.name.localeCompare(b.name, "pt-BR") <= 0 ? { a, b } : { a: b, b: a };
      pairs.set(key, (pair = { ...ordered, score: 0, reasons: [] }));
    }
    pair.score += score;
    pair.reasons.push(reason);
  };
  const eachPair = (ids: string[], visit: (a: string, b: string) => void) =>
    ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => visit(a, b)));

  for (const circle of input.circles) {
    const ids = [...new Set(input.members.filter((m) => m.circleId === circle.id && byId.has(m.personId)).map((m) => m.personId))];
    eachPair(ids, (a, b) => add(a, b, 1 + 9 / (ids.length - 1), `círculo ${circle.name}`));
  }

  const families = new Map<string, string[]>();
  for (const p of input.people) {
    const name = surname(p.name);
    if (name) families.set(name, [...(families.get(name) ?? []), p.id]);
  }
  for (const ids of families.values()) eachPair(ids, (a, b) => add(a, b, 4, "mesmo sobrenome"));

  const links = new Map<string, Set<string>>();
  for (const { personId, relatedId } of input.relationships) {
    links.set(personId, (links.get(personId) ?? new Set()).add(relatedId));
    links.set(relatedId, (links.get(relatedId) ?? new Set()).add(personId));
  }
  for (const [middle, ids] of links) {
    const name = byId.get(middle)?.name;
    if (name) eachPair([...ids], (a, b) => add(a, b, 3, `os dois têm relação com ${name}`));
  }

  // A city alone would pair everyone with everyone: it only reinforces other hints.
  for (const pair of pairs.values()) {
    if (pair.a.city && fold(pair.a.city) === fold(pair.b.city)) {
      pair.score += 0.5;
      pair.reasons.push("mesma cidade");
    }
  }

  const only =
    input.circleId === undefined
      ? null
      : new Set(input.members.filter((m) => m.circleId === input.circleId).map((m) => m.personId));
  return [...pairs.values()]
    .filter((p) => !only || (only.has(p.a.id) && only.has(p.b.id)))
    .sort((x, y) => y.score - x.score || x.a.name.localeCompare(y.a.name, "pt-BR") || x.b.name.localeCompare(y.b.name, "pt-BR"));
}
