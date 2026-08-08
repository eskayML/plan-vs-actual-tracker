import { NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/api-errors";
import { requireUser } from "@/lib/auth";
import { listPlans, upsertPlan } from "@/lib/services/tracker";

const upsertSchema = z.object({
  categoryId: z.number().int().positive(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be YYYY-MM"),
  amountCents: z.number().int().min(0),
});

export const GET = withErrorHandling(async () => {
  const user = await requireUser();
  const rows = await listPlans(user.id);
  return NextResponse.json({ plans: rows });
});

export const POST = withErrorHandling(async (req: Request) => {
  const user = await requireUser();
  const body = await req.json().catch(() => ({}));
  const parsed = upsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { categoryId, month, amountCents } = parsed.data;
  const row = await upsertPlan(user.id, categoryId, month, amountCents);
  return NextResponse.json({ plan: row }, { status: 201 });
});
