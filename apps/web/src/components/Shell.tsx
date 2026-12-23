"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Apple,
  CalendarDays,
  CalendarSync,
  Flame,
  ListTodo,
  LogOut,
  Menu as MenuIcon,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Sun,
  SunMedium,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Dialog } from "radix-ui";
import { Toaster } from "sonner";
import { request } from "./api";
import { THEMES, applyTheme, saveTheme, storedTheme, type Theme } from "./theme";
import type { Stats } from "./types";
import { ConfirmHost, Menu, Tooltip, cx } from "./ui";

/** Tell the shell that something that shows on it (XP, streak) may have changed. */
export const CHANGED = "gmt:changed";

interface Item {
  href: string;
  label: string;
  icon: LucideIcon;
  /** The `view` values of the home page that belong to this entry. */
  views?: string[];
}

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Planejar",
    items: [
      { href: "/", label: "Hoje", icon: SunMedium, views: [""] },
      { href: "/?view=week", label: "Calendário", icon: CalendarDays, views: ["day", "week", "month", "list"] },
      { href: "/?view=inbox", label: "Tarefas", icon: ListTodo, views: ["inbox", "board", "table"] },
    ],
  },
  {
    title: "Vida",
    items: [
      { href: "/?view=diet", label: "Dieta", icon: Apple, views: ["diet"] },
      { href: "/people", label: "Pessoas", icon: Users },
    ],
  },
  {
    title: "Sistema",
    items: [
      { href: "/sync", label: "Google Agenda", icon: CalendarSync },
      { href: "/settings", label: "Conectar IA", icon: Sparkles },
      { href: "/?view=trash", label: "Lixeira", icon: Trash2, views: ["trash"] },
    ],
  },
];
/** What fits at the bottom of a phone. */
const BOTTOM = [...GROUPS[0].items, GROUPS[1].items[0]];

const KEY = "sidebar";
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const isCollapsed = () => {
  try {
    return localStorage.getItem(KEY) === "collapsed";
  } catch {
    return false;
  }
};
const setCollapsed = (value: boolean) => {
  try {
    localStorage.setItem(KEY, value ? "collapsed" : "open");
  } catch {
    // Private mode: the menu simply stays open.
  }
  listeners.forEach((l) => l());
};

const THEME_ICON = { auto: Monitor, light: Sun, dark: Moon };

function ThemeButton({ collapsed }: { collapsed: boolean }) {
  const stored = useSyncExternalStore(subscribe, storedTheme, () => "auto" as Theme);
  // React's development remount drops the attribute the head script set.
  useEffect(applyTheme, []);
  const Icon = THEME_ICON[stored];
  return (
    <Menu
      side="top"
      align="start"
      items={(Object.keys(THEMES) as Theme[]).map((theme) => ({
        label: THEMES[theme],
        icon: THEME_ICON[theme],
        checked: theme === stored,
        onSelect: () => {
          saveTheme(theme);
          listeners.forEach((l) => l());
        },
      }))}
      trigger={
        <button className={rowClass(false, collapsed)} aria-label="Tema">
          <Icon className="size-4 shrink-0" aria-hidden />
          {!collapsed && `Tema: ${THEMES[stored]}`}
        </button>
      }
    />
  );
}

const rowClass = (active: boolean, collapsed: boolean) =>
  cx(
    "flex w-full items-center gap-3 rounded-lg py-2 text-sm font-medium",
    collapsed ? "justify-center px-0" : "px-3",
    active
      ? "bg-violet-600/10 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
      : "text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100",
  );

function useActive() {
  const path = usePathname();
  const view = useSearchParams().get("view") ?? "";
  return (item: Item) => (item.views ? path === "/" && item.views.includes(view) : path.startsWith(item.href));
}

function Progress({ stats, collapsed }: { stats: Stats; collapsed: boolean }) {
  const progress = ((stats.xp - stats.levelStart) / (stats.nextLevel - stats.levelStart)) * 100;
  const label = `Nível ${stats.level} · ${stats.xp} de ${stats.nextLevel} XP · ${stats.streak} ${stats.streak === 1 ? "dia seguido" : "dias seguidos"}`;
  return (
    <Tooltip label={label} side="right">
      <div tabIndex={0} aria-label={label} className={cx("rounded-lg py-2 text-xs text-zinc-500", collapsed ? "flex flex-col items-center gap-1" : "px-3")}>
        {collapsed ? (
          <>
            <Flame className="size-4 text-orange-500" aria-hidden />
            {stats.streak}
          </>
        ) : (
          <>
            <div className="mb-1.5 flex items-center justify-between">
              <span>Nível {stats.level}</span>
              <span className="flex items-center gap-1">
                <Flame className="size-3.5 text-orange-500" aria-hidden /> {stats.streak}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className="h-1.5 rounded-full bg-violet-600" style={{ width: `${progress}%` }} />
            </div>
          </>
        )}
      </div>
    </Tooltip>
  );
}

