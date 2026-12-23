"use client";

import { useCallback, useEffect, useState } from "react";
import type { Food, ZonedNow } from "@gmt/core";
import { request } from "../api";
import { Foods, Recipes } from "./Catalog";
import { Day } from "./Day";
import { History } from "./History";
import { ErrorText, type Diary } from "./shared";

const TABS = { day: "Diário", history: "Evolução", recipes: "Receitas", foods: "Alimentos" } as const;

export function Diet({ now }: { now: ZonedNow }) {
  const [tab, setTab] = useState<keyof typeof TABS>("day");
  /** null follows today, also past midnight. */
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? now.date;
  const [diary, setDiary] = useState<Diary | null>(null);
  const [foods, setFoods] = useState<Food[]>([]);
  const [error, setError] = useState("");

  const refresh = useCallback(
    () =>
      Promise.all([request<Diary>(`/api/diet?date=${date}`), request<Food[]>("/api/diet/foods")])
        .then(([d, f]) => {
          setDiary(d);
          setFoods(f);
          setError("");
        })
        .catch((e: Error) => setError(e.message)),
    [date],
  );

  // Also picks up what the AI logs through MCP.
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  const openDay = (next: string) => {
    setPicked(next === now.date ? null : next);
    setTab("day");
  };

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Dieta" className="flex gap-4 overflow-x-auto overflow-y-hidden border-b border-zinc-200 text-sm dark:border-zinc-800">
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            className={`-mb-px shrink-0 border-b-2 px-1 py-2 font-medium ${tab === key ? "border-violet-600" : "border-transparent text-zinc-500"}`}
            onClick={() => setTab(key)}
          >
            {TABS[key]}
          </button>
        ))}
      </div>
      <ErrorText text={error} />
      {tab === "history" ? (
        <History today={now.date} onDay={openDay} />
      ) : tab === "foods" ? (
        <Foods foods={foods} onChange={refresh} />
      ) : tab === "recipes" ? (
        <Recipes foods={foods} onChange={refresh} />
      ) : diary?.date === date ? (
        <Day diary={diary} foods={foods} today={now.date} minute={now.minute} onDate={openDay} onChange={refresh} />
      ) : (
        <p className="text-sm text-zinc-500">Carregando…</p>
      )}
    </div>
  );
}
