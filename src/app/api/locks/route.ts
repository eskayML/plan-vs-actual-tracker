import { NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/api-errors";
import { requireUser } from "@/lib/auth";
import { listLocks, lockMonth, unlockMonth } from "@/lib/services/tracker";

const monthSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be YYYY-MM"),
});

export const GET = withErrorHandling(async () => {
  const user = await requireUser();
  const months = await listLocks(user.id);
  return NextResponse.json({ lockedMonths: months });
});

export const POST = withErrorHandling(async (req: Request) => {
  const user = await requireUser();
  const body = await req.json().catch(() => ({}));
  const parsed = monthSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const result = await lockMonth(user.id, parsed.data.month);
  return NextResponse.json(result, { status: 201 });
});

export const DELETE = withErrorHandling(async (req: Request) => {
  const user = await requireUser();
  const body = await req.json().catch(() => ({}));
  const parsed = monthSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const result = await unlockMonth(user.id, parsed.data.month);
  return NextResponse.json(result);
});
