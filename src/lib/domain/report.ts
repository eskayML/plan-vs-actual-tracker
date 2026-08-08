import { monthRange } from "./months";

/**
 * Report aggregation + variance math.
 *
 * All money is integer cents. Missing actuals are TREATED AS ZERO for the
 * math (documented choice in README) — a row with no actual entries shows
 * Actual 0 and variance -100% (or -plan). The UI additionally marks cells
 * with no logged actuals so "no data" is distinguishable from "spent 0".
 *
 * Variance % edge cases (documented):
 * - plan = 0 and actual = 0 -> variancePct is null ("N/A")
 * - plan = 0 and actual != 0 -> variancePct is null ("N/A"), variance is shown
 * - plan != 0 -> (actual - plan) / plan * 100
 */

export type MonthKey = string; // 'YYYY-MM'

export interface ReportRow {
  categoryId: number;
  categoryName: string;
  month: MonthKey;
  planCents: number;
  actualCents: number;
  hasActual: boolean; // false = no actual entries logged (treated as 0)
  varianceCents: number; // actual - plan
  variancePct: number | null; // null = N/A (plan was 0)
}

export interface CategoryTotals {
  categoryId: number;
  categoryName: string;
  planCents: number;
  actualCents: number;
  varianceCents: number;
  variancePct: number | null;
}

export interface Report {
  from: MonthKey;
  to: MonthKey;
  months: MonthKey[];
  rows: ReportRow[];
  byCategory: CategoryTotals[];
  totalPlanCents: number;
  totalActualCents: number;
  totalVarianceCents: number;
  /** Monthly net variance series for charting. */
  monthlyNet: { month: MonthKey; planCents: number; actualCents: number; varianceCents: number }[];
}

export interface PlanEntry {
  month: MonthKey;
  categoryId: number;
  amountCents: number;
}

export interface ActualEntry {
  month: MonthKey;
  categoryId: number;
  amountCents: number;
}

export function computeVariancePct(planCents: number, actualCents: number): number | null {
  if (planCents === 0) return null; // N/A — documented
  return ((actualCents - planCents) / planCents) * 100;
}

/**
 * Build a full report from raw rows.
 * `plans` and `actuals` are already scoped to the user and month range.
 */
export function buildReport(
  from: MonthKey,
  to: MonthKey,
  plans: PlanEntry[],
  actuals: ActualEntry[],
  categoryNames: Map<number, string>,
): Report {
  const months = monthRangeSafe(from, to);

  // index actuals by category+month (summed)
  const actualByCatMonth = new Map<string, { cents: number; count: number }>();
  for (const a of actuals) {
    const key = `${a.categoryId}|${a.month}`;
    const cur = actualByCatMonth.get(key) ?? { cents: 0, count: 0 };
    cur.cents += a.amountCents;
    cur.count += 1;
    actualByCatMonth.set(key, cur);
  }

  const planByCatMonth = new Map<string, number>();
  for (const p of plans) {
    planByCatMonth.set(`${p.categoryId}|${p.month}`, p.amountCents);
  }

  const categoryIds = new Set<number>();
  for (const p of plans) categoryIds.add(p.categoryId);
  for (const a of actuals) categoryIds.add(a.categoryId);

  const rows: ReportRow[] = [];
  const byCatAcc = new Map<number, { name: string; plan: number; actual: number }>();

  for (const catId of categoryIds) {
    const name = categoryNames.get(catId) ?? `Category #${catId}`;
    byCatAcc.set(catId, { name, plan: 0, actual: 0 });
  }

  for (const catId of categoryIds) {
    for (const month of months) {
      const planCents = planByCatMonth.get(`${catId}|${month}`) ?? 0;
      const actualBucket = actualByCatMonth.get(`${catId}|${month}`);
      const actualCents = actualBucket?.cents ?? 0;
      const hasActual = (actualBucket?.count ?? 0) > 0;

      const acc = byCatAcc.get(catId)!;
      acc.plan += planCents;
      acc.actual += actualCents;

      rows.push({
        categoryId: catId,
        categoryName: byCatAcc.get(catId)!.name,
        month,
        planCents,
        actualCents,
        hasActual,
        varianceCents: actualCents - planCents,
        variancePct: computeVariancePct(planCents, actualCents),
      });
    }
  }

  // Stable ordering: category name asc, month asc
  rows.sort((a, b) =>
    a.categoryName.localeCompare(b.categoryName) || a.month.localeCompare(b.month),
  );

  const byCategory: CategoryTotals[] = [...byCatAcc.entries()].map(([catId, v]) => ({
    categoryId: catId,
    categoryName: v.name,
    planCents: v.plan,
    actualCents: v.actual,
    varianceCents: v.actual - v.plan,
    variancePct: computeVariancePct(v.plan, v.actual),
  })).sort((a, b) => a.categoryName.localeCompare(b.categoryName));

  const monthlyNet = months.map((month) => {
    let planCents = 0;
    let actualCents = 0;
    for (const r of rows) {
      if (r.month !== month) continue;
      planCents += r.planCents;
      actualCents += r.actualCents;
    }
    return {
      month,
      planCents,
      actualCents,
      varianceCents: actualCents - planCents,
    };
  });

  const totalPlanCents = byCategory.reduce((s, c) => s + c.planCents, 0);
  const totalActualCents = byCategory.reduce((s, c) => s + c.actualCents, 0);

  return {
    from,
    to,
    months,
    rows,
    byCategory,
    totalPlanCents,
    totalActualCents,
    totalVarianceCents: totalActualCents - totalPlanCents,
    monthlyNet,
  };
}

function monthRangeSafe(from: MonthKey, to: MonthKey): MonthKey[] {
  return monthRange(from, to);
}
