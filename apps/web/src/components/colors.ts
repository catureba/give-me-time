import type { Color } from "@gmt/core";

export const COLOR_NAME: Record<Color, string> = {
  red: "Vermelho",
  orange: "Laranja",
  yellow: "Amarelo",
  green: "Verde",
  teal: "Turquesa",
  blue: "Azul",
  purple: "Roxo",
  pink: "Rosa",
  gray: "Cinza",
};

export const DOT: Record<Color, string> = {
  red: "bg-red-500",
  orange: "bg-orange-500",
  yellow: "bg-yellow-400",
  green: "bg-green-500",
  teal: "bg-teal-500",
  blue: "bg-blue-500",
  purple: "bg-violet-500",
  pink: "bg-pink-500",
  gray: "bg-zinc-500",
};

const TINT: Record<Color, string> = {
  red: "border-red-500 bg-red-100 dark:bg-red-950",
  orange: "border-orange-500 bg-orange-100 dark:bg-orange-950",
  yellow: "border-yellow-500 bg-yellow-100 dark:bg-yellow-950",
  green: "border-green-600 bg-green-100 dark:bg-green-950",
  teal: "border-teal-600 bg-teal-100 dark:bg-teal-950",
  blue: "border-blue-600 bg-blue-100 dark:bg-blue-950",
  purple: "border-violet-600 bg-violet-100 dark:bg-violet-950",
  pink: "border-pink-600 bg-pink-100 dark:bg-pink-950",
  gray: "border-zinc-500 bg-zinc-200 dark:bg-zinc-800",
};

export const tint = (color: Color | null) => TINT[color ?? "purple"];
export const cardTint = (color: Color | null) =>
  color ? TINT[color] : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900";
