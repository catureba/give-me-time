"use client";

import { ChevronDown, X, type LucideIcon } from "lucide-react";
import { AlertDialog, Dialog, DropdownMenu, Popover, Tooltip as Tip } from "radix-ui";
import { useSyncExternalStore, type ComponentProps, type DragEvent, type ReactNode } from "react";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export function Tooltip({ label, side = "top", children }: { label: ReactNode; side?: "top" | "right" | "bottom" | "left"; children: ReactNode }) {
  return (
    <Tip.Provider delayDuration={300}>
      <Tip.Root>
        <Tip.Trigger asChild>{children}</Tip.Trigger>
        <Tip.Portal>
          <Tip.Content side={side} sideOffset={6} className="z-50 rounded-md bg-zinc-900 px-2 py-1 text-xs text-white shadow-md dark:bg-zinc-100 dark:text-zinc-900">
            {label}
          </Tip.Content>
        </Tip.Portal>
      </Tip.Root>
    </Tip.Provider>
  );
}

/** A button that is only an icon: the label is its accessible name and tooltip. */
export function IconButton({
  icon: Icon,
  label,
  side,
  className,
  ...props
}: ComponentProps<"button"> & { icon: LucideIcon; label: string; side?: "top" | "right" | "bottom" | "left" }) {
  return (
    <Tooltip label={label} side={side}>
      <button type="button" aria-label={label} className={cx("icon-btn", className)} {...props}>
        <Icon className="size-4" aria-hidden />
      </button>
    </Tooltip>
  );
}

const overlay = "fixed inset-0 z-30 bg-zinc-950/50 backdrop-blur-[2px]";
/** A toast lives outside the dialog: clicking it must not close anything. */
const keepForToasts = (e: { target: EventTarget | null; preventDefault: () => void }) => {
  if ((e.target as HTMLElement | null)?.closest("[data-sonner-toaster]")) e.preventDefault();
};