function Nav({ collapsed, stats, signOut, onNavigate }: {
  collapsed: boolean;
  stats: Stats | null;
  signOut?: () => Promise<void>;
  onNavigate?: () => void;
}) {
  const active = useActive();
  return (
    <>
      <nav aria-label="Principal" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3">
        {GROUPS.map((group) => (
          <div key={group.title} className="space-y-0.5">
            {collapsed ? (
              <hr className="mx-2 mb-2 border-zinc-200 dark:border-zinc-800" />
            ) : (
              <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">{group.title}</p>
            )}
            {group.items.map((item) => {
              const link = (
                <Link key={item.href} href={item.href} onClick={onNavigate} aria-current={active(item) ? "page" : undefined} aria-label={item.label} className={rowClass(active(item), collapsed)}>
                  <item.icon className="size-4 shrink-0" aria-hidden />
                  {!collapsed && item.label}
                </Link>
              );
              return collapsed ? (
                <Tooltip key={item.href} label={item.label} side="right">
                  {link}
                </Tooltip>
              ) : (
                link
              );
            })}
          </div>
        ))}
      </nav>
      <div className="space-y-0.5 border-t border-zinc-200 p-3 dark:border-zinc-800">
        {stats && <Progress stats={stats} collapsed={collapsed} />}
        <ThemeButton collapsed={collapsed} />
        {signOut && (
          <form action={signOut}>
            <button className={rowClass(false, collapsed)} aria-label="Sair">
              <LogOut className="size-4 shrink-0" aria-hidden />
              {!collapsed && "Sair"}
            </button>
          </form>
        )}
      </div>
    </>
  );
}

export function Shell({ signOut, children }: { signOut?: () => Promise<void>; children: ReactNode }) {
  const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => false);
  const [drawer, setDrawer] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const active = useActive();

  const load = useCallback(() => request<Stats>("/api/stats").then(setStats).catch(() => {}), []);
  useEffect(() => {
    load();
    window.addEventListener(CHANGED, load);
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener(CHANGED, load);
      window.removeEventListener("focus", load);
    };
  }, [load]);

  const brand = (
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet-600 text-sm font-bold text-white" aria-hidden>
      G
    </span>
  );

  return (
    <div className="flex min-h-dvh">
      <aside
        className={cx(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-zinc-200 bg-white transition-[width] md:flex dark:border-zinc-800/80 dark:bg-zinc-900/40",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div className={cx("flex h-16 items-center gap-2", collapsed ? "justify-center" : "px-4")}>
          {!collapsed && (
            <>
              {brand}
              <span className="mr-auto font-semibold whitespace-nowrap">Give Me Time</span>
            </>
          )}
          <Tooltip label={collapsed ? "Expandir menu" : "Recolher menu"} side="right">
            <button className="icon-btn" aria-label={collapsed ? "Expandir menu" : "Recolher menu"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
              {collapsed ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
            </button>
          </Tooltip>
        </div>
        <Nav collapsed={collapsed} stats={stats} signOut={signOut} />
      </aside>

      <div className="min-w-0 flex-1">
        <main className="mx-auto max-w-6xl px-4 pt-5 pb-28 sm:px-6 md:pt-7 md:pb-10">{children}</main>
      </div>

      <nav aria-label="Atalhos" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/95">
        {BOTTOM.map((item) => (
          <Link key={item.href} href={item.href} className={cx("flex flex-col items-center gap-0.5 py-2 text-[11px]", active(item) ? "text-violet-600 dark:text-violet-400" : "text-zinc-500")}>
            <item.icon className="size-5" aria-hidden />
            {item.label}
          </Link>
        ))}
        <button className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-zinc-500" onClick={() => setDrawer(true)}>
          <MenuIcon className="size-5" aria-hidden />
          Menu
        </button>
      </nav>

      <Dialog.Root open={drawer} onOpenChange={setDrawer}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-zinc-950/50" />
          <Dialog.Content aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()} className="fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-white pt-4 outline-none dark:bg-zinc-900">
            <Dialog.Title className="mb-3 flex items-center gap-2 px-4 font-semibold">
              {brand} Give Me Time
            </Dialog.Title>
            <Nav collapsed={false} stats={stats} signOut={signOut} onNavigate={() => setDrawer(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <ConfirmHost />
      <Toaster position="top-center" richColors closeButton />
    </div>
  );
}
