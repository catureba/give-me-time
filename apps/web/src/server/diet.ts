import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, between, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  MEALS,
  TRACKED,
  onTarget,
  addDays,
  dateSchema,
  entrySchema,
  fold,
  foodSchema,
  goalsSchema,
  profileSchema,
  suggestGoals,
  zonedNow,
  nutritionFor,
  recipeNutrition,
  recipeSchema,
  resolveQuantity,
  totals,
  weightSchema,
  type Entry,
  type Food,
  type Goals,
} from "@gmt/core";
import { TIME_ZONE } from "./config";
import { getDb } from "./db";
import { UserError } from "./errors";
import { bodyWeights, dietProfile, foodEntries, foods, goalHistory } from "./schema";

const now = () => new Date().toISOString();

export async function listFoods(): Promise<Food[]> {
  const db = await getDb();
  return db.select().from(foods).orderBy(foods.name);
}

function find(all: Food[], id: string) {
  const food = all.find((f) => f.id === id);
  if (!food) throw new UserError("Alimento não encontrado", 404);
  return food;
}

export const getFood = async (id: string) => find(await listFoods(), id);

/** Same name and brand, ignoring case and accents, is the same food. */
const sameFood = (a: { name: string; brand: string }, b: { name: string; brand: string }) =>
  fold(a.name) === fold(b.name) && fold(a.brand) === fold(b.brand);

function rejectDuplicate(all: Food[], food: { name: string; brand: string }, id?: string) {
  const twin = all.find((f) => f.id !== id && sameFood(f, food));
  if (twin) throw new UserError(`Já existe um cadastro de "${twin.name}" (id ${twin.id})`, 409);
}

function newFood(input: unknown): Food {
  const data = foodSchema.parse(input);
  const at = now();
  return { ...data, id: randomUUID(), recipe: null, createdAt: at, updatedAt: at };
}

export async function createFood(input: unknown) {
  const food = newFood(input);
  rejectDuplicate(await listFoods(), food);
  const db = await getDb();
  await db.insert(foods).values(food);
  return food;
}

/** Recomputes a recipe's numbers from the ingredients as they are now. */
function cook(all: Food[], food: Food): Food {
  const recipe = food.recipe!;
  const parts = recipe.ingredients.map((i) => ({ food: find(all, i.foodId), amount: i.amount }));
  const { per100, weight } = recipeNutrition(parts, recipe.cookedWeight);
  const portion = Math.round((weight / recipe.portions) * 10) / 10;
  return { ...food, ...per100, servings: [{ name: "porção", amount: portion }] };
}

const uses = (all: Food[], food: Food, id: string): boolean =>
  !!food.recipe?.ingredients.some((i) => {
    if (i.foodId === id) return true;
    const inner = all.find((f) => f.id === i.foodId);
    return !!inner && uses(all, inner, id);
  });

/** Recipes made with a changed food change too, and so do the recipes made with them. */
async function recook(all: Food[], changedId: string) {
  const db = await getDb();
  const queue = [changedId];
  while (queue.length) {
    const id = queue.shift()!;
    for (const recipe of all.filter((f) => f.recipe?.ingredients.some((i) => i.foodId === id))) {
      const next = { ...cook(all, recipe), updatedAt: now() };
      all[all.indexOf(recipe)] = next;
      await db.update(foods).set(next).where(eq(foods.id, next.id));
      queue.push(next.id);
    }
  }
}

/** With `recalculate`, what was already logged takes the corrected numbers. */
async function recalculateEntries(food: Food) {
  const db = await getDb();
  const logged = await db.select().from(foodEntries).where(eq(foodEntries.foodId, food.id));
  for (const e of logged) {
    await db
      .update(foodEntries)
      .set({ name: food.name, ...nutritionFor(food, e.amount) })
      .where(eq(foodEntries.id, e.id));
  }
}

export async function updateFood(id: string, input: unknown, { recalculate = false } = {}) {
  const all = await listFoods();
  const current = find(all, id);
  if (current.recipe) throw new UserError("Isto é uma receita: edite pelos ingredientes");
  // Only what was sent changes: parsing the merged whole keeps defaults from erasing fields.
  const sent = z.record(z.string(), z.unknown()).parse(input);
  const food: Food = { ...current, ...foodSchema.parse({ ...current, ...sent }), updatedAt: now() };
  rejectDuplicate(all, food, id);
  const db = await getDb();
  await db.update(foods).set(food).where(eq(foods.id, id));
  all[all.indexOf(current)] = food;
  await recook(all, id);
  if (recalculate) await recalculateEntries(food);
  return food;
}

