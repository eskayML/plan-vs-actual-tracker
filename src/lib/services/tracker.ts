import { and, eq } from "drizzle-orm";
import { db, categories, plans, actuals, locks } from "@/lib/db/schema";
import { assertMonth, isValidMonth } from "@/lib/domain/months";

/**
 * Lock enforcement. Locking granularity: MONTH.
 * A locked month makes ALL plans and actuals in that month read-only.
 * The check lives in the service layer so it applies to every write path
 * (REST API, CSV import, future endpoints) — not just hidden UI buttons.
 */

export class LockedMonthError extends Error {
  constructor(public month: string) {
    super(`Month ${month} is locked and cannot be modified.`);
    this.name = "LockedMonthError";
  }
}

export async function isMonthLocked(userId: number, month: string): Promise<boolean> {
  assertMonth(month);
  const row = await db
    .select()
    .from(locks)
    .where(and(eq(locks.userId, userId), eq(locks.month, month)))
    .get();
  return Boolean(row);
}

/** Throws LockedMonthError if the month is locked. Call at the top of every write. */
export async function assertMonthUnlocked(userId: number, month: string): Promise<void> {
  if (await isMonthLocked(userId, month)) {
    throw new LockedMonthError(month);
  }
}

export async function lockMonth(userId: number, month: string) {
  assertMonth(month);
  const exists = await isMonthLocked(userId, month);
  if (exists) return { month, locked: true };
  await db.insert(locks).values({ userId, month }).run();
  return { month, locked: true };
}

export async function unlockMonth(userId: number, month: string) {
  assertMonth(month);
  await db.delete(locks).where(and(eq(locks.userId, userId), eq(locks.month, month))).run();
  return { month, locked: false };
}

export async function listLocks(userId: number): Promise<string[]> {
  const rows = await db.select().from(locks).where(eq(locks.userId, userId)).all();
  return rows.map((r) => r.month).sort();
}

/* ----------------------------- Categories ---------------------------- */

export async function listCategories(userId: number) {
  return db
    .select()
    .from(categories)
    .where(eq(categories.userId, userId))
    .orderBy(categories.name)
    .all();
}

export async function createCategory(userId: number, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Category name is required.");
  const existing = await db
    .select()
    .from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.name, trimmed)))
    .get();
  if (existing) throw new Error("A category with this name already exists.");
  const [row] = await db.insert(categories).values({ userId, name: trimmed }).returning();
  return row;
}

/** Delete a category and cascade its plans/actuals. Fails if any month is locked. */
export async function deleteCategory(userId: number, categoryId: number) {
  const cat = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
    .get();
  if (!cat) throw new Error("Category not found.");
  const affected = await db
    .select({ month: plans.month })
    .from(plans)
    .where(and(eq(plans.categoryId, categoryId), eq(plans.userId, userId)))
    .all();
  for (const { month } of affected) {
    await assertMonthUnlocked(userId, month);
  }
  const actualMonths = await db
    .select({ month: actuals.month })
    .from(actuals)
    .where(and(eq(actuals.categoryId, categoryId), eq(actuals.userId, userId)))
    .all();
  for (const { month } of actualMonths) {
    await assertMonthUnlocked(userId, month);
  }
  await db.delete(categories).where(eq(categories.id, categoryId)).run();
  return { deleted: true };
}

/* -------------------------------- Plans ------------------------------ */

export async function listPlans(userId: number) {
  return db
    .select()
    .from(plans)
    .where(eq(plans.userId, userId))
    .orderBy(plans.month, plans.categoryId)
    .all();
}

export async function upsertPlan(userId: number, categoryId: number, month: string, amountCents: number) {
  assertMonth(month);
  if (!Number.isFinite(amountCents) || amountCents < 0) {
    throw new Error("Plan amount must be a non-negative number.");
  }
  // Category must belong to this user
  const cat = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
    .get();
  if (!cat) throw new Error("Category not found.");
  await assertMonthUnlocked(userId, month);

  const existing = await db
    .select()
    .from(plans)
    .where(and(eq(plans.userId, userId), eq(plans.categoryId, categoryId), eq(plans.month, month)))
    .get();
  if (existing) {
    const [row] = await db
      .update(plans)
      .set({ amountCents, updatedAt: new Date().toISOString() })
      .where(eq(plans.id, existing.id))
      .returning();
    return row;
  }
  const [row] = await db.insert(plans).values({ userId, categoryId, month, amountCents }).returning();
  return row;
}

