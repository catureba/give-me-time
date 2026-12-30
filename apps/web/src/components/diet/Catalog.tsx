"use client";

import { useState } from "react";
import { nutritionFor, searchFoods, type Food } from "@gmt/core";
import { FoodForm, RecipeForm } from "./forms";
import { card, num } from "./shared";

export function Foods({ foods, onChange }: { foods: Food[]; onChange: () => Promise<unknown> }) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Food | "new" | null>(null);
  const all = foods.filter((f) => !f.recipe);
  const list = search.trim() ? searchFoods(all, search) : all;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input className="!w-full sm:!w-64" type="search" placeholder="Buscar alimento…" aria-label="Buscar alimento" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn-primary ml-auto" onClick={() => setOpen("new")}>+ Novo alimento</button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-sm sm:min-w-[36rem]">
          <thead className="text-xs text-zinc-500">
            <tr>
              <th className="px-3 py-2 text-left">Alimento</th>
              <th className="px-3 py-2 text-right">kcal</th>
              <th className="px-3 py-2 text-right max-sm:hidden">Prot.</th>
              <th className="px-3 py-2 text-right max-sm:hidden">Carb.</th>
              <th className="px-3 py-2 text-right max-sm:hidden">Gord.</th>
              <th className="px-3 py-2 text-left max-sm:hidden">Fonte</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {list.map((f) => (
              <tr key={f.id} className="cursor-pointer border-t border-zinc-200 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-800" onClick={() => setOpen(f)}>
                <td className="max-w-sm px-3 py-2 wrap-anywhere">
                  <button className="text-left font-medium">
                    <span className="line-clamp-2">{f.name}</span>
                  </button>
                  <span className="block text-xs text-zinc-500">{[f.brand, `por 100 ${f.unit}`].filter(Boolean).join(" · ")}</span>
                  <span className="block text-xs text-zinc-500 tabular-nums sm:hidden">
                    P {num(f.protein ?? 0, 1)} · C {num(f.carbs ?? 0, 1)} · G {num(f.fat ?? 0, 1)}
                  </span>
                </td>
                <td className="px-3 py-2 text-right">{num(f.kcal ?? 0)}</td>
                <td className="px-3 py-2 text-right max-sm:hidden">{num(f.protein ?? 0, 1)}</td>
                <td className="px-3 py-2 text-right max-sm:hidden">{num(f.carbs ?? 0, 1)}</td>
                <td className="px-3 py-2 text-right max-sm:hidden">{num(f.fat ?? 0, 1)}</td>
                <td className="px-3 py-2 text-zinc-500 max-sm:hidden">{f.source || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="p-3 text-sm text-zinc-500">{all.length ? "Nada encontrado." : "Nenhum alimento ainda. A IA cadastra conforme você conta o que comeu."}</p>}
      </div>
      {open && <FoodForm food={open === "new" ? undefined : open} onClose={() => setOpen(null)} onSaved={onChange} />}
    </div>
  );
}

export function Recipes({ foods, onChange }: { foods: Food[]; onChange: () => Promise<unknown> }) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Food | "new" | null>(null);
  const all = foods.filter((f) => f.recipe);
  const list = search.trim() ? searchFoods(all, search) : all;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input className="!w-full sm:!w-64" type="search" placeholder="Buscar receita…" aria-label="Buscar receita" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn-primary ml-auto" onClick={() => setOpen("new")}>+ Nova receita</button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((f) => {
          const portion = nutritionFor(f, f.servings[0]?.amount ?? 100);
          return (
            <button key={f.id} className={`${card} text-left hover:bg-zinc-100 dark:hover:bg-zinc-800`} onClick={() => setOpen(f)}>
              <span className="line-clamp-2 font-semibold">{f.name}</span>
              <span className="mt-1 block text-lg tabular-nums">{num(portion.kcal ?? 0)} kcal <span className="text-xs text-zinc-500">por porção</span></span>
              <span className="block text-xs text-zinc-500 tabular-nums">
                P {num(portion.protein ?? 0, 1)} · C {num(portion.carbs ?? 0, 1)} · G {num(portion.fat ?? 0, 1)}
              </span>
              <span className="mt-2 line-clamp-3 text-xs text-zinc-500">
                {num(f.recipe!.portions, 1)} {f.recipe!.portions === 1 ? "porção" : "porções"} ·{" "}
                {f.recipe!.ingredients.map((i) => foods.find((x) => x.id === i.foodId)?.name).join(", ")}
              </span>
            </button>
          );
        })}
      </div>
      {!list.length && <p className="text-sm text-zinc-500">{all.length ? "Nada encontrado." : "Nenhuma receita. Cadastre aqui ou peça para a IA."}</p>}
      {open && <RecipeForm food={open === "new" ? undefined : open} foods={foods} onClose={() => setOpen(null)} onSaved={onChange} />}
    </div>
  );
}
