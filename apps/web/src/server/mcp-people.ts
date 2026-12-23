import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { COLORS, MAX_PHOTOS, dateSchema, zonedNow, type BirthdayOn, type Person } from "@gmt/core";
import { TIME_ZONE } from "./config";
import * as service from "./people";
import { UserError } from "./errors";
import { loadImage, savePhoto } from "./uploads";

type Reply = (work: () => Promise<unknown>) => Promise<{
  isError?: boolean;
  content: { type: "text"; text: string }[];
}>;

const MAX_BASE64 = Math.ceil((5 * 1024 * 1024) / 3) * 4;
const COLOR_PT = ["vermelho", "laranja", "amarelo", "verde", "turquesa", "azul", "roxo", "rosa", "cinza"] as const;
const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const birthdayText = (b: Person["birthday"]) =>
  b ? `${String(b.day).padStart(2, "0")}/${String(b.month).padStart(2, "0")}${b.year ? `/${b.year}` : ""}` : undefined;

export const birthdayView = ({ date, age, person }: BirthdayOn<Person>) => ({
  id: person.id,
  nome: person.name,
  data: date,
  faz_anos: age ?? undefined,
});

const birthdayInput = z
  .string()
  .regex(/^\d{2}\/\d{2}(\/\d{4})?$/, "Use DD/MM ou DD/MM/AAAA")
  .describe("DD/MM ou DD/MM/AAAA");

const personInput = {
  nome: z.string().max(200),
  apelido: z.string().max(200),
  emails: z.array(z.string()).describe("Lista completa"),
  telefones: z.array(z.string()).describe("Lista completa"),
  aniversario: birthdayInput.nullable(),
  cidade: z.string().max(200).describe("Cidade ou bairro"),
  anotacoes: z.string().describe("Tudo o que vale lembrar. Substitui o texto atual"),
  circulos: z
    .array(z.object({ nome: z.string().max(60), papel: z.string().max(60).optional() }))
    .describe("Lista completa dos círculos da pessoa; os que não existem são criados"),
};

/** The directory with names resolved, ready for the AI to read. */
async function reader() {
  const d = await service.getDirectory();
  const person = new Map(d.people.map((p) => [p.id, p]));
  const circle = new Map(d.circles.map((c) => [c.id, c]));
  const some = <T>(list: T[]) => (list.length ? list : undefined);
  const circlesOf = (id: string) =>
    d.members.filter((m) => m.personId === id && circle.has(m.circleId)).map((m) => ({ ...circle.get(m.circleId)!, role: m.role }));
  const relationsOf = (id: string) =>
    d.relationships.flatMap((r) => {
      const a = person.get(r.personId);
      const b = person.get(r.relatedId);
      // Read as "<quem> é <relacao> de <de_quem>".
      return a && b && (r.personId === id || r.relatedId === id)
        ? [{ id: r.id, quem: a.name, relacao: r.type, de_quem: b.name }]
        : [];
    });
  const show = (p: Person) => ({
    id: p.id,
    nome: p.name,
    apelido: p.nickname || undefined,
    tem_foto: p.photo ? true : undefined,
    emails: some(p.emails),
    telefones: some(p.phones),
    aniversario: birthdayText(p.birthday),
    cidade: p.city || undefined,
    anotacoes: p.notes || undefined,
    circulos: some(circlesOf(p.id).map((c) => ({ nome: c.name, papel: c.role || undefined }))),
    relacoes: some(relationsOf(p.id)),
  });
  return { ...d, show, circlesOf };
}