/** Centered on a desktop, a bottom sheet on a phone. `side` slides in from the right. */
export function Modal({
  title,
  description,
  onClose,
  side = false,
  footer,
  onPaste,
  onDrop,
  children,
}: {
  title: ReactNode;
  description?: string;
  onClose: () => void;
  side?: boolean;
  footer?: ReactNode;
  onPaste?: ComponentProps<"div">["onPaste"];
  /** Files dropped anywhere on the dialog. */
  onDrop?: (files: File[]) => void;
  children: ReactNode;
}) {
  // Only files: dragging selected text into a field keeps working.
  const isFile = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  const fileDrop = onDrop && {
    onDragOver: (e: DragEvent) => isFile(e) && e.preventDefault(),
    onDrop: (e: DragEvent) => {
      if (!isFile(e)) return;
      e.preventDefault();
      onDrop([...e.dataTransfer.files]);
    },
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlay} {...fileDrop} />
        <Dialog.Content
          onPaste={onPaste}
          {...fileDrop}
          onInteractOutside={keepForToasts}
          {...(!description && { "aria-describedby": undefined })}
          className={cx(
            "fixed z-40 flex flex-col bg-white shadow-2xl outline-none dark:bg-zinc-900",
            side
              ? "inset-y-0 right-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] w-full max-w-lg border-l border-zinc-200 dark:border-zinc-800"
              : "inset-x-0 bottom-0 max-h-[92dvh] pb-[env(safe-area-inset-bottom)] sm:pb-0 rounded-t-2xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl",
          )}
        >
          <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-2">
            <div className="min-w-0">
              <Dialog.Title className="line-clamp-2 text-base font-semibold">{title}</Dialog.Title>
              {description && <Dialog.Description className="text-sm text-zinc-500">{description}</Dialog.Description>}
            </div>
            <Dialog.Close className="icon-btn -mr-2" aria-label="Fechar">
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5">{children}</div>
          {footer && <footer className="flex items-center gap-2 border-t border-zinc-200 px-5 py-3 dark:border-zinc-800">{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export interface Question {
  title: string;
  message?: string;
  /** Label of the button that goes ahead. */
  confirm?: string;
  danger?: boolean;
  /** Several ways of going ahead, instead of one. */
  choices?: { value: string; label: string }[];
}

let pending: (Question & { resolve: (value: string | null) => void }) | null = null;
const listeners = new Set<() => void>();
const publish = (next: typeof pending) => {
  pending = next;
  listeners.forEach((l) => l());
};

/** The app's own confirm(): resolves to the chosen value ("ok" by default) or null. */
export const ask = (question: Question) =>
  new Promise<string | null>((resolve) => {
    pending?.resolve(null);
    publish({ ...question, resolve });
  });

export function ConfirmHost() {
  const question = useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => pending,
    () => null,
  );
  const answer = (value: string | null) => {
    question?.resolve(value);
    publish(null);
  };
  if (!question) return null;
  const choices = question.choices ?? [{ value: "ok", label: question.confirm ?? "Confirmar" }];
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && answer(null)}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-zinc-950/60" />
        <AlertDialog.Content
          {...(!question.message && { "aria-describedby": undefined })}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-2xl bg-white p-5 shadow-2xl dark:bg-zinc-900"
        >
          <div className="space-y-1">
            <AlertDialog.Title className="font-semibold">{question.title}</AlertDialog.Title>
            {question.message && <AlertDialog.Description className="text-sm text-zinc-500">{question.message}</AlertDialog.Description>}
          </div>
          <div className={cx("flex gap-2", question.choices ? "flex-col" : "justify-end")}>
            <AlertDialog.Cancel className="btn">Cancelar</AlertDialog.Cancel>
            {choices.map((c) => (
              <button key={c.value} type="button" className={question.danger ? "btn-danger" : "btn-primary"} onClick={() => answer(c.value)}>
                {c.label}
              </button>
            ))}
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

const menuBox = "z-50 min-w-44 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900";

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  checked?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

export function Menu({ trigger, items, side = "bottom", align = "end" }: { trigger: ReactNode; items: MenuItem[]; side?: "top" | "right" | "bottom"; align?: "start" | "end" }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side={side} align={align} sideOffset={6} className={menuBox}>
          {items.map(({ label, icon: Icon, checked, danger, onSelect }) => (
            <DropdownMenu.Item
              key={label}
              onSelect={onSelect}
              className={cx(
                "flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm outline-none data-highlighted:bg-zinc-100 dark:data-highlighted:bg-zinc-800",
                danger && "text-red-600",
                checked && "font-semibold text-violet-600 dark:text-violet-400",
              )}
            >
              {Icon && <Icon className="size-4" aria-hidden />}
              {label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function Pop({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} className={cx(menuBox, "w-64 space-y-3 p-3")}>
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Scrolls only sideways, inside the options: scrollIntoView would move the page too. */
const reveal = (el: HTMLElement | null) => {
  const box = el?.parentElement;
  if (!el || !box) return;
  const left = el.offsetLeft - box.offsetLeft;
  if (left < box.scrollLeft || left + el.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = left - (box.clientWidth - el.offsetWidth) / 2;
};

/** A few exclusive options side by side. */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: { value: T; label: string; icon?: LucideIcon }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full overflow-x-auto [scrollbar-width:none] rounded-lg bg-zinc-200/60 p-0.5 dark:bg-zinc-800/60">
      {options.map(({ value: v, label: text, icon: Icon }) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          ref={value === v ? reveal : undefined}
          className={cx(
            "flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium pointer-coarse:py-2 max-sm:py-2",
            value === v ? "bg-white shadow-sm dark:bg-zinc-950" : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100",
          )}
          onClick={() => onChange(v)}
        >
          {Icon && <Icon className="size-4" aria-hidden />}
          {text}
        </button>
      ))}
    </div>
  );
}

/** A part of a long form that stays folded until wanted, saying what it holds. */
export function Section({ icon: Icon, title, summary, open, children }: { icon: LucideIcon; title: string; summary?: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details className="group border-t border-zinc-200 dark:border-zinc-800" open={open}>
      <summary className="flex cursor-pointer list-none items-center gap-3 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <Icon className="size-4 shrink-0 text-zinc-500" aria-hidden />
        {title}
        <span className="min-w-0 flex-1 truncate text-right font-normal text-zinc-500">{summary}</span>
        <ChevronDown className="size-4 shrink-0 text-zinc-500 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-3 pb-4">{children}</div>
    </details>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-xs font-medium text-zinc-500">
      <span>{label}</span>
      <div className="text-sm font-normal text-zinc-900 dark:text-zinc-100">{children}</div>
    </label>
  );
}

const TONES = {
  info: "border-violet-200 bg-violet-50 dark:border-violet-900/60 dark:bg-violet-950/30",
  warning: "border-amber-200 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/30",
  error: "border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300",
};

export function Alert({ tone = "info", icon: Icon, children }: { tone?: keyof typeof TONES; icon?: LucideIcon; children: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", TONES[tone])}>
      {Icon && <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Empty({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <span className="grid size-10 place-items-center rounded-full bg-zinc-100 dark:bg-zinc-800">
        <Icon className="size-5 text-zinc-500" aria-hidden />
      </span>
      <p className="text-sm font-medium">{title}</p>
      {text && <p className="max-w-xs text-sm text-zinc-500">{text}</p>}
      {action}
    </div>
  );
}

export const Loading = () => (
  <div role="status" aria-label="Carregando" className="animate-pulse space-y-3">
    <div className="h-8 w-48 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
    <div className="h-32 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
    <div className="h-64 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
  </div>
);

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-center gap-3">
      <div className="mr-auto max-sm:w-full">
        <h1 className="text-2xl font-semibold tracking-tight first-letter:uppercase">{title}</h1>
        {subtitle && <p className="text-sm text-zinc-500 first-letter:uppercase">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}
