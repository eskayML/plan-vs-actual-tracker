import { NextResponse } from "next/server";
import { AuthError } from "@/lib/auth";
import { LockedMonthError } from "@/lib/services/tracker";

/**
 * Wrap a route handler with consistent error mapping:
 * - AuthError -> 401/409 with { error }
 * - LockedMonthError -> 409 with a clear lock message
 * - ZodError -> 400 with field details
 * - Error -> 400 (domain validation) — unexpected errors rethrow for Next default
 */
export function withErrorHandling(
  handler: (req: Request, ctx?: { params: Promise<Record<string, string>> }) => Promise<Response>,
) {
  return async (req: Request, ctx?: { params: Promise<Record<string, string>> }) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof AuthError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      if (err instanceof LockedMonthError) {
        return NextResponse.json(
          { error: err.message, code: "MONTH_LOCKED", month: err.month },
          { status: 409 },
        );
      }
      if (err instanceof Error && "issues" in err) {
        const issues = (err as unknown as { issues: unknown }).issues;
        return NextResponse.json({ error: "Validation failed", issues }, { status: 400 });
      }
      if (err instanceof Error && err.message) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      throw err;
    }
  };
}
