import { NextResponse } from "next/server";
import { and, gte, lte, eq } from "drizzle-orm";
import { withErrorHandling } from "@/lib/api-errors";
import { requireUser } from "@/lib/auth";
import { db, plans, actuals, categories } from "@/lib/db/schema";
import { buildReport } from "@/lib/domain/report";
import { assertMonth, compareMonths } from "@/lib/domain/months";

/**
 * GET /api/report/export?from=2026-01&to=2026-03
 * Downloads the report as CSV (stretch goal).
 */
export const GET = withErrorHandling(async (req: Request) => {
  const user = await requireUser();
  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  try {
    assertMonth(from);
    assertMonth(to);
  } catch {
    return NextResponse.json(
      { error: "Both 'from' and 'to' are required and must be YYYY-MM." },
      { status: 400 },
    );
  }
  if (compareMonths(from, to) > 0) {
    return NextResponse.json({ error: "'from' must not be after 'to'." }, { status: 400 });
  }

  const planRows = await db
    .select()
    .from(plans)
    .where(and(eq(plans.userId, user.id), gte(plans.month, from), lte(plans.month, to)))
    .all();
  const actualRows = await db
    .select()
    .from(actuals)
    .where(and(eq(actuals.userId, user.id), gte(actuals.month, from), lte(actuals.month, to)))
    .all();
  const catRows = await db.select().from(categories).where(eq(categories.userId, user.id)).all();
  const catNames = new Map(catRows.map((c) => [c.id, c.name]));

  const report = buildReport(
    from,
    to,
    planRows.map((p) => ({ month: p.month, categoryId: p.categoryId, amountCents: p.amountCents })),
    actualRows.map((a) => ({ month: a.month, categoryId: a.categoryId, amountCents: a.amountCents })),
    catNames,
  );

  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [
    "category,month,plan,actual,variance,variance_pct,has_actual",
  ];
  for (const r of report.rows) {
    lines.push(
      [
        esc(r.categoryName),
        esc(r.month),
        (r.planCents / 100).toFixed(2),
        (r.actualCents / 100).toFixed(2),
        (r.varianceCents / 100).toFixed(2),
        r.variancePct === null ? "N/A" : r.variancePct.toFixed(2),
        r.hasActual ? "yes" : "no",
      ].join(","),
    );
  }
  const csv = lines.join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="plan-vs-actual-${from}-${to}.csv"`,
    },
  });
});
