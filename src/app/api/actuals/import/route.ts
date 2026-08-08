import { NextResponse } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/api-errors";
import { requireUser } from "@/lib/auth";
import { listCategories, parseCsv, importActualsCsv } from "@/lib/services/tracker";

const importSchema = z.object({
  csv: z.string().min(1, "CSV content is required."),
});

/**
 * POST /api/actuals/import
 * Body: { csv: "month,category,amount\n2026-01,Marketing,4800\n..." }
 * The header row is optional and skipped if present. Validation is
 * per-row: invalid rows are reported, valid rows are inserted.
 */
export const POST = withErrorHandling(async (req: Request) => {
  const user = await requireUser();
  const body = await req.json().catch(() => ({}));
  const parsed = importSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const lines = parsed.data.csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  // Skip a header line if present
  const first = lines[0] ?? "";
  const headerRe = /^month\s*,\s*categor/i;
  const bodyLines = headerRe.test(first) ? lines.slice(1) : lines;

  const rows = parseCsv(bodyLines.join("\n"));

  const cats = await listCategories(user.id);
  const categoryByName = new Map<string, number>();
  for (const c of cats) categoryByName.set(c.name, c.id);

  const result = await importActualsCsv(user.id, rows, categoryByName);
  return NextResponse.json(result, { status: result.errors.length ? 200 : 201 });
});
