/* Quick verification of report math against the assignment's expected output. */
import { db, plans, actuals, categories } from "../src/lib/db/schema";
import { eq } from "drizzle-orm";
import { buildReport } from "../src/lib/domain/report";

async function main() {
  const cats = await db.select().from(categories).all();
  const uid = cats[0].userId;
  const planRows = await db.select().from(plans).where(eq(plans.userId, uid)).all();
  const actualRows = await db.select().from(actuals).where(eq(actuals.userId, uid)).all();
  const myCats = await db.select().from(categories).where(eq(categories.userId, uid)).all();
  const r = buildReport(
    "2026-01",
    "2026-02",
    planRows.map((p) => ({ month: p.month, categoryId: p.categoryId, amountCents: p.amountCents })),
    actualRows.map((a) => ({ month: a.month, categoryId: a.categoryId, amountCents: a.amountCents })),
    new Map(myCats.map((c) => [c.id, c.name])),
  );
  for (const row of r.rows) {
    console.log(
      `${row.categoryName.padEnd(10)} ${row.month} plan=${row.planCents / 100} actual=${row.actualCents / 100} var=${row.varianceCents / 100} pct=${row.variancePct?.toFixed(2) ?? "N/A"} hasActual=${row.hasActual}`,
    );
  }
  console.log("TOTAL var:", r.totalVarianceCents / 100);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
