import { NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/api-errors";
import { requireUser } from "@/lib/auth";
import { listActuals, createActual } from "@/lib/services/tracker";

const createSchema = z.object({
  categoryId: z.number().int().positive(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be YYYY-MM"),
  amountCents: z.number().int().min(0),
  note: z.string().max(500).optional().nullable(),
});

export const GET = withErrorHandling(async () => {
  const user = await requireUser();
  const rows = await listActuals(user.id);
  return NextResponse.json({ actuals: rows });
});

export const POST = withErrorHandling(async (req: Request) => {
  const user = await requireUser();
  const body = await req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { categoryId, month, amountCents, note } = parsed.data;
  const row = await createActual(user.id, categoryId, month, amountCents, note);
  return NextResponse.json({ actual: row }, { status: 201 });
});
