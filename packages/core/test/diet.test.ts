import { describe, expect, it } from "vitest";
import { foodSchema, mealAt, nutritionFor, recipeNutrition, resolveQuantity, searchFoods, totals } from "../src";

const egg = foodSchema.parse({ name: "Ovo cozido", kcal: 146, protein: 13.3, carbs: 0.6, fat: 9.5, servings: [{ name: "Unidade", amount: 50 }] });
const rice = foodSchema.parse({ name: "Arroz branco cozido", kcal: 128, protein: 2.5, carbs: 28.1, fat: 0.2, fiber: 1.6 });

describe("diet", () => {
  it("converts servings to grams", () => {
    expect(resolveQuantity(egg, { quantity: 2, serving: "unidade" })).toEqual({ amount: 100, measure: "2 × Unidade" });
    expect(resolveQuantity(egg, { quantity: 80 }).amount).toBe(80);
    expect(() => resolveQuantity(egg, { quantity: 1, serving: "fatia" })).toThrow(/Disponíveis: g, Unidade/);
  });

  it("scales and totals, keeping unknown apart from zero", () => {
    const portion = nutritionFor(egg, 50);
    expect(portion.kcal).toBe(73);
    expect(portion.fiber).toBeNull();
    expect(totals([portion, nutritionFor(rice, 100)])).toMatchObject({ kcal: 201, fiber: 1.6 });
  });

  it("computes a recipe over the cooked weight", () => {
    const parts = [{ food: egg, amount: 100 }, { food: rice, amount: 100 }];
    expect(recipeNutrition(parts, null)).toMatchObject({ weight: 200, per100: { kcal: 137, fiber: null } });
    expect(recipeNutrition(parts, 100).per100.kcal).toBe(274);
  });

  it("searches without accents, over names and aliases", () => {
    const foods = [rice, egg, { ...egg, name: "Pão francês", aliases: ["cacetinho"] }];
    expect(searchFoods(foods, "pao")[0].name).toBe("Pão francês");
    expect(searchFoods(foods, "cacetinho")).toHaveLength(1);
    expect(searchFoods(foods, "cozido arroz")).toEqual([rice]);
  });

  it("picks the meal by the time of day", () => {
    expect([mealAt(8 * 60), mealAt(12 * 60), mealAt(23 * 60)]).toEqual(["breakfast", "lunch", "supper"]);
  });
});
