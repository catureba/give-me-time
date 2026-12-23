export const THEMES = { auto: "Ambiente", light: "Claro", dark: "Escuro" } as const;
export type Theme = keyof typeof THEMES;

const KEY = "theme";

/**
 * Runs in <head>, before the first paint: sets data-theme to light or dark and
 * follows the device while the choice is "Ambiente" (the default).
 */
export const THEME_SCRIPT = `(function(){var m=matchMedia("(prefers-color-scheme: dark)");function apply(){var t;try{t=localStorage.getItem("${KEY}")}catch(e){}document.documentElement.dataset.theme=t==="light"||t==="dark"?t:m.matches?"dark":"light"}apply();m.addEventListener("change",apply);addEventListener("storage",apply);window.__applyTheme=apply})()`;

export function storedTheme(): Theme {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "auto";
  } catch {
    return "auto";
  }
}

export function applyTheme() {
  (window as unknown as { __applyTheme?: () => void }).__applyTheme?.();
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private mode: the choice lasts until the page reloads.
  }
  applyTheme();
}
