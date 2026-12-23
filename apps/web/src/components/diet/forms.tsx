"use client";

import { useState } from "react";
import { nutritionFor, recipeNutrition, resolveQuantity, type Food, type Goals, type Nutrient } from "@gmt/core";
import { Trash2, X } from "lucide-react";
import { request } from "../api";
import { IconButton, ask } from "../ui";
import { ErrorText, Field, FoodSearch, Modal, asText, num, parseNumber, useSubmit } from "./shared";

const NUTRIENT_FIELDS: { key: Nutrient; label: string; required?: boolean }[] = [
  { key: "kcal", label: "Calorias (kcal)", required: true },
  { key: "protein", label: "Proteína (g)", required: true },
  { key: "carbs", label: "Carboidrato (g)", required: true },
  { key: "fat", label: "Gordura (g)", required: true },
  { key: "fiber", label: "Fibra (g)" },
  { key: "sugar", label: "Açúcar (g)" },
  { key: "satFat", label: "Gordura saturada (g)" },
  { key: "sodium", label: "Sódio (mg)" },
];

const split = (text: string) => text.split(",").map((s) => s.trim()).filter(Boolean);

export function FoodForm({
  food,
  name = "",
  onClose,
  onSaved,
}: {
  food?: Food;
  name?: string;
  onClose: () => void;
  onSaved: (food?: Food) => unknown;
}) {
  const [text, setText] = useState({
    name: food?.name ?? name,
    brand: food?.brand ?? "",
    aliases: food?.aliases.join(", ") ?? "",
    source: food?.source ?? "",
  });
  const [unit, setUnit] = useState(food?.unit ?? "g");
  const [values, setValues] = useState(() => Object.fromEntries(NUTRIENT_FIELDS.map(({ key }) => [key, asText(food?.[key])])));
  const [servings, setServings] = useState(food?.servings.map((s) => ({ name: s.name, amount: asText(s.amount) })) ?? []);
  const [recalculate, setRecalculate] = useState(false);
  const { busy, error, submit } = useSubmit();

  const save = () =>
    submit(async () => {
      const body = {
        ...text,
        aliases: split(text.aliases),
        unit,
        servings: servings.filter((s) => s.name.trim()).map((s) => ({ name: s.name, amount: parseNumber(s.amount) })),
        ...Object.fromEntries(NUTRIENT_FIELDS.map(({ key }) => [key, parseNumber(values[key])])),
      };
      const url = food ? `/api/diet/foods/${food.id}${recalculate ? "?recalculate=1" : ""}` : "/api/diet/foods";
      await onSaved(await request<Food>(url, food ? "PATCH" : "POST", body));
      onClose();
    });

  const bind = (key: keyof typeof text) => ({
    value: text[key],
    onChange: (e: { target: { value: string } }) => setText({ ...text, [key]: e.target.value }),
  });

  return (
    <Modal title={food ? "Editar alimento" : "Novo alimento"} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), save())}>
        <Field label="Nome"><input {...bind("name")} required maxLength={120} autoFocus={!food} /></Field>
        <div className="grid grid-cols-[1fr_8rem] gap-2">
          <Field label="Marca (se houver)"><input {...bind("brand")} maxLength={60} /></Field>
          <Field label="Valores por">
            <select value={unit} onChange={(e) => setUnit(e.target.value as "g" | "ml")}>
              <option value="g">100 g</option>
              <option value="ml">100 ml</option>
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {NUTRIENT_FIELDS.map(({ key, label, required }) => (
            <Field key={key} label={label}>
              <input inputMode="decimal" required={required} value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} />
            </Field>
          ))}
        </div>
        <fieldset className="space-y-2">
          <legend className="text-xs text-zinc-500">Medidas caseiras</legend>
          {servings.map((s, i) => (
            <div key={i} className="flex items-center gap-2">
              <input aria-label="Nome da medida" placeholder="unidade, fatia…" value={s.name} onChange={(e) => setServings(servings.with(i, { ...s, name: e.target.value }))} />
              <span className="text-sm">=</span>
              <input className="!w-24" inputMode="decimal" aria-label={`Quantos ${unit}`} value={s.amount} onChange={(e) => setServings(servings.with(i, { ...s, amount: e.target.value }))} />
              <span className="text-sm">{unit}</span>
              <IconButton icon={X} label="Remover medida" onClick={() => setServings(servings.filter((_, j) => j !== i))} />
            </div>
          ))}
          <button type="button" className="btn" onClick={() => setServings([...servings, { name: "", amount: "" }])}>+ Medida</button>
        </fieldset>
        <Field label="Outros nomes (separados por vírgula)"><input {...bind("aliases")} /></Field>
        <Field label="Fonte dos valores"><input {...bind("source")} placeholder="rótulo, TACO, estimativa…" maxLength={200} /></Field>
        {food && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="!w-auto" checked={recalculate} onChange={(e) => setRecalculate(e.target.checked)} />
            Corrigir também o que já foi registrado no diário
          </label>
        )}
        <ErrorText text={error} />
        <div className="flex justify-between gap-2">
          <button className="btn-primary" disabled={busy}>Salvar</button>
          {food && (
            <button
              type="button"
              className="btn text-red-600"
              onClick={async () =>
                (await ask({ title: `Excluir "${food.name}"?`, message: "O diário mantém o que já foi registrado.", confirm: "Excluir", danger: true })) &&
                submit(async () => {
                  await request(`/api/diet/foods/${food.id}`, "DELETE");
                  await onSaved();
                  onClose();
                })
              }
            >
              <Trash2 className="size-4" aria-hidden /> Excluir
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

interface Line {
  foodId: string;
  quantity: string;
  serving: string;
}

export function RecipeForm({ food, foods, onClose, onSaved }: { food?: Food; foods: Food[]; onClose: () => void; onSaved: () => unknown }) {
  const recipe = food?.recipe;
  const [name, setName] = useState(food?.name ?? "");
  const [lines, setLines] = useState<Line[]>(recipe?.ingredients.map((i) => ({ foodId: i.foodId, quantity: asText(i.amount), serving: "" })) ?? []);
  const [portions, setPortions] = useState(asText(recipe?.portions ?? 1));
  const [weight, setWeight] = useState(asText(recipe?.cookedWeight));
  const [instructions, setInstructions] = useState(recipe?.instructions ?? "");
  const [adding, setAdding] = useState(!food);
  const { busy, error, submit } = useSubmit();

  const parts = lines.flatMap((line) => {
    const f = foods.find((x) => x.id === line.foodId);
    const quantity = parseNumber(line.quantity);
    return f && quantity ? [{ food: f, amount: resolveQuantity(f, { quantity, serving: line.serving }).amount }] : [];
  });
  const count = parseNumber(portions) || 1;
  const preview = parts.length ? recipeNutrition(parts, parseNumber(weight) || null) : null;
  const perPortion = preview && nutritionFor(preview.per100, preview.weight / count);

  const save = () =>
    submit(async () => {
      const body = {
        name,
        aliases: food?.aliases,
        ingredients: lines.map((l) => ({ foodId: l.foodId, quantity: parseNumber(l.quantity), serving: l.serving || undefined })),
        portions: parseNumber(portions) || 1,
        cookedWeight: parseNumber(weight) || null,
        instructions,
      };
      await request(food ? `/api/diet/recipes/${food.id}` : "/api/diet/recipes", food ? "PUT" : "POST", body);
      await onSaved();
      onClose();
    });

  return (
    <Modal title={food ? "Editar receita" : "Nova receita"} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), save())}>
        <Field label="Nome"><input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} /></Field>
        <div className="space-y-2">
          <p className="text-xs text-zinc-500">Ingredientes</p>
          {lines.map((line, i) => {
            const f = foods.find((x) => x.id === line.foodId);
            return (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate" title={f?.name}>{f?.name ?? "?"}</span>
                <input className="!w-20" inputMode="decimal" aria-label={`Quantidade de ${f?.name}`} required value={line.quantity} onChange={(e) => setLines(lines.with(i, { ...line, quantity: e.target.value }))} />
                <select className="!w-28" aria-label={`Medida de ${f?.name}`} value={line.serving} onChange={(e) => setLines(lines.with(i, { ...line, serving: e.target.value }))}>
                  <option value="">{f?.unit}</option>
                  {f?.servings.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                </select>
                <IconButton icon={X} label={`Remover ${f?.name}`} onClick={() => setLines(lines.filter((_, j) => j !== i))} />
              </div>
            );
          })}
          {adding ? (
            <FoodSearch
              foods={foods.filter((f) => f.id !== food?.id)}
              onPick={(f) => {
                const serving = f.servings[0]?.name ?? "";
                setLines([...lines, { foodId: f.id, quantity: serving ? "1" : "100", serving }]);
                setAdding(false);
              }}
            />
          ) : (
            <button type="button" className="btn" onClick={() => setAdding(true)}>+ Ingrediente</button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Rende (porções)"><input inputMode="decimal" required value={portions} onChange={(e) => setPortions(e.target.value)} /></Field>
          <Field label="Peso pronto em g (opcional)"><input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} /></Field>
        </div>
        {preview && perPortion && (
          <p className="rounded-lg bg-zinc-100 p-2 text-sm dark:bg-zinc-800">
            <strong>{num(perPortion.kcal ?? 0)} kcal</strong> por porção de {num(preview.weight / count)} g · P {num(perPortion.protein ?? 0, 1)} g · C{" "}
            {num(perPortion.carbs ?? 0, 1)} g · G {num(perPortion.fat ?? 0, 1)} g
          </p>
        )}
        <Field label="Modo de preparo"><textarea rows={4} value={instructions} onChange={(e) => setInstructions(e.target.value)} /></Field>
        <ErrorText text={error} />
        <div className="flex justify-between gap-2">
          <button className="btn-primary" disabled={busy || !lines.length}>Salvar</button>
          {food && (
            <button
              type="button"
              className="btn text-red-600"
              onClick={async () =>
                (await ask({ title: `Excluir a receita "${food.name}"?`, message: "O diário mantém o que já foi registrado.", confirm: "Excluir", danger: true })) &&
                submit(async () => {
                  await request(`/api/diet/foods/${food.id}`, "DELETE");
                  await onSaved();
                  onClose();
                })
              }
            >
              <Trash2 className="size-4" aria-hidden /> Excluir
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

const GOAL_FIELDS = [
  ["kcal", "Calorias (kcal)"],
  ["protein", "Proteína (g)"],
  ["carbs", "Carboidrato (g)"],
  ["fat", "Gordura (g)"],
  ["fiber", "Fibra (g)"],
] as const;

export function GoalsForm({ goals, onClose, onSaved }: { goals: Goals; onClose: () => void; onSaved: () => unknown }) {
  const [values, setValues] = useState(() => Object.fromEntries(GOAL_FIELDS.map(([k]) => [k, asText(goals[k])])));
  const { busy, error, submit } = useSubmit();
  return (
    <Modal title="Metas diárias" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit(async () => {
            await request("/api/diet/goals", "PUT", Object.fromEntries(GOAL_FIELDS.map(([k]) => [k, parseNumber(values[k]) || null])));
            await onSaved();
            onClose();
          });
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          {GOAL_FIELDS.map(([k, label]) => (
            <Field key={k} label={label}>
              <input inputMode="decimal" value={values[k]} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />
            </Field>
          ))}
        </div>
        <p className="text-xs text-zinc-500">Deixe em branco o que não quiser acompanhar.</p>
        <ErrorText text={error} />
        <button className="btn-primary" disabled={busy}>Salvar</button>
      </form>
    </Modal>
  );
}
