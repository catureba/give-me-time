"use client";

import { useCallback, useEffect, useState } from "react";
import type { Food, ZonedNow } from "@gmt/core";
import { request } from "../api";
import { Loading, Segmented } from "../ui";
import { Foods, Recipes } from "./Catalog";
import { Day } from "./Day";
import { GoalSettings } from "./Goals";
import { History } from "./History";
import { WeightLog } from "./Weight";
import { ErrorText, type Diary } from "./shared";

const TABS = { day: "Diário", goals: "Metas", weight: "Peso", history: "Evolução", recipes: "Receitas", foods: "Alimentos" } as const;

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
      <Segmented
        label="Seções da dieta"
        value={tab}
        onChange={setTab}
        options={(Object.keys(TABS) as (keyof typeof TABS)[]).map((value) => ({ value, label: TABS[value] }))}
      />
      <ErrorText text={error} />
      {tab === "goals" ? (
        <GoalSettings today={now.date} onSaved={refresh} />
      ) : tab === "weight" ? (
        <WeightLog today={now.date} />
      ) : tab === "history" ? (
        <History today={now.date} onDay={openDay} />
      ) : tab === "foods" ? (
        <Foods foods={foods} onChange={refresh} />
      ) : tab === "recipes" ? (
        <Recipes foods={foods} onChange={refresh} />
      ) : diary?.date === date ? (
        <Day diary={diary} foods={foods} today={now.date} minute={now.minute} onDate={openDay} onChange={refresh} onGoals={() => setTab("goals")} />
      ) : (
        <Loading />
      )}
    </div>
  );
}
