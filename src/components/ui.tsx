import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  const variantClass = {
    primary: "btn-clay-primary",
    secondary: "btn-clay-secondary",
    ghost: "btn-clay-ghost",
    danger: "btn-clay-danger",
  }[variant];
  return (
    <button
      className={cn("btn-clay px-4 py-2 text-sm", variantClass, className)}
      {...props}
    />
  );
}

export function Card({
  className,
  children,
  flat,
}: {
  className?: string;
  children: React.ReactNode;
  flat?: boolean;
}) {
  return (
    <div className={cn(flat ? "clay-card-flat" : "clay-card", className)}>{children}</div>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("input-clay", className)} {...props} />;
}

export function Select({
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn("input-clay appearance-none", className)} {...props} />
  );
}

export function Chip({
  tone = "neutral",
  children,
}: {
  tone?: "pos" | "neg" | "neutral" | "lock";
  children: React.ReactNode;
}) {
  const toneClass = {
    pos: "chip-pos",
    neg: "chip-neg",
    neutral: "chip-neutral",
    lock: "chip-lock",
  }[tone];
  return <span className={cn("chip", toneClass)}>{children}</span>;
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent",
        className,
      )}
    />
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="py-14 text-center">
      <Inbox className="mx-auto mb-3 h-10 w-10 text-clay-300" strokeWidth={1.75} />
      <p className="font-extrabold text-clay-700">{title}</p>
      {hint && <p className="mt-1 text-sm font-semibold text-clay-500">{hint}</p>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-rose-300/50 bg-rose-100 px-4 py-3 text-sm font-bold text-rose-700 shadow-[0_2px_0_rgba(185,94,75,0.25)]">
      {message}
    </div>
  );
}

export function SuccessBanner({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-sage-300/60 bg-sage-100 px-4 py-3 text-sm font-bold text-sage-700 shadow-[0_2px_0_rgba(127,164,104,0.3)]">
      {message}
    </div>
  );
}
