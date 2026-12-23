"use client";

import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { THEMES, applyTheme, saveTheme, storedTheme, type Theme } from "./theme";

const subscribe = () => () => {};

export function ThemeSelect() {
  const stored = useSyncExternalStore(subscribe, storedTheme, () => "auto" as Theme);
  const [chosen, setChosen] = useState<Theme | null>(null);

  // React's development remount drops the attribute the head script set.
  useLayoutEffect(applyTheme, []);

  return (
    <select
      className="!w-auto"
      aria-label="Tema"
      title="Tema. Ambiente segue o do aparelho."
      value={chosen ?? stored}
      onChange={(e) => {
        const theme = e.target.value as Theme;
        setChosen(theme);
        saveTheme(theme);
      }}
    >
      {Object.entries(THEMES).map(([value, label]) => (
        <option key={value} value={value}>{label}</option>
      ))}
    </select>
  );
}
