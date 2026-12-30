import { z } from "zod";
import { dateSchema } from "./date";

/** The app does not know nutrition: it stores what it is told and does the arithmetic. */
export const NUTRIENTS = ["kcal", "protein", "carbs", "fat", "fiber", "sugar", "satFat", "sodium"] as const;
export type Nutrient = (typeof NUTRIENTS)[number];
/** null means unknown, which is different from zero. */
export type Nutrition = Record<Nutrient, number | null>;

export const MEALS = ["breakfast", "morning_snack", "lunch", "afternoon_snack", "dinner", "supper"] as const;
export type Meal = (typeof MEALS)[number];
export const MEAL_LABEL: Record<Meal, string> = {
  breakfast: "Café da manhã",
  morning_snack: "Lanche da manhã",
  lunch: "Almoço",
  afternoon_snack: "Lanche da tarde",
  dinner: "Jantar",
  supper: "Ceia",
};

export const mealAt = (minute: number): Meal =>
  MEALS[[10 * 60, 11 * 60 + 30, 15 * 60, 18 * 60, 22 * 60].filter((start) => minute >= start).length];

export interface Serving {
  /** "unidade", "colher de sopa", "fatia"... */
  name: string;
  /** How many g or ml one of it has. */
  amount: number;
}

export interface Ingredient {
  foodId: string;
  /** In the ingredient's base unit. */
  amount: number;
}

export interface Recipe {
  ingredients: Ingredient[];
  portions: number;
  /** Weight after cooking, when it differs from the sum of the ingredients. */
  cookedWeight: number | null;
  instructions: string;
}

export interface Food extends Nutrition {
  id: string;
  name: string;
  brand: string;
  unit: "g" | "ml";
  servings: Serving[];
  aliases: string[];
  /** Where the numbers came from: label, TACO, estimate... */
  source: string;
  recipe: Recipe | null;
  createdAt: string;
  updatedAt: string;
}

export interface Entry extends Nutrition {
  id: string;
  date: string;
  meal: Meal;
  foodId: string;
  /** Kept with the entry, so the diary survives changes to the food. */
  name: string;
  unit: "g" | "ml";
  amount: number;
  /** "2 unidades", as it was informed. */
  measure: string;
  note: string;
  createdAt: string;
}

export interface Goals {
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
}

const value = z.number().min(0).max(100_000);
const optional = value.nullable().default(null);

/** Values are always per 100 g or 100 ml. */
export const nutritionSchema = z.object({
  kcal: value.max(900, "Calorias por 100 g/ml não passam de 900"),
  protein: value.max(100),
  carbs: value.max(100),
  fat: value.max(100),
  fiber: optional,
  sugar: optional,
  satFat: optional,
  sodium: optional,
});

const servingSchema = z.object({
  name: z.string().trim().min(1).max(40),
  amount: z.number().positive().max(10_000),
});

export const foodSchema = nutritionSchema.extend({
  name: z.string().trim().min(1, "Nome obrigatório").max(120),
  brand: z.string().trim().max(60).default(""),
  unit: z.enum(["g", "ml"]).default("g"),
  servings: z.array(servingSchema).max(12).default([]),
  aliases: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
  source: z.string().trim().max(200).default(""),
});
export type FoodInput = z.input<typeof foodSchema>;

/** A quantity in g/ml, or a number of one of the food's servings. */
export const quantitySchema = z.object({
  quantity: z.number().positive("Informe a quantidade").max(10_000),
  serving: z.string().trim().max(40).optional(),
});
export type Quantity = z.infer<typeof quantitySchema>;

export const recipeSchema = z.object({
  name: foodSchema.shape.name,
  aliases: foodSchema.shape.aliases,
  ingredients: z.array(quantitySchema.extend({ foodId: z.string() })).min(1, "Adicione um ingrediente").max(60),
  portions: z.number().positive().max(500).default(1),
  cookedWeight: z.number().positive().max(100_000).nullable().default(null),
  instructions: z.string().max(10_000).default(""),
});
export type RecipeInput = z.input<typeof recipeSchema>;

const goal = z.number().positive().max(20_000).nullable().optional();
export const goalsSchema = z.object({ kcal: goal, protein: goal, carbs: goal, fat: goal, fiber: goal });

export const weightSchema = z.object({
  date: dateSchema,
  kg: z.number().min(20, "Peso entre 20 e 400 kg").max(400, "Peso entre 20 e 400 kg"),
});
export type Weight = z.infer<typeof weightSchema>;

export const entrySchema = quantitySchema.extend({
  date: dateSchema,
  meal: z.enum(MEALS),
  foodId: z.string(),
  note: z.string().max(300).default(""),
});

const round = (n: number) => Math.round(n * 10) / 10;
export const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Turns "2, unidade" into grams or ml. Throws when the food has no such serving. */
export function resolveQuantity(food: Pick<Food, "unit" | "servings">, { quantity, serving }: Quantity) {
  const wanted = serving && fold(serving);
  if (!wanted || wanted === food.unit) return { amount: quantity, measure: `${quantity} ${food.unit}` };
  const found = food.servings.find((s) => fold(s.name) === wanted);
  if (!found) {
    const names = [food.unit, ...food.servings.map((s) => s.name)].join(", ");
    throw new RangeError(`Medida "${serving}" não cadastrada. Disponíveis: ${names}`);
  }
  return { amount: round(quantity * found.amount), measure: `${quantity} × ${found.name}` };
}

/** What `amount` g/ml of a food has. */
export function nutritionFor(per100: Nutrition, amount: number): Nutrition {
  return Object.fromEntries(
    NUTRIENTS.map((n) => [n, per100[n] === null ? null : round((per100[n] * amount) / 100)]),
  ) as Nutrition;
}

/** Unknown values count as zero in totals. */
export function totals(list: Nutrition[]): Record<Nutrient, number> {
  return Object.fromEntries(NUTRIENTS.map((n) => [n, round(list.reduce((sum, x) => sum + (x[n] ?? 0), 0))])) as Record<
    Nutrient,
    number
  >;
}

/**
 * Per-100 values of a recipe. A nutrient unknown in any ingredient stays unknown.
 * ml counts as g in the total weight.
 */
export function recipeNutrition(parts: { food: Nutrition; amount: number }[], cookedWeight: number | null) {
  const raw = parts.reduce((sum, p) => sum + p.amount, 0);
  const weight = cookedWeight ?? raw;
  const per100 = Object.fromEntries(
    NUTRIENTS.map((n) => [
      n,
      parts.some((p) => p.food[n] === null)
        ? null
        : round((parts.reduce((sum, p) => sum + (p.food[n]! * p.amount) / 100, 0) * 100) / weight),
    ]),
  ) as Nutrition;
  return { per100, weight: round(weight) };
}

/** Every word of the search must appear in the name, brand or aliases. Closer names come first. */
export function searchFoods<T extends Pick<Food, "name" | "brand" | "aliases">>(foods: T[], search: string): T[] {
  const term = fold(search);
  const words = term.split(/\s+/).filter(Boolean);
  const rank = (f: T) => {
    const names = [f.name, ...f.aliases].map(fold);
    return names.includes(term) ? 0 : names.some((n) => n.startsWith(term)) ? 1 : 2;
  };
  return foods
    .filter((f) => {
      const text = fold([f.name, f.brand, ...f.aliases].join(" "));
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "pt-BR"));
}
