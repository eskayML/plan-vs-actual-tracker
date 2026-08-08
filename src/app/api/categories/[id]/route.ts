import { NextResponse } from "next/server";
import { withErrorHandling } from "@/lib/api-errors";
import { requireUser } from "@/lib/auth";
import { deleteCategory } from "@/lib/services/tracker";

export const DELETE = withErrorHandling(async (
  _req: Request,
  ctx?: { params: Promise<Record<string, string>> },
) => {
  const user = await requireUser();
  const { id } = await ctx!.params;
  const categoryId = Number(id);
  if (!Number.isInteger(categoryId)) {
    return NextResponse.json({ error: "Invalid category id." }, { status: 400 });
  }
  const result = await deleteCategory(user.id, categoryId);
  return NextResponse.json(result);
});