export async function saveRecipe(input: unknown, id?: string) {
  const data = recipeSchema.parse(input);
  const all = await listFoods();
  const current = id ? find(all, id) : undefined;
  if (current && !current.recipe) throw new UserError("Este cadastro não é uma receita");
  const ingredients = data.ingredients.map((i) => {
    const food = find(all, i.foodId);
    if (id && (food.id === id || uses(all, food, id))) throw new UserError("A receita não pode conter ela mesma");
    return { foodId: food.id, amount: quantityOf(food, i).amount };
  });
  const at = now();
  const food = cook(all, {
    ...(current ?? newFood({ name: data.name, kcal: 0, protein: 0, carbs: 0, fat: 0 })),
    name: data.name,
    aliases: data.aliases,
    source: "receita",
    recipe: { ingredients, portions: data.portions, cookedWeight: data.cookedWeight, instructions: data.instructions },
    updatedAt: at,
  });
  rejectDuplicate(all, food, food.id);
  const db = await getDb();
  if (current) {
    await db.update(foods).set(food).where(eq(foods.id, food.id));
    all[all.indexOf(current)] = food;
    await recook(all, food.id);
  } else {
    await db.insert(foods).values(food);
  }
  return food;
}

export async function deleteFood(id: string) {
  const all = await listFoods();
  find(all, id);
  const used = all.filter((f) => f.recipe?.ingredients.some((i) => i.foodId === id));
  if (used.length) throw new UserError(`Usado na receita: ${used.map((f) => f.name).join(", ")}`, 409);
  const db = await getDb();
  // The diary keeps its own copy of the numbers.
  await db.delete(foods).where(eq(foods.id, id));
}

function quantityOf(food: Food, quantity: { quantity: number; serving?: string }) {
  try {
    return resolveQuantity(food, quantity);
  } catch (error) {
    if (error instanceof RangeError) throw new UserError(`${food.name}: ${error.message}`);
    throw error;
  }
}

const item = entrySchema.omit({ foodId: true }).extend({
  foodId: z.string().optional(),
  /** A food not registered yet, created together with the entry. */
  food: foodSchema.optional(),
});
export type NewEntry = z.input<typeof item>;

/** Logs several foods at once: either everything is saved or nothing is. */
export async function addEntries(input: unknown) {
  const items = z.array(item).min(1).max(40).parse(input);
  const all = await listFoods();
  const created: Food[] = [];
  const reused: Food[] = [];
  const entries: Entry[] = items.map((i) => {
    let food: Food;
    if (i.foodId) {
      food = find(all, i.foodId);
    } else if (i.food) {
      const candidate = newFood(i.food);
      const existing = all.find((f) => sameFood(f, candidate));
      food = existing ?? candidate;
      if (existing) reused.push(existing);
      else {
        all.push(candidate);
        created.push(candidate);
      }
    } else {
      throw new UserError("Informe o alimento");
    }
    const { amount, measure } = quantityOf(food, i);
    return {
      id: randomUUID(),
      date: i.date,
      meal: i.meal,
      foodId: food.id,
      name: food.name,
      unit: food.unit,
      amount,
      measure,
      note: i.note,
      ...nutritionFor(food, amount),
      createdAt: now(),
    };
  });
  const db = await getDb();
  const insert = db.insert(foodEntries).values(entries);
  if (created.length) await db.batch([db.insert(foods).values(created), insert]);
  else await insert;
  return { entries, created, reused };
}

const entryPatch = z.object({
  date: dateSchema.optional(),
  meal: z.enum(MEALS).optional(),
  quantity: z.number().positive().max(10_000).optional(),
  serving: z.string().max(40).optional(),
  note: z.string().max(300).optional(),
});

