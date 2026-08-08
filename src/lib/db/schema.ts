import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * SQLite database setup.
 *
 * - Money is stored as INTEGER cents (no floats — never trust floats for money).
 * - All amounts are denominated in the user's chosen currency (USD by default);
 *   the app displays them with a configurable currency symbol.
 * - WAL mode for concurrent reads; foreign keys enforced.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// src/lib/db/schema.ts -> ../../../data = <project>/data
const dataDir = path.resolve(__dirname, "../../../data");
// Docker/production sets DATA_DIR explicitly (e.g. /app/data, a mounted volume).
// We do NOT fall back to /app/data implicitly — during `next build`,
// NODE_ENV==="production" but the build sandbox has no /app volume, so an
// implicit fallback would crash page-data collection.
const dbPath =
  process.env.DATABASE_PATH ??
  (process.env.DATA_DIR
    ? path.join(process.env.DATA_DIR, "app.db")
    : path.join(dataDir, "app.db"));

if (!fs.existsSync(path.dirname(dbPath))) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}

const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite);

/* ------------------------------------------------------------------ */
/* Schema                                                              */
/* ------------------------------------------------------------------ */

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
});

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
});

/**
 * A monthly target (plan) per category.
 * month is stored as 'YYYY-MM'. Unique per (user, category, month).
 */
export const plans = sqliteTable("plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "cascade" }),
  month: text("month").notNull(), // 'YYYY-MM'
  amountCents: integer("amount_cents").notNull(),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
});

/**
 * One logged actual spend entry. Multiple entries may exist for the same
 * (category, month); the report sums them. month is 'YYYY-MM'.
 */
export const actuals = sqliteTable("actuals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "cascade" }),
  month: text("month").notNull(), // 'YYYY-MM'
  amountCents: integer("amount_cents").notNull(),
  note: text("note"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
});

/**
 * A locked month. Locking granularity: MONTH (documented choice — see README).
 * When a month is locked, plans and actuals for that month are read-only and
 * the API rejects writes with a 409.
 */
export const locks = sqliteTable("locks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  month: text("month").notNull(), // 'YYYY-MM'
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
});

/**
 * Auth sessions. Opaque random token, stored hashed (sha256) so a DB leak
 * does not expose usable session tokens. Expiry is enforced on read.
 */
export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
});

export type User = typeof users.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Plan = typeof plans.$inferSelect;
export type Actual = typeof actuals.$inferSelect;
export type Lock = typeof locks.$inferSelect;
export type Session = typeof sessions.$inferSelect;

export const schema = { users, categories, plans, actuals, locks, sessions };

/* ------------------------------------------------------------------ */
/* Table + index bootstrap                                             */
/*                                                                     */
/* Drizzle doesn't auto-create tables — we run idempotent DDL at       */
/* import so the app is self-contained: first boot creates everything. */
/* (Kept as plain SQL rather than a migration framework so the app     */
/* deploys anywhere with zero migration steps.)                        */
/* ------------------------------------------------------------------ */

db.run(sql`CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.run(sql`CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.run(sql`CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.run(sql`CREATE TABLE IF NOT EXISTS actuals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.run(sql`CREATE TABLE IF NOT EXISTS locks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.run(sql`CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);

// Plans: one target per (user, category, month)
db.run(sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_plans_unique
  ON plans (user_id, category_id, month)`);
// Locks: one lock row per (user, month)
db.run(sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_locks_unique
  ON locks (user_id, month)`);
// Categories: unique name per user (case-insensitive via lowercase column usage in app)
db.run(sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_unique
  ON categories (user_id, name)`);
// Report queries filter by (user_id, month range) — composite indexes keep them fast
db.run(sql`CREATE INDEX IF NOT EXISTS idx_plans_user_month ON plans (user_id, month)`);
db.run(sql`CREATE INDEX IF NOT EXISTS idx_actuals_user_month ON actuals (user_id, month)`);
db.run(sql`CREATE INDEX IF NOT EXISTS idx_actuals_category_month ON actuals (category_id, month)`);

export function closeDb() {
  sqlite.close();
}