export async function deletePlan(userId: number, planId: number) {
  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, userId)))
    .get();
  if (!plan) throw new Error("Plan not found.");
  await assertMonthUnlocked(userId, plan.month);
  await db.delete(plans).where(eq(plans.id, planId)).run();
  return { deleted: true };
}

/* ------------------------------- Actuals ----------------------------- */

export async function listActuals(userId: number) {
  return db
    .select()
    .from(actuals)
    .where(eq(actuals.userId, userId))
    .orderBy(actuals.month, actuals.id)
    .all();
}

export async function createActual(
  userId: number,
  categoryId: number,
  month: string,
  amountCents: number,
  note?: string | null,
) {
  assertMonth(month);
  if (!Number.isFinite(amountCents) || amountCents < 0) {
    throw new Error("Actual amount must be a non-negative number.");
  }
  const cat = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, userId)))
    .get();
  if (!cat) throw new Error("Category not found.");
  await assertMonthUnlocked(userId, month);
  const [row] = await db
    .insert(actuals)
    .values({ userId, categoryId, month, amountCents, note: note?.trim() || null })
    .returning();
  return row;
}

export async function deleteActual(userId: number, actualId: number) {
  const actual = await db
    .select()
    .from(actuals)
    .where(and(eq(actuals.id, actualId), eq(actuals.userId, userId)))
    .get();
  if (!actual) throw new Error("Actual not found.");
  await assertMonthUnlocked(userId, actual.month);
  await db.delete(actuals).where(eq(actuals.id, actualId)).run();
  return { deleted: true };
}

/* ------------------------------ CSV import --------------------------- */

export interface ImportRow {
  month: string;
  category: string;
  amount: number; // dollars, parsed from CSV
  note?: string;
}

export interface ImportResult {
  inserted: number;
  skipped: number;
  errors: { row: number; message: string }[];
}

/**
 * Parse and validate CSV lines: month,category,amount[,note]
 * A header row (month,category,...) is skipped if present.
 * Rejects rows with invalid month format or unknown category; keeps going.
 */
export function parseCsv(text: string): ImportRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const rows: ImportRow[] = [];
  lines.forEach((line, i) => {
    if (i === 0 && /^month\s*,\s*categor/i.test(line)) {
      return; // header
    }
    // naive CSV split that handles simple quoted notes
    const parts = splitCsvLine(line);
    if (parts.length < 3) {
      throw new Error(`Line ${i + 1}: expected at least month,category,amount`);
    }
    const [month, category, amountStr, ...rest] = parts;
    rows.push({
      month: month.trim(),
      category: category.trim(),
      amount: Number(amountStr.replace(/[$,\s]/g, "")),
      note: rest.join(",").trim() || undefined,
    });
  });
  return rows;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export async function importActualsCsv(
  userId: number,
  rows: ImportRow[],
  categoryByName: Map<string, number>,
): Promise<ImportResult> {
  const result: ImportResult = { inserted: 0, skipped: 0, errors: [] };
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const lineNo = i + 2; // 1-based, accounting for header (caller passes body rows)
    try {
      if (!isValidMonth(r.month)) {
        throw new Error(`Invalid month "${r.month}" (expected YYYY-MM)`);
      }
      const categoryId = categoryByName.get(r.category);
      if (!categoryId) {
        throw new Error(`Unknown category "${r.category}"`);
      }
      if (!Number.isFinite(r.amount) || r.amount < 0) {
        throw new Error(`Invalid amount "${r.amount}"`);
      }
      await createActual(userId, categoryId, r.month, Math.round(r.amount * 100), r.note);
      result.inserted++;
    } catch (e) {
      result.errors.push({
        row: lineNo,
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }
  result.skipped = result.errors.length;
  return result;
}
