"use client";

import { useEffect, useState, type ReactNode } from "react";
import { searchFoods, type Entry, type Food, type Goals, type Meal } from "@gmt/core";

export interface Diary {
  date: string;
  entries: Entry[];
  totals: Record<"kcal" | "protein" | "carbs" | "fat" | "fiber", number>;
  goals: Goals;
  /** Food ids, the most eaten first. */
  frequent: string[];
  yesterdayMeals: Meal[];
}

export const num = (n: number, digits = 0) => n.toLocaleString("pt-BR", { maximumFractionDigits: digits });
export const card = "rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900";

/** An input's text as a number, accepting a comma. Empty or invalid is null. */
export const parseNumber = (text: string) => {
  const n = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(n) && n >= 0 ? n : null;
};
export const asText = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-xl bg-white p-4 sm:rounded-xl dark:bg-zinc-900"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">{title}</h2>
          <button type="button" className="btn" onClick={onClose}>Fechar</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Runs a save and keeps its error next to the form. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };
  return { busy, error, submit };
}

export const ErrorText = ({ text }: { text: string }) =>
  text ? <p role="alert" className="text-sm text-red-600">{text}</p> : null;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-xs text-zinc-500">
      {label}
      <div className="mt-1 text-zinc-900 dark:text-zinc-100">{children}</div>
    </label>
  );
}

/** Search box over the registered foods. */
export function FoodSearch({
  foods,
  first,
  onPick,
  onCreate,
  autoFocus,
}: {
  foods: Food[];
  /** Ids listed before anything is typed. */
  first?: string[];
  onPick: (food: Food) => void;
  onCreate?: (name: string) => void;
  autoFocus?: boolean;
}) {
  const [search, setSearch] = useState("");
  const usual = (first ?? []).flatMap((id) => foods.find((f) => f.id === id) ?? []);
  const list = (search.trim() ? searchFoods(foods, search) : usual.length ? usual : foods).slice(0, 10);
  return (
    <div className="space-y-2">
      <input
        type="search"
        autoFocus={autoFocus}
        placeholder="Buscar alimento ou receita…"
        aria-label="Buscar alimento"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {!search.trim() && usual.length > 0 && <p className="text-xs text-zinc-500">Mais usados</p>}
      <ul className="max-h-64 divide-y divide-zinc-200 overflow-y-auto dark:divide-zinc-800">
        {list.map((f) => (
          <li key={f.id}>
            <button type="button" className="flex w-full justify-between gap-3 px-1 py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={() => onPick(f)}>
              <span>
                {f.name}
                {f.brand && <span className="text-zinc-500"> · {f.brand}</span>}
                {f.recipe && <span className="text-zinc-500"> · receita</span>}
              </span>
              <span className="shrink-0 text-zinc-500 tabular-nums">{num(f.kcal ?? 0)} kcal/100{f.unit}</span>
            </button>
          </li>
        ))}
      </ul>
      {!list.length && <p className="text-sm text-zinc-500">{foods.length ? "Nada encontrado." : "Nenhum alimento cadastrado ainda."}</p>}
      {onCreate && (
        <button type="button" className="btn" onClick={() => onCreate(search.trim())}>
          + Cadastrar {search.trim() ? `"${search.trim()}"` : "alimento"}
        </button>
      )}
    </div>
  );
}
