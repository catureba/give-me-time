import { z } from "zod";
import type { Goals } from "./diet";

export const SEXES = ["female", "male"] as const;
export const ACTIVITIES = ["sedentary", "light", "moderate", "active", "very_active"] as const;
export const OBJECTIVES = ["lose", "maintain", "gain"] as const;

export const ACTIVITY_LABEL: Record<(typeof ACTIVITIES)[number], string> = {
  sedentary: "Sedentário (quase sem exercício)",
  light: "Leve (1 a 3 treinos por semana)",
  moderate: "Moderado (3 a 5 treinos)",
  active: "Ativo (6 ou 7 treinos)",
  very_active: "Muito ativo (treino pesado ou trabalho físico)",
};
export const OBJECTIVE_LABEL: Record<(typeof OBJECTIVES)[number], string> = {
  lose: "Perder peso",
  maintain: "Manter",
  gain: "Ganhar massa",
};

export const profileSchema = z.object({
  sex: z.enum(SEXES),
  birthYear: z.number().int().min(1900).max(2100),
  heightCm: z.number().min(120, "Altura em cm, entre 120 e 230").max(230, "Altura em cm, entre 120 e 230"),
  activity: z.enum(ACTIVITIES),
  objective: z.enum(OBJECTIVES),
});
export type Profile = z.infer<typeof profileSchema>;

const FACTOR = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 };
const ADJUST = { lose: 0.85, maintain: 1, gain: 1.1 };
/** Grams of protein per kg of body weight. */
const PROTEIN = { lose: 2, maintain: 1.6, gain: 1.8 };
/** A suggestion never goes below this many kcal. */
const FLOOR = { female: 1200, male: 1500 };

/**
 * A starting point for an adult, not a prescription: Mifflin-St Jeor times the activity level,
 * adjusted to the objective; protein by body weight, a quarter of the energy as fat, carbs fill the rest.
 */
export function suggestGoals(profile: Profile, kg: number, year: number) {
  const age = year - profile.birthYear;
  if (age < 18 || age > 100) throw new RangeError("O cálculo vale para adultos, de 18 a 100 anos");
  const basal = 10 * kg + 6.25 * profile.heightCm - 5 * age + (profile.sex === "male" ? 5 : -161);
  const expenditure = basal * FACTOR[profile.activity];
  const kcal = Math.round(Math.max(expenditure * ADJUST[profile.objective], FLOOR[profile.sex]) / 10) * 10;
  const protein = Math.round(Math.min(kg * PROTEIN[profile.objective], (kcal * 0.35) / 4));
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const fiber = Math.round((kcal / 1000) * 14);
  return {
    basal: Math.round(basal),
    expenditure: Math.round(expenditure),
    goals: { kcal, protein, carbs, fat, fiber },
  };
}

/** The energy the macro goals add up to, or null while one of the three is missing. */
export const macroKcal = ({ protein, carbs, fat }: Pick<Goals, "protein" | "carbs" | "fat">) =>
  protein == null || carbs == null || fat == null ? null : protein * 4 + carbs * 4 + fat * 9;

export const TRACKED = ["kcal", "protein", "carbs", "fat", "fiber"] as const;

/** Protein and fiber are minimums (90% or more); the rest must land within 10% of the goal. */
export function onTarget(key: (typeof TRACKED)[number], value: number, goal: number) {
  const ratio = value / goal;
  return ratio >= 0.9 && (key === "protein" || key === "fiber" || ratio <= 1.1);
}