export async function updateEntry(id: string, input: unknown) {
  const { quantity, serving, ...patch } = entryPatch.parse(input);
  const db = await getDb();
  const [entry] = await db.select().from(foodEntries).where(eq(foodEntries.id, id));
  if (!entry) throw new UserError("Registro não encontrado", 404);
  let next: Entry = { ...entry, ...patch };
  if (quantity !== undefined) {
    const food = (await listFoods()).find((f) => f.id === entry.foodId);
    if (food) {
      const resolved = quantityOf(food, { quantity, serving });
      next = { ...next, ...resolved, unit: food.unit, ...nutritionFor(food, resolved.amount) };
    } else {
      // The food was deleted: scale what the entry kept.
      const { amount, measure } = quantityOf({ ...entry, servings: [] } as unknown as Food, { quantity, serving });
      const per100 = nutritionFor(entry, 10_000 / entry.amount);
      next = { ...next, amount, measure, ...nutritionFor(per100, amount) };
    }
  }
  await db.update(foodEntries).set(next).where(eq(foodEntries.id, id));
  return next;
}

export async function deleteEntry(id: string) {
  const db = await getDb();
  const [gone] = await db.delete(foodEntries).where(eq(foodEntries.id, id)).returning();
  if (!gone) throw new UserError("Registro não encontrado", 404);
}

const copy = z.object({ from: dateSchema, to: dateSchema, meal: z.enum(MEALS) });

/** "Same breakfast as yesterday". */
export async function copyMeal(input: unknown) {
  const { from, to, meal } = copy.parse(input);
  const db = await getDb();
  const source = await db
    .select()
    .from(foodEntries)
    .where(and(eq(foodEntries.date, from), eq(foodEntries.meal, meal)))
    .orderBy(asc(foodEntries.createdAt));
  if (!source.length) throw new UserError("Nada registrado nessa refeição para repetir", 404);
  const entries = source.map((e) => ({ ...e, id: randomUUID(), date: to, createdAt: now() }));
  await db.insert(foodEntries).values(entries);
  return entries;
}

const NO_GOALS: Goals = { kcal: null, protein: null, carbs: null, fat: null, fiber: null };
const today = () => zonedNow(TIME_ZONE).date;

export type GoalChange = Goals & { date: string };

/** Every change of goals, the oldest first. */
export async function getGoalHistory(): Promise<GoalChange[]> {
  const db = await getDb();
  return db.select().from(goalHistory).orderBy(asc(goalHistory.date));
}

/** What was in force on that day. Days older than the first change use the first one. */
function goalsOn(history: GoalChange[], date: string): Goals {
  const row = history.findLast((g) => g.date <= date) ?? history[0];
  if (!row) return NO_GOALS;
  const { kcal, protein, carbs, fat, fiber } = row;
  return { kcal, protein, carbs, fat, fiber };
}

export const getGoals = async (date = today()) => goalsOn(await getGoalHistory(), date);

/** Only what is sent changes; null removes a goal. Counts from today on: past days keep theirs. */
export async function setGoals(input: unknown) {
  const sent = goalsSchema.parse(input);
  const history = await getGoalHistory();
  const date = today();
  const goals = { ...goalsOn(history, date), ...sent };
  const db = await getDb();
  await db.insert(goalHistory).values({ date, ...goals }).onConflictDoUpdate({ target: goalHistory.date, set: goals });
  return goals;
}

/** Undoes one change: its days go back to the goals before it. */
export async function deleteGoalChange(date: string) {
  const db = await getDb();
  const [gone] = await db.delete(goalHistory).where(eq(goalHistory.date, dateSchema.parse(date))).returning();
  if (!gone) throw new UserError("Nenhuma mudança de meta nesse dia", 404);
}

export async function getProfile() {
  const db = await getDb();
  const [row] = await db.select().from(dietProfile).where(eq(dietProfile.id, 1));
  if (!row) return null;
  const { sex, birthYear, heightCm, activity, objective } = row;
  return { sex, birthYear, heightCm, activity, objective };
}

export async function saveProfile(input: unknown) {
  const profile = profileSchema.parse(input);
  const db = await getDb();
  await db.insert(dietProfile).values({ id: 1, ...profile }).onConflictDoUpdate({ target: dietProfile.id, set: profile });
  return profile;
}

export async function latestWeight() {
  const db = await getDb();
  const [row] = await db.select().from(bodyWeights).orderBy(desc(bodyWeights.date)).limit(1);
  return row ?? null;
}

