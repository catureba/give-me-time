import { z } from "zod";
import { COLORS } from "./task";

const short = z.string().trim().max(200);
const imageName = z.string().regex(/^[a-f0-9-]{36}\.(png|jpg|gif|webp)$/);

export const birthdaySchema = z
  .object({
    day: z.number().int().min(1).max(31),
    month: z.number().int().min(1).max(12),
    year: z.number().int().min(1900).max(2100).nullable().default(null),
  })
  // Without a year, 29/02 is valid: 2000 is a leap year.
  .refine((b) => new Date(Date.UTC(b.year ?? 2000, b.month - 1, b.day)).getUTCDate() === b.day, "Aniversário inexistente");

export type Birthday = z.infer<typeof birthdaySchema>;

/** Gallery size. The profile picture is a square copy kept apart, in `photo`. */
export const MAX_PHOTOS = 20;

const personFields = {
  name: z.string().trim().min(1, "Nome obrigatório").max(200),
  nickname: short,
  photo: imageName.nullable(),
  photos: z.array(imageName).max(MAX_PHOTOS, `Limite de ${MAX_PHOTOS} fotos por pessoa`),
  emails: z.array(z.email("E-mail inválido")).max(10),
  phones: z.array(z.string().trim().min(3).max(40)).max(10),
  birthday: birthdaySchema.nullable(),
  city: short,
  notes: z.string().max(20_000),
};

export const createPersonSchema = z.object({
  name: personFields.name,
  nickname: personFields.nickname.default(""),
  photo: personFields.photo.default(null),
  photos: personFields.photos.default([]),
  emails: personFields.emails.default([]),
  phones: personFields.phones.default([]),
  birthday: personFields.birthday.default(null),
  city: personFields.city.default(""),
  notes: personFields.notes.default(""),
});

export const updatePersonSchema = z.object(personFields).partial();

const circleFields = {
  name: z.string().trim().min(1, "Nome obrigatório").max(60),
  color: z.enum(COLORS).nullable(),
  description: z.string().max(2000),
  /** Where this circle meets, such as "Academia do centro". */
  places: z.array(z.string().trim().min(1).max(200)).max(20),
};

export const createCircleSchema = z.object({
  name: circleFields.name,
  color: circleFields.color.default(null),
  description: circleFields.description.default(""),
  places: circleFields.places.default([]),
});
export const updateCircleSchema = z.object(circleFields).partial();

export type CreatePersonInput = z.input<typeof createPersonSchema>;

export interface Person {
  id: string;
  name: string;
  nickname: string;
  photo: string | null;
  photos: string[];
  emails: string[];
  phones: string[];
  birthday: Birthday | null;
  city: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Circle {
  id: string;
  name: string;
  color: (typeof COLORS)[number] | null;
  description: string;
  places: string[];
}

export interface Membership {
  circleId: string;
  personId: string;
  role: string;
}

/** `personId` is <type> of `relatedId`: "Ana é mãe de João". */
export interface Relationship {
  id: string;
  personId: string;
  relatedId: string;
  type: string;
}

const isLeap = (year: number) => new Date(Date.UTC(year, 1, 29)).getUTCDate() === 29;

/** The day a birthday is celebrated in a year: 29/02 falls on 28/02 outside leap years. */
export function birthdayIn({ month, day }: Birthday, year: number) {
  const d = month === 2 && day === 29 && !isLeap(year) ? 28 : day;
  return `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export interface BirthdayOn<P> {
  date: string;
  /** Age turned on that day, when the birth year is known. */
  age: number | null;
  person: P;
}

/** Birthdays between two days, both included, in date order. */
export function birthdaysBetween<P extends Pick<Person, "name" | "birthday">>(people: P[], from: string, to: string) {
  const out: BirthdayOn<P>[] = [];
  for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) {
    for (const person of people) {
      const b = person.birthday;
      if (!b || (b.year && year < b.year)) continue;
      const date = birthdayIn(b, year);
      if (date >= from && date <= to) out.push({ date, age: b.year ? year - b.year : null, person });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.person.name.localeCompare(b.person.name));
}
