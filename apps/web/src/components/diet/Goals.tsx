"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ACTIVITIES,
  ACTIVITY_LABEL,
  OBJECTIVES,
  OBJECTIVE_LABEL,
  macroKcal,
  profileSchema,
  suggestGoals,
  type Goals,
  type Profile,
} from "@gmt/core";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { request } from "../api";
import { dayLabel } from "../types";
import { IconButton, Loading, ask } from "../ui";
import { ErrorText, Field, asText, card, num, parseNumber, useSubmit } from "./shared";

const FIELDS = [
  ["kcal", "Calorias (kcal)"],
  ["protein", "Proteína (g)"],
  ["carbs", "Carboidrato (g)"],
  ["fat", "Gordura (g)"],
  ["fiber", "Fibra (g)"],
] as const;
const ENERGY = { protein: 4, carbs: 4, fat: 9 } as const;

interface Data {
  goals: Goals;
  history: (Goals & { date: string })[];
  profile: Profile | null;
  kg: number | null;
}

type Values = Record<(typeof FIELDS)[number][0], string>;
const toValues = (goals: Goals) => Object.fromEntries(FIELDS.map(([k]) => [k, asText(goals[k])])) as Values;
const toGoals = (values: Values) => Object.fromEntries(FIELDS.map(([k]) => [k, parseNumber(values[k]) || null])) as unknown as Goals;

function Calculator({ data, today, onUse }: { data: Data; today: string; onUse: (goals: Goals) => void }) {
  const [form, setForm] = useState({
    sex: data.profile?.sex ?? "female",
    birthYear: asText(data.profile?.birthYear),
    heightCm: asText(data.profile?.heightCm),
    activity: data.profile?.activity ?? "light",
    objective: data.profile?.objective ?? "maintain",
  });
  const [weight, setWeight] = useState(asText(data.kg));
  const { busy, error, submit } = useSubmit();

  const parsed = profileSchema.safeParse({ ...form, birthYear: parseNumber(form.birthYear), heightCm: parseNumber(form.heightCm) });
  const kg = parseNumber(weight);
  const year = Number(today.slice(0, 4));
  const age = parsed.success ? year - parsed.data.birthYear : null;
  const result = parsed.success && kg && kg >= 20 && kg <= 400 && age! >= 18 && age! <= 100 ? suggestGoals(parsed.data, kg, year) : null;

  const use = (event: FormEvent) => {
    event.preventDefault();
    if (!result) return;
    submit(async () => {
      await request("/api/diet/profile", "PUT", parsed.data);
      onUse(result.goals);
    });
  };

  return (
    <form className={`${card} space-y-3`} onSubmit={use}>
      <div>
        <h3 className="text-sm font-semibold">Calculadora</h3>
        <p className="text-xs text-zinc-500">Uma estimativa para adultos, não substitui nutricionista ou médico.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Sexo">
          <select value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value as Profile["sex"] })}>
            <option value="female">Feminino</option>
            <option value="male">Masculino</option>
          </select>
        </Field>
        <Field label="Ano de nascimento">
          <input inputMode="numeric" value={form.birthYear} onChange={(e) => setForm({ ...form, birthYear: e.target.value })} />
        </Field>
        <Field label="Altura (cm)">
          <input inputMode="decimal" value={form.heightCm} onChange={(e) => setForm({ ...form, heightCm: e.target.value })} />
        </Field>
        <Field label="Peso (kg)">
          <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </Field>
      </div>
      <Field label="Atividade">
        <select value={form.activity} onChange={(e) => setForm({ ...form, activity: e.target.value as Profile["activity"] })}>
          {ACTIVITIES.map((a) => <option key={a} value={a}>{ACTIVITY_LABEL[a]}</option>)}
        </select>
      </Field>
      <Field label="Objetivo">
        <select value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value as Profile["objective"] })}>
          {OBJECTIVES.map((o) => <option key={o} value={o}>{OBJECTIVE_LABEL[o]}</option>)}
        </select>
      </Field>
      {result ? (
        <div className="space-y-1 rounded-lg bg-zinc-100 p-3 text-sm dark:bg-zinc-800">
          <p>
            <strong>{num(result.goals.kcal)} kcal</strong> · P {num(result.goals.protein)} g · C {num(result.goals.carbs)} g · G {num(result.goals.fat)} g · Fibra {num(result.goals.fiber)} g
          </p>
          <p className="text-xs text-zinc-500">Metabolismo basal {num(result.basal)} kcal · gasto diário {num(result.expenditure)} kcal</p>
        </div>
      ) : (
        <p className="text-xs text-zinc-500">{age !== null && (age < 18 || age > 100) ? "O cálculo vale para adultos, de 18 a 100 anos." : "Preencha os campos para ver a sugestão."}</p>
      )}
      <ErrorText text={error} />
      <button className="btn" disabled={busy || !result}>Usar esta sugestão</button>
    </form>
  );
}

