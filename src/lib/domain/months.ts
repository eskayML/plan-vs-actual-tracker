/**
 * Month helpers. Months are 'YYYY-MM' strings everywhere (stored, API, UI).
 */

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isValidMonth(m: string): boolean {
  return MONTH_RE.test(m);
}

export function assertMonth(m: string): void {
  if (!isValidMonth(m)) {
    throw new Error(`Invalid month "${m}" — expected YYYY-MM`);
  }
}

/** '2026-01' -> '2026-02' */
export function addMonths(m: string, n: number): string {
  assertMonth(m);
  const [y, mo] = m.split("-").map(Number);
  const total = y * 12 + (mo - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

/** Compare two 'YYYY-MM' strings. Returns -1, 0, 1. */
export function compareMonths(a: string, b: string): number {
  assertMonth(a);
  assertMonth(b);
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Inclusive list of months from `from` to `to` (both 'YYYY-MM'). */
export function monthRange(from: string, to: string): string[] {
  assertMonth(from);
  assertMonth(to);
  if (compareMonths(from, to) > 0) return [];
  const out: string[] = [];
  let cur = from;
  while (compareMonths(cur, to) <= 0) {
    out.push(cur);
    cur = addMonths(cur, 1);
  }
  return out;
}

/** Current month as 'YYYY-MM' in UTC (app uses UTC for determinism). */
export function currentMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Current year as a number (UTC). Used for default year ranges in the UI. */
export function currentYear(): number {
  return new Date().getUTCFullYear();
}

/** Format cents as a currency string. Negative shows a minus sign. */
export function formatCents(cents: number, currency = "$"): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${sign}${currency}${dollars.toLocaleString("en-US")}${rem ? `.${String(rem).padStart(2, "0")}` : ""}`;
}

export function parseCurrencyToCents(input: string): number {
  const cleaned = input.replace(/[$,\s]/g, "");
  const n = Number(cleaned);
  if (!Number.isFinite(n)) throw new Error(`Invalid amount "${input}"`);
  return Math.round(n * 100);
}
