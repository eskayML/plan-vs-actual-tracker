import { NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/api-errors";
import { requireUser } from "@/lib/auth";
import { listCategories, createCategory } from "@/lib/services/tracker";

const createSchema = z.object({
  name: z.string().min(1, "Category name is required.").max(60),
});

export const GET = withErrorHandling(async () => {
  const user = await requireUser();
  const rows = await listCategories(user.id);
  return NextResponse.json({ categories: rows });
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
  const row = await createCategory(user.id, parsed.data.name);
  return NextResponse.json({ category: row }, { status: 201 });
});
