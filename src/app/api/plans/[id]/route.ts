import { NextResponse } from "next/server";
import { withErrorHandling } from "@/lib/api-errors";
import { requireUser } from "@/lib/auth";
import { deletePlan } from "@/lib/services/tracker";

export const DELETE = withErrorHandling(async (
  _req: Request,
  ctx?: { params: Promise<Record<string, string>> },
) => {
  const user = await requireUser();
  const { id } = await ctx!.params;
  const planId = Number(id);
  if (!Number.isInteger(planId)) {
    return NextResponse.json({ error: "Invalid plan id." }, { status: 400 });
  }
  const result = await deletePlan(user.id, planId);
  return NextResponse.json(result);
});