export function registerPeopleTools(server: McpServer, reply: Reply) {
  const readOnly = { readOnlyHint: true };
  const destructive = { destructiveHint: true };
  const id = z.string().describe("id da pessoa");

  /** Ids of the named circles, creating the ones that do not exist. */
  const toCircles = async (list: { nome: string; papel?: string }[]) => {
    const { circles } = await service.getDirectory();
    const out = [];
    for (const item of list) {
      let found = circles.find((c) => fold(c.name) === fold(item.nome));
      if (!found) circles.push((found = await service.createCircle({ name: item.nome })));
      out.push({ circleId: found.id, role: item.papel ?? "" });
    }
    return out;
  };

  const toPerson = async (input: Partial<z.infer<z.ZodObject<typeof personInput>>>) => {
    const b = input.aniversario;
    const [day, month, year] = b?.split("/").map(Number) ?? [];
    const out = {
      name: input.nome,
      nickname: input.apelido,
      emails: input.emails,
      phones: input.telefones,
      birthday: b === undefined ? undefined : b && { day, month, year: year ?? null },
      city: input.cidade,
      notes: input.anotacoes,
      circles: input.circulos && (await toCircles(input.circulos)),
    };
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
  };

  const shown = async (personId: string) => (await reader()).show(await service.getPerson(personId));

  server.registerTool(
    "listar_pessoas",
    {
      description:
        "Busca pessoas. lugar traz quem mora lá ou pertence a um círculo que se encontra lá (ou tem esse nome). Sem filtros, traz todas.",
      inputSchema: z.object({
        busca: z.string().max(200).optional().describe("Procura em nome, apelido, e-mail, telefone e anotações"),
        circulo: z.string().optional().describe("Nome do círculo"),
        lugar: z.string().min(2).max(200).optional(),
      }),
      annotations: readOnly,
    },
    ({ busca, circulo, lugar }) =>
      reply(async () => {
        const d = await reader();
        const term = busca && fold(busca);
        const place = lugar && fold(lugar);
        return d.people
          .filter((p) => !term || fold([p.name, p.nickname, ...p.emails, ...p.phones, p.notes].join("\n")).includes(term))
          .filter((p) => !circulo || d.circlesOf(p.id).some((c) => fold(c.name) === fold(circulo)))
          .filter(
            (p) =>
              !place ||
              fold(p.city).includes(place) ||
              d.circlesOf(p.id).some((c) => fold([c.name, ...c.places].join("\n")).includes(place)),
          )
          .map(d.show);
      }),
  );

  server.registerTool(
    "detalhar_pessoa",
    { description: "Todos os dados, círculos e relações de uma pessoa", inputSchema: z.object({ id }), annotations: readOnly },
    ({ id }) => reply(() => shown(id)),
  );

  server.registerTool(
    "salvar_pessoa",
    {
      description: "Cadastra uma pessoa (sem id) ou altera só os campos enviados (com id)",
      inputSchema: z.object({ id: z.string().optional(), ...z.object(personInput).partial().shape }),
    },
    ({ id, ...input }) =>
      reply(async () => {
        const data = await toPerson(input);
        const person = id ? await service.updatePerson(id, data) : await service.createPerson(data);
        return shown(person.id);
      }),
  );

  server.registerTool(
    "excluir_pessoa",
    {
      description: "Apaga uma pessoa de vez. Confirme com o usuário antes.",
      inputSchema: z.object({ id, confirmar: z.literal(true) }),
      annotations: destructive,
    },
    ({ id }) => reply(async () => (await service.deletePerson(id), { excluida: id })),
  );

  server.registerTool(
    "definir_foto",
    {
      description: "Define a foto de perfil (recortada em 1000x1000) e a guarda nas fotos da pessoa. PNG, JPG, GIF ou WebP até 5 MB",
      inputSchema: z.object({ id, conteudo_base64: z.base64().max(MAX_BASE64, "Imagem maior que 5 MB") }),
    },
    ({ id, conteudo_base64 }) =>
      reply(async () => {
        // Check first, so a bad id or a full gallery leaves no orphan file.
        const { photos } = await service.getPerson(id);
        if (photos.length >= MAX_PHOTOS) throw new UserError(`Limite de ${MAX_PHOTOS} fotos por pessoa`);
        const file = new File([Buffer.from(conteudo_base64, "base64")], "foto");
        const full = await savePhoto(file, "photo");
        const photo = await savePhoto(file, "profile");
        await service.updatePerson(id, { photo, photos: [...photos, full] });
        return shown(id);
      }),
  );

  server.registerTool(
    "ver_foto",
    { description: "Mostra a foto de uma pessoa", inputSchema: z.object({ id }), annotations: readOnly },
    async ({ id }) => {
      try {
        const { photo } = await service.getPerson(id);
        if (!photo) throw new UserError("Essa pessoa não tem foto");
        const { bytes, mimeType } = await loadImage(photo);
        return { content: [{ type: "image" as const, data: bytes.toString("base64"), mimeType }] };
      } catch (error) {
        return reply(() => Promise.reject(error));
      }
    },
  );

  server.registerTool(
    "listar_circulos",
    { description: "Círculos sociais, lugares e quantas pessoas cada um tem", inputSchema: z.object({}), annotations: readOnly },
    () =>
      reply(async () => {
        const d = await service.getDirectory();
        return d.circles.map((c) => ({
          id: c.id,
          nome: c.name,
          descricao: c.description || undefined,
          lugares: c.places,
          cor: c.color ? COLOR_PT[COLORS.indexOf(c.color)] : undefined,
          pessoas: d.members.filter((m) => m.circleId === c.id).length,
        }));
      }),
  );

  server.registerTool(
    "salvar_circulo",
    {
      description: "Cria um círculo, ou altera os campos enviados quando vem o id",
      inputSchema: z.object({
        id: z.string().optional(),
        nome: z.string().max(60).optional(),
        descricao: z.string().optional(),
        lugares: z.array(z.string()).optional().describe("Onde o círculo se encontra. Lista completa"),
        cor: z.enum(COLOR_PT).nullable().optional(),
      }),
    },
    ({ id, nome, descricao, lugares, cor }) =>
      reply(async () => {
        const out = {
          name: nome,
          description: descricao,
          places: lugares,
          color: cor === undefined ? undefined : cor && COLORS[COLOR_PT.indexOf(cor)],
        };
        const data = Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
        const c = id ? await service.updateCircle(id, data) : await service.createCircle(data);
        return { id: c.id, nome: c.name, lugares: c.places };
      }),
  );

  server.registerTool(
    "excluir_circulo",
    {
      description: "Exclui um círculo; as pessoas continuam. Confirme com o usuário antes.",
      inputSchema: z.object({ id: z.string(), confirmar: z.literal(true) }),
      annotations: destructive,
    },
    ({ id }) => reply(async () => (await service.deleteCircle(id), { excluido: id })),
  );

  server.registerTool(
    "relacionar_pessoas",
    {
      description: 'Registra que a pessoa A é <relacao> da pessoa B, ex.: "mãe", "amigo", "chefe", "apresentou"',
      inputSchema: z.object({ pessoa_a_id: z.string(), relacao: z.string().max(60), pessoa_b_id: z.string() }),
    },
    ({ pessoa_a_id, relacao, pessoa_b_id }) =>
      reply(async () => {
        await service.relate({ personId: pessoa_a_id, type: relacao, relatedId: pessoa_b_id });
        return shown(pessoa_a_id);
      }),
  );

  server.registerTool(
    "desfazer_relacao",
    {
      description: "Apaga uma relação entre pessoas. Confirme com o usuário antes.",
      inputSchema: z.object({ relacao_id: z.string(), confirmar: z.literal(true) }),
      annotations: destructive,
    },
    ({ relacao_id }) => reply(async () => (await service.unrelate(relacao_id), { excluida: relacao_id })),
  );

  server.registerTool(
    "aniversariantes",
    {
      description: "Quem faz aniversário a partir de um dia (padrão: hoje)",
      inputSchema: z.object({
        de: dateSchema.optional(),
        dias: z.number().int().min(1).max(366).optional().describe("Quantos dias olhar. Padrão: 1"),
      }),
      annotations: readOnly,
    },
    ({ de, dias }) =>
      reply(async () => (await service.birthdays(de ?? zonedNow(TIME_ZONE).date, dias ?? 1)).map(birthdayView)),
  );
}
