import { eq, lt } from "drizzle-orm";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { db, users, schema } from "@/lib/db/schema";

const SESSION_COOKIE = "pvat_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface SessionUser {
  id: number;
  email: string;
}

export class AuthError extends Error {
  constructor(message: string, public status = 401) {
    super(message);
  }
}

/* Sessions table (extends the schema module so schema.ts stays the source of truth) */
export const sessions = schema.sessions;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createUser(email: string, password: string): Promise<SessionUser> {
  const existing = await db.select().from(users).where(eq(users.email, email)).get();
  if (existing) {
    throw new AuthError("An account with this email already exists.", 409);
  }
  const passwordHash = await hashPassword(password);
  const [row] = await db
    .insert(users)
    .values({ email: email.toLowerCase().trim(), passwordHash })
    .returning();
  return { id: row.id, email: row.email };
}

export async function authenticate(email: string, password: string): Promise<SessionUser> {
  const user = await db.select().from(users).where(eq(users.email, email.toLowerCase().trim())).get();
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new AuthError("Invalid email or password.", 401);
  }
  return { id: user.id, email: user.email };
}

function tokenHash(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: number): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await db.insert(schema.sessions).values({
    userId,
    tokenHash: tokenHash(token),
    expiresAt,
  });
  return token;
}

export async function destroySession(token: string): Promise<void> {
  await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, tokenHash(token))).run();
}

export async function deleteExpiredSessions(): Promise<void> {
  const now = new Date().toISOString();
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, now)).run();
}

export async function validateToken(token: string): Promise<SessionUser | null> {
  const row = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.tokenHash, tokenHash(token)))
    .get();
  if (!row) return null;
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, row.id)).run();
    return null;
  }
  const user = await db.select().from(users).where(eq(users.id, row.userId)).get();
  if (!user) return null;
  return { id: user.id, email: user.email };
}

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}

/** Resolve the current user from the session cookie; null if not logged in. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = await getSessionToken();
  if (!token) return null;
  return validateToken(token);
}

/** Same as getCurrentUser but throws 401 — use inside protected routes. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Not authenticated.", 401);
  return user;
}

export async function setSessionCookie(token: string, secure?: boolean): Promise<void> {
  const store = await cookies();
  // Secure flag must reflect the ACTUAL connection (https behind proxy vs
  // plain http localhost). Default keeps the old production behavior.
  const useSecure = secure ?? process.env.NODE_ENV === "production";
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: useSecure,
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

/** True when the request arrived over HTTPS (handles proxy termination). */
export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE;