export function GoalSettings({ today, onSaved }: { today: string; onSaved: () => Promise<unknown> }) {
  const [data, setData] = useState<Data | null>(null);
  const [values, setValues] = useState<Values | null>(null);
  const [loadError, setLoadError] = useState("");
  const { busy, error, submit } = useSubmit();

  const load = useCallback(
    () =>
      request<Data>("/api/diet/goals")
        .then((d) => (setData(d), setValues(toValues(d.goals)), setLoadError("")))
        .catch((e: Error) => setLoadError(e.message)),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  if (!data || !values) return loadError ? <ErrorText text={loadError} /> : <Loading />;

  const goals = toGoals(values);
  const sum = macroKcal(goals);
  const gap = sum !== null && goals.kcal ? sum - goals.kcal : null;
  const dirty = FIELDS.some(([k]) => goals[k] !== data.goals[k]);
  /** Carbohydrate takes whatever protein and fat leave. */
  const rest = goals.kcal && goals.protein && goals.fat ? Math.round((goals.kcal - goals.protein * 4 - goals.fat * 9) / 4) : null;

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <form
        className={`${card} space-y-3`}
        onSubmit={(e) => {
          e.preventDefault();
          submit(async () => {
            await request("/api/diet/goals", "PUT", goals);
            await Promise.all([load(), onSaved()]);
            toast.success("Metas salvas");
          });
        }}
      >
        <div>
          <h3 className="text-sm font-semibold">Metas diárias</h3>
          <p className="text-xs text-zinc-500">Valem de hoje em diante. Deixe em branco o que não quiser acompanhar.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {FIELDS.map(([k, label]) => (
            <Field key={k} label={label}>
              <input inputMode="decimal" value={values[k]} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />
              {k in ENERGY && goals.kcal && goals[k] ? (
                <span className="text-xs text-zinc-500">{num((goals[k]! * ENERGY[k as keyof typeof ENERGY] * 100) / goals.kcal)}% das calorias</span>
              ) : null}
            </Field>
          ))}
        </div>
        {gap !== null && (
          <p className={`text-xs ${Math.abs(gap) > goals.kcal! * 0.05 ? "text-amber-600 dark:text-amber-400" : "text-zinc-500"}`}>
            Os macros somam {num(sum!)} kcal{Math.abs(gap) > goals.kcal! * 0.05 ? `, ${num(Math.abs(gap))} ${gap > 0 ? "acima" : "abaixo"} da meta de calorias.` : ", de acordo com a meta."}
          </p>
        )}
        <ErrorText text={error || loadError} />
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy || !dirty}>Salvar metas</button>
          {rest !== null && rest >= 0 && rest !== goals.carbs && (
            <button type="button" className="btn" onClick={() => setValues({ ...values, carbs: asText(rest) })}>
              Completar carboidrato ({num(rest)} g)
            </button>
          )}
        </div>
      </form>

      <Calculator
        data={data}
        today={today}
        onUse={(suggested) => {
          setValues(toValues(suggested));
          toast.info("Sugestão preenchida. Confira e salve as metas.");
        }}
      />

      {data.history.length > 0 && (
        <section className={`${card} lg:col-span-2`}>
          <h3 className="mb-1 text-sm font-semibold">Histórico</h3>
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {[...data.history].reverse().map((g, i) => {
              // The first change also covers what came before it.
              const since = i === data.history.length - 1 ? "Desde o início" : `Desde ${dayLabel(g.date, { day: "2-digit", month: "2-digit", year: "numeric" })}`;
              return (
                <li key={g.date} className="flex items-center gap-3 py-1.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{since}</span>
                    <span className="block text-xs text-zinc-500">
                      {FIELDS.filter(([k]) => g[k] !== null).map(([k, label]) => `${label.split(" ")[0]} ${num(g[k]!)}`).join(" · ") || "Sem metas"}
                    </span>
                  </span>
                  <IconButton
                    icon={Trash2}
                    label={`Apagar a mudança: ${since}`}
                    className="hover:!text-red-600"
                    onClick={async () => {
                      if (await ask({ title: "Apagar esta mudança de meta?", message: "Os dias dela passam a usar a meta anterior.", confirm: "Apagar", danger: true }))
                        submit(async () => {
                          await request(`/api/diet/goals?date=${g.date}`, "DELETE");
                          await Promise.all([load(), onSaved()]);
                        });
                    }}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
