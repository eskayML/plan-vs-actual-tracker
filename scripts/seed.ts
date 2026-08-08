/**
 * Seed script: creates a demo user + the assessment's sample data.
 *
 * Run with: npx tsx scripts/seed.ts
 * Env: SEED_EMAIL, SEED_PASSWORD (optional, defaults below)
 *
 * Sample data from the assignment:
 *   Month      Category   Plan    Actual
 *   2026-01    Marketing  5,000   4,800
 *   2026-01    Payroll    20,000  20,500
 *   2026-02    Marketing  5,000   (none)
 *   2026-02    Payroll    20,000  19,800
 *
 * Missing actual for 2026-02 Marketing is intentionally omitted so the
 * report demonstrates the "missing actual treated as 0" behavior.
 */
import { db, users, categories, plans, actuals, closeDb } from "../src/lib/db/schema";
import { eq } from "drizzle-orm";

async function main() {
  const email = (process.env.SEED_EMAIL ?? "demo@example.com").toLowerCase().trim();
  const password = process.env.SEED_PASSWORD ?? "demo1234";

  // Clean any existing demo user (idempotent-ish reruns)
  const existing = await db.select().from(users).where(eq(users.email, email)).get();
  if (existing) {
    console.log(`Demo user ${email} already exists — skipping.`);
    return;
  }

  const bcrypt = (await import("bcryptjs")).default;
  const passwordHash = await bcrypt.hash(password, 12);

  const [user] = await db
    .insert(users)
    .values({ email, passwordHash })
    .returning();

  const [marketing, payroll] = await db
    .insert(categories)
    .values([
      { userId: user.id, name: "Marketing" },
      { userId: user.id, name: "Payroll" },
    ])
    .returning();

  await db.insert(plans).values([
    { userId: user.id, categoryId: marketing.id, month: "2026-01", amountCents: 500_000 },
    { userId: user.id, categoryId: payroll.id, month: "2026-01", amountCents: 2_000_000 },
    { userId: user.id, categoryId: marketing.id, month: "2026-02", amountCents: 500_000 },
    { userId: user.id, categoryId: payroll.id, month: "2026-02", amountCents: 2_000_000 },
  ]);

  await db.insert(actuals).values([
    { userId: user.id, categoryId: marketing.id, month: "2026-01", amountCents: 480_000, note: "Facebook ads + Google ads" },
    { userId: user.id, categoryId: payroll.id, month: "2026-01", amountCents: 2_050_000, note: "Salaries incl. overtime" },
    // 2026-02 Marketing intentionally omitted (missing actual demo)
    { userId: user.id, categoryId: payroll.id, month: "2026-02", amountCents: 1_980_000, note: "Salaries" },
  ]);

  console.log("Seeded demo user:");
  console.log(`  Email:    ${email}`);
  console.log(`  Password: ${password}`);
  console.log("  Categories: Marketing, Payroll");
  console.log("  Plans:    2026-01 + 2026-02 for both categories");
  console.log("  Actuals:  3 entries (2026-02 Marketing intentionally missing)");
  console.log("  Locked:   none — lock 2026-01 from the UI to test read-only behavior");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => {
    closeDb();
  });
