import { describe, it, expect } from "vitest";
import { parseCsv, type ImportRow } from "../src/lib/services/tracker";

describe("CSV parsing", () => {
  it("parses the assignment's sample CSV", () => {
    const rows = parseCsv(
      "month,category,amount\n2026-01,Marketing,4800\n2026-01,Payroll,20500\n2026-02,Payroll,19800",
    );
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ month: "2026-01", category: "Marketing", amount: 4800 });
    expect(rows[2]).toMatchObject({ month: "2026-02", category: "Payroll", amount: 19800 });
  });

  it("handles quoted notes with commas", () => {
    const rows = parseCsv('2026-01,Marketing,4800,"Facebook ads, boosted"');
    expect(rows[0].note).toBe("Facebook ads, boosted");
  });

  it("ignores blank lines", () => {
    const rows = parseCsv("2026-01,Marketing,100\n\n2026-02,Payroll,200\n");
    expect(rows).toHaveLength(2);
  });

  it("throws on a row with missing columns", () => {
    expect(() => parseCsv("2026-01,Marketing")).toThrow(/expected at least/);
  });

  it("strips currency symbols from amounts", () => {
    // an amount with a comma must be quoted in CSV
    const rows = parseCsv('2026-01,Marketing,"$4,800"');
    expect(rows[0].amount).toBe(4800);
  });
});
