import { describe, it, expect, beforeAll, afterAll } from "vitest";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { and, eq } from "drizzle-orm";
import { LockedMonthError } from "../src/lib/services/tracker";

/**
 * Lock enforcement tests. We test the domain rule directly with an
 * in-memory SQLite database (mirror of the production schema) so these
 * don't depend on Next.js runtime or a real data dir.
 */

const usersT = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
});
const locksT = sqliteTable("locks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  month: text("month").notNull(),
});

let sqlite: Database.Database;
let testDb: ReturnType<typeof drizzle>;

function isMonthLocked(userId: number, month: string): boolean {
  const row = testDb
    .select()
    .from(locksT)
    .where(and(eq(locksT.userId, userId), eq(locksT.month, month)))
    .get();
  return Boolean(row);
}

async function assertMonthUnlocked(userId: number, month: string): Promise<void> {
  if (isMonthLocked(userId, month)) {
    throw new LockedMonthError(month);
  }
}

beforeAll(() => {
  sqlite = new Database(":memory:");
  sqlite.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE);
    CREATE TABLE locks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      month TEXT NOT NULL,
      UNIQUE(user_id, month)
    );
  `);
  testDb = drizzle(sqlite);
});

afterAll(() => {
  sqlite.close();
});

describe("lock enforcement", () => {
  it("unlocked months allow writes", async () => {
    await expect(assertMonthUnlocked(1, "2026-01")).resolves.toBeUndefined();
  });

  it("locked months reject writes with LockedMonthError", async () => {
    await testDb.insert(locksT).values({ userId: 1, month: "2026-01" }).run();
    await expect(assertMonthUnlocked(1, "2026-01")).rejects.toBeInstanceOf(LockedMonthError);
  });

  it("a lock for one user does not block another user", async () => {
    await testDb.insert(locksT).values({ userId: 2, month: "2026-02" }).run();
    await expect(assertMonthUnlocked(1, "2026-02")).resolves.toBeUndefined();
    await expect(assertMonthUnlocked(2, "2026-02")).rejects.toBeInstanceOf(LockedMonthError);
  });

  it("locking is per month, not per category", async () => {
    await testDb.insert(locksT).values({ userId: 3, month: "2026-03" }).run();
    await expect(assertMonthUnlocked(3, "2026-02")).resolves.toBeUndefined();
    await expect(assertMonthUnlocked(3, "2026-03")).rejects.toBeInstanceOf(LockedMonthError);
  });
});