/** Calculates without applying. What is not sent comes from the saved profile and the last weighing. */
export async function calculateGoals(input: Record<string, unknown> & { kg?: number }) {
  const { kg: sentKg, ...sent } = input;
  const given = Object.fromEntries(Object.entries(sent).filter(([, v]) => v !== undefined));
  const parsed = profileSchema.safeParse({ ...(await getProfile()), ...given });
  if (!parsed.success) {
    throw new UserError("Para calcular preciso de sexo, ano de nascimento, altura, nível de atividade e objetivo");
  }
  const kg = sentKg ?? (await latestWeight())?.kg;
  if (!kg) throw new UserError("Informe o peso atual ou registre uma pesagem");
  let result;
  try {
    result = suggestGoals(parsed.data, kg, Number(today().slice(0, 4)));
  } catch (error) {
    if (error instanceof RangeError) throw new UserError(error.message);
    throw error;
  }
  await saveProfile(parsed.data);
  return { ...result, kg, profile: parsed.data };
}

/** What the goals screen shows. */
export async function getGoalScreen() {
  const [history, profile, weight] = await Promise.all([getGoalHistory(), getProfile(), latestWeight()]);
  return { goals: goalsOn(history, today()), history, profile, kg: weight?.kg ?? null };
}

async function entriesBetween(from: string, to: string): Promise<Entry[]> {
  const db = await getDb();
  return db.select().from(foodEntries).where(between(foodEntries.date, from, to)).orderBy(asc(foodEntries.createdAt));
}

export async function getDiary(date: string) {
  const day = dateSchema.parse(date);
  const [month, goals] = await Promise.all([entriesBetween(addDays(day, -30), day), getGoals(day)]);
  const entries = month.filter((e) => e.date === day);
  // What the screen offers first: the foods eaten most often lately.
  const uses = new Map<string, number>();
  for (const e of month) uses.set(e.foodId, (uses.get(e.foodId) ?? 0) + 1);
  const frequent = [...uses].sort((a, b) => b[1] - a[1]).map(([foodId]) => foodId).slice(0, 10);
  const before = addDays(day, -1);
  const yesterdayMeals = [...new Set(month.filter((e) => e.date === before).map((e) => e.meal))];
  return { date: day, entries, totals: totals(entries), goals, frequent, yesterdayMeals };
}

export async function getHistory(from: string, to: string) {
  dateSchema.parse(from);
  dateSchema.parse(to);
  if (to < from || addDays(from, 366) < to) throw new UserError("Período inválido (até um ano)");
  const [entries, changes] = await Promise.all([entriesBetween(from, to), getGoalHistory()]);
  const days = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const mine = entries.filter((e) => e.date === date);
    days.push({ date, entries: mine.length, ...totals(mine), goals: goalsOn(changes, date) });
  }
  // Days with nothing logged are unknown, not a day without eating.
  const logged = days.filter((d) => d.entries);
  const sum = totals(logged);
  const average = Object.fromEntries(
    Object.entries(sum).map(([k, v]) => [k, logged.length ? Math.round((v / logged.length) * 10) / 10 : 0]),
  ) as typeof sum;
  // For each goal: on how many of the logged days that had it was it met.
  const adherence = TRACKED.flatMap((key) => {
    const counted = logged.filter((d) => d.goals[key] !== null);
    if (!counted.length) return [];
    return [{ key, met: counted.filter((d) => onTarget(key, d[key], d.goals[key]!)).length, days: counted.length }];
  });
  return { days, average, loggedDays: logged.length, goals: goalsOn(changes, to), adherence };
}

export async function setWeight(input: unknown) {
  const weight = weightSchema.parse(input);
  const db = await getDb();
  await db.insert(bodyWeights).values(weight).onConflictDoUpdate({ target: bodyWeights.date, set: weight });
  return weight;
}

export async function getWeights(from: string, to: string) {
  dateSchema.parse(from);
  dateSchema.parse(to);
  const db = await getDb();
  return db.select().from(bodyWeights).where(between(bodyWeights.date, from, to)).orderBy(asc(bodyWeights.date));
}

export async function deleteWeight(date: string) {
  const db = await getDb();
  const [gone] = await db.delete(bodyWeights).where(eq(bodyWeights.date, dateSchema.parse(date))).returning();
  if (!gone) throw new UserError("Nenhum peso nesse dia", 404);
}
