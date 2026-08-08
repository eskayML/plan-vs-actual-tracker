import { NextResponse } from "next/server";
import { withErrorHandling } from "@/lib/api-errors";
import { requireUser } from "@/lib/auth";
import { deleteActual } from "@/lib/services/tracker";

export const DELETE = withErrorHandling(async (
  _req: Request,
  ctx?: { params: Promise<Record<string, string>> },
) => {
  const user = await requireUser();
  const { id } = await ctx!.params;
  const actualId = Number(id);
  if (!Number.isInteger(actualId)) {
    return NextResponse.json({ error: "Invalid actual id." }, { status: 400 });
  }
  const result = await deleteActual(user.id, actualId);
  return NextResponse.json(result);
});
