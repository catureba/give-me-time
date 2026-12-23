"use client";

import { useState } from "react";
import { MEALS, MEAL_LABEL, addDays, mealAt, nutritionFor, resolveQuantity, totals, type Entry, type Food, type Meal } from "@gmt/core";
import { ChevronLeft, ChevronRight, Copy, Plus, Target, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { request } from "../api";
import { IconButton, ask } from "../ui";
import { dayLabel } from "../types";
import { FoodForm, GoalsForm } from "./forms";
import { ErrorText, Field, FoodSearch, Modal, asText, num, parseNumber, useSubmit, type Diary } from "./shared";

const MACROS = [
  ["protein", "Proteína"],
  ["carbs", "Carboidrato"],
  ["fat", "Gordura"],
  ["fiber", "Fibra"],
] as const;

function Summary({ diary, onGoals }: { diary: Diary; onGoals: () => void }) {
  const { totals: total, goals } = diary;
  const left = goals.kcal === null ? null : goals.kcal - total.kcal;
  const ratio = goals.kcal ? Math.min(total.kcal / goals.kcal, 1) : 0;
  const over = left !== null && left < 0;
  const RADIUS = 52;
  const around = 2 * Math.PI * RADIUS;
  return (
    <section className="card flex flex-wrap items-center gap-x-8 gap-y-4 p-5" aria-label="Resumo do dia">
      <div className="relative size-32 shrink-0 max-sm:mx-auto">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
          <circle cx="60" cy="60" r={RADIUS} fill="none" strokeWidth="9" className="stroke-zinc-100 dark:stroke-zinc-800" />
          {ratio > 0 && (
            <circle cx="60" cy="60" r={RADIUS} fill="none" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${ratio * around} ${around}`} className={over ? "stroke-amber-500" : "stroke-violet-600"} />
          )}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center">
          <span className="text-2xl font-semibold">{num(left === null ? total.kcal : Math.abs(left))}</span>
          <span className="text-xs text-zinc-500">{left === null ? "kcal" : over ? "kcal a mais" : "kcal restantes"}</span>
        </div>
      </div>
      <div className="min-w-56 flex-1 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-zinc-500">
            <strong className="text-lg text-zinc-900 dark:text-zinc-100">{num(total.kcal)}</strong>
            {goals.kcal !== null ? ` de ${num(goals.kcal)} kcal` : " kcal consumidas"}
          </p>
          <IconButton icon={Target} label="Metas diárias" onClick={onGoals} />
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {MACROS.map(([key, label]) => (
            <div key={key} className="space-y-1">
              <p className="text-xs text-zinc-500">{label}</p>
              <p className="text-sm font-medium tabular-nums">
                {num(total[key])}
                <span className="font-normal text-zinc-500">{goals[key] !== null && ` / ${num(goals[key])}`} g</span>
              </p>
              <div className="h-1 rounded-full bg-zinc-100 dark:bg-zinc-800">
                {goals[key] !== null && <div className="h-1 rounded-full bg-violet-600" style={{ width: `${Math.min((total[key] / goals[key]) * 100, 100)}%` }} />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Quantity, measure and meal for a chosen food, with the numbers before saving. */
function Portion({
  food,
  entry,
  meal: initialMeal,
  date,
  onDone,
}: {
  food?: Food;
  /** Present when editing. */
  entry?: Entry;
  meal: Meal;
  date: string;
  onDone: () => Promise<unknown>;
}) {
  const first = food?.servings[0]?.name ?? "";
  // An entry remembers "2 × unidade"; the form opens the same way when the serving still exists.
  const [count, name] = entry?.measure.split(" × ") ?? [];
  const known = food?.servings.some((s) => s.name === name);
  const [serving, setServing] = useState(entry ? (known ? name : "") : first);
  const [quantity, setQuantity] = useState(entry ? asText(known ? Number(count) : entry.amount) : first ? "1" : "100");
  const [meal, setMeal] = useState(initialMeal);
  const [day, setDay] = useState(date);
  const { busy, error, submit } = useSubmit();

  const value = parseNumber(quantity);
  const unit = food?.unit ?? entry!.unit;
  const amount = value && food ? resolveQuantity(food, { quantity: value, serving }).amount : value;
  const preview = amount
    ? food
      ? nutritionFor(food, amount)
      : nutritionFor(nutritionFor(entry!, 10_000 / entry!.amount), amount)
    : null;

  const save = () =>
    submit(async () => {
      const body = { quantity: value, serving: serving || undefined, meal, date: day };
      if (entry) await request(`/api/diet/entries/${entry.id}`, "PATCH", body);
      else await request("/api/diet/entries", "POST", [{ ...body, foodId: food!.id }]);
      toast.success(entry ? "Registro salvo" : `${food!.name} registrado`);
      await onDone();
    });

  return (
    <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), save())}>
      <p className="font-medium">{food?.name ?? entry!.name}</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Quantidade">
          <input autoFocus inputMode="decimal" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </Field>
        <Field label="Medida">
          <select value={serving} onChange={(e) => setServing(e.target.value)}>
            <option value="">{unit === "g" ? "gramas" : "ml"}</option>
            {food?.servings.map((s) => <option key={s.name} value={s.name}>{s.name} ({num(s.amount, 1)} {unit})</option>)}
          </select>
        </Field>
        <Field label="Refeição">
          <select value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>
            {MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}
          </select>
        </Field>
        {entry && <Field label="Dia"><input type="date" required value={day} onChange={(e) => setDay(e.target.value)} /></Field>}
      </div>
      {preview && (
        <p className="rounded-lg bg-zinc-100 p-2 text-sm dark:bg-zinc-800">
          <strong>{num(preview.kcal ?? 0)} kcal</strong> · P {num(preview.protein ?? 0, 1)} g · C {num(preview.carbs ?? 0, 1)} g · G {num(preview.fat ?? 0, 1)} g
        </p>
      )}
      <ErrorText text={error} />
      <div className="flex justify-between gap-2">
        <button className="btn-primary" disabled={busy || !value}>{entry ? "Salvar" : "Adicionar"}</button>
        {entry && (
          <button
            type="button"
            className="btn text-red-600"
            onClick={async () =>
              (await ask({ title: `Apagar "${entry.name}" do diário?`, confirm: "Apagar", danger: true })) &&
              submit(async () => {
                await request(`/api/diet/entries/${entry.id}`, "DELETE");
                await onDone();
                toast.success("Registro apagado");
              })
            }
          >
            <Trash2 className="size-4" aria-hidden /> Apagar
          </button>
        )}
      </div>
    </form>
  );
}

export function Day({
  diary,
  foods,
  today,
  minute,
  onDate,
  onChange,
}: {
  diary: Diary;
  foods: Food[];
  today: string;
  minute: number;
  onDate: (date: string) => void;
  onChange: () => Promise<unknown>;
}) {
  const [adding, setAdding] = useState<{ meal: Meal; food?: Food; create?: string } | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [goals, setGoals] = useState(false);
  const { error, submit } = useSubmit();
  const { date, entries } = diary;
  const title = date === today ? "Hoje" : date === addDays(today, -1) ? "Ontem" : dayLabel(date, { weekday: "long", day: "numeric", month: "short" });
  const done = async () => {
    await onChange();
    setAdding(null);
    setEditing(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1">
        <IconButton icon={ChevronLeft} label="Dia anterior" onClick={() => onDate(addDays(date, -1))} />
        <h2 className="min-w-24 text-center text-sm font-medium first-letter:uppercase">{title}</h2>
        <IconButton icon={ChevronRight} label="Próximo dia" onClick={() => onDate(addDays(date, 1))} />
        <input type="date" className="!w-auto !py-1.5" aria-label="Escolher dia" value={date} onChange={(e) => e.target.value && onDate(e.target.value)} />
        {date !== today && <button className="btn-ghost" onClick={() => onDate(today)}>Hoje</button>}
        <button className="btn-primary ml-auto" onClick={() => setAdding({ meal: mealAt(minute) })}>
          <Plus className="size-4" aria-hidden /> Registrar alimento
        </button>
      </div>

      <Summary diary={diary} onGoals={() => setGoals(true)} />
      <ErrorText text={error} />

      <div className="card divide-y divide-zinc-100 dark:divide-zinc-800">
        {MEALS.map((meal) => {
          const list = entries.filter((e) => e.meal === meal);
          const canRepeat = !list.length && diary.yesterdayMeals.includes(meal);
          return (
            <section key={meal} className="px-4 py-2">
              <div className="flex items-center gap-2">
                <h3 className={`text-sm font-semibold ${list.length ? "" : "text-zinc-500"}`}>{MEAL_LABEL[meal]}</h3>
                <span className="ml-auto text-sm text-zinc-500 tabular-nums">{list.length > 0 && `${num(totals(list).kcal)} kcal`}</span>
                {canRepeat && (
                  <IconButton icon={Copy} label="Repetir do dia anterior" onClick={() => submit(async () => {
                    await request("/api/diet/copy", "POST", { from: addDays(date, -1), to: date, meal });
                    await onChange();
                    toast.success(`${MEAL_LABEL[meal]} repetido`);
                  })} />
                )}
                <IconButton icon={Plus} label={`Adicionar em ${MEAL_LABEL[meal]}`} onClick={() => setAdding({ meal })} />
              </div>
              {list.length > 0 && (
                <ul>
                  {list.map((e) => (
                    <li key={e.id}>
                      <button className="-mx-2 flex w-[calc(100%+1rem)] justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800" title={`Proteína ${num(e.protein ?? 0)} g · Carboidrato ${num(e.carbs ?? 0)} g · Gordura ${num(e.fat ?? 0)} g`} onClick={() => setEditing(e)}>
                        <span className="min-w-0">
                          {e.name} <span className="text-zinc-500">· {e.measure.replace(".", ",")}</span>
                        </span>
                        <span className="shrink-0 text-zinc-500 tabular-nums">{num(e.kcal ?? 0)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {goals && <GoalsForm goals={diary.goals} onClose={() => setGoals(false)} onSaved={onChange} />}

      {adding && adding.create !== undefined && (
        <FoodForm
          name={adding.create}
          onClose={() => setAdding((a) => a && { meal: a.meal, food: a.food })}
          onSaved={async (food) => {
            await onChange();
            setAdding({ meal: adding.meal, food });
          }}
        />
      )}
      {adding && adding.create === undefined && (
        <Modal title={`Adicionar em ${MEAL_LABEL[adding.meal]}`} onClose={() => setAdding(null)}>
          {adding.food ? (
            <>
              <button className="btn" onClick={() => setAdding({ meal: adding.meal })}>‹ Trocar alimento</button>
              <Portion key={adding.food.id} food={adding.food} meal={adding.meal} date={date} onDone={done} />
            </>
          ) : (
            <FoodSearch
              autoFocus
              foods={foods}
              first={diary.frequent}
              onPick={(food) => setAdding({ meal: adding.meal, food })}
              onCreate={(create) => setAdding({ meal: adding.meal, create })}
            />
          )}
        </Modal>
      )}
      {editing && (
        <Modal title="Editar registro" onClose={() => setEditing(null)}>
          <Portion entry={editing} food={foods.find((f) => f.id === editing.foodId)} meal={editing.meal} date={editing.date} onDone={done} />
        </Modal>
      )}
    </div>
  );
}
