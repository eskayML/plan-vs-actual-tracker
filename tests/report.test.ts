import { describe, it, expect } from "vitest";
import {
  computeVariancePct,
  buildReport,
  type ReportRow,
} from "../src/lib/domain/report";
import { monthRange, addMonths, isValidMonth, formatCents, parseCurrencyToCents } from "../src/lib/domain/months";

describe("variance percentage", () => {
  it("computes normal variance pct", () => {
    expect(computeVariancePct(500_000, 480_000)).toBeCloseTo(-4.0);
    expect(computeVariancePct(2_000_000, 2_050_000)).toBeCloseTo(2.5);
  });

  it("returns null (N/A) when plan is zero — even if actual is nonzero", () => {
    expect(computeVariancePct(0, 0)).toBeNull();
    expect(computeVariancePct(0, 100_00)).toBeNull();
  });

  it("handles actual of zero with a plan", () => {
    expect(computeVariancePct(500_000, 0)).toBeCloseTo(-100.0);
  });
});

describe("buildReport aggregation", () => {
  const cats = new Map<number, string>([
    [1, "Marketing"],
    [2, "Payroll"],
  ]);

  it("produces the assignment's sample numbers (missing actual treated as 0)", () => {
    const r = buildReport(
      "2026-01",
      "2026-02",
      [
        { month: "2026-01", categoryId: 1, amountCents: 500_000 },
        { month: "2026-01", categoryId: 2, amountCents: 2_000_000 },
        { month: "2026-02", categoryId: 1, amountCents: 500_000 },
        { month: "2026-02", categoryId: 2, amountCents: 2_000_000 },
      ],
      [
        { month: "2026-01", categoryId: 1, amountCents: 480_000 },
        { month: "2026-01", categoryId: 2, amountCents: 2_050_000 },
        { month: "2026-02", categoryId: 2, amountCents: 1_980_000 },
      ],
      cats,
    );

    const row = (month: string, catId: number): ReportRow =>
      r.rows.find((x) => x.month === month && x.categoryId === catId)!;

    expect(row("2026-01", 1).varianceCents).toBe(-20_000);
    expect(row("2026-01", 1).variancePct).toBeCloseTo(-4.0);
    expect(row("2026-01", 2).varianceCents).toBe(50_000);
    expect(row("2026-01", 2).variancePct).toBeCloseTo(2.5);

    // Missing actual for 2026-02 Marketing -> treated as 0
    expect(row("2026-02", 1).actualCents).toBe(0);
    expect(row("2026-02", 1).hasActual).toBe(false);
    expect(row("2026-02", 1).varianceCents).toBe(-500_000);
    expect(row("2026-02", 1).variancePct).toBeCloseTo(-100.0);

    expect(row("2026-02", 2).varianceCents).toBe(-20_000);
    expect(row("2026-02", 2).variancePct).toBeCloseTo(-1.0);
  });

  it("sums multiple actual entries for the same category+month", () => {
    const r = buildReport(
      "2026-01",
      "2026-01",
      [{ month: "2026-01", categoryId: 1, amountCents: 100_000 }],
      [
        { month: "2026-01", categoryId: 1, amountCents: 30_000 },
        { month: "2026-01", categoryId: 1, amountCents: 20_000 },
      ],
      cats,
    );
    expect(r.rows[0].actualCents).toBe(50_000);
    expect(r.rows[0].hasActual).toBe(true);
  });

  it("reports zero variance for exact match", () => {
    const r = buildReport(
      "2026-01",
      "2026-01",
      [{ month: "2026-01", categoryId: 1, amountCents: 100_000 }],
      [{ month: "2026-01", categoryId: 1, amountCents: 100_000 }],
      cats,
    );
    expect(r.rows[0].varianceCents).toBe(0);
    expect(r.rows[0].variancePct).toBe(0);
  });

  it("builds monthly net series across the range", () => {
    const r = buildReport(
      "2026-01",
      "2026-03",
      [{ month: "2026-02", categoryId: 1, amountCents: 100_000 }],
      [{ month: "2026-02", categoryId: 1, amountCents: 120_000 }],
      cats,
    );
    expect(r.months).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(r.monthlyNet).toHaveLength(3);
    const feb = r.monthlyNet.find((m) => m.month === "2026-02")!;
    expect(feb.varianceCents).toBe(20_000);
  });

  it("includes categories present only in plans or only in actuals", () => {
    const r = buildReport(
      "2026-01",
      "2026-01",
      [{ month: "2026-01", categoryId: 1, amountCents: 100_000 }],
      [{ month: "2026-01", categoryId: 3, amountCents: 50_000 }], // Tools: no plan
      new Map([
        [1, "Marketing"],
        [3, "Tools"],
      ]),
    );
    expect(r.rows).toHaveLength(2);
    const tools = r.rows.find((x) => x.categoryId === 3)!;
    expect(tools.planCents).toBe(0);
    expect(tools.variancePct).toBeNull(); // plan 0 -> N/A
  });
});

describe("month helpers", () => {
  it("validates YYYY-MM", () => {
    expect(isValidMonth("2026-01")).toBe(true);
    expect(isValidMonth("2026-13")).toBe(false);
    expect(isValidMonth("2026-1")).toBe(false);
    expect(isValidMonth("january")).toBe(false);
  });

  it("increments months across year boundary", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", 3)).toBe("2026-04");
  });

  it("builds inclusive month ranges", () => {
    expect(monthRange("2026-01", "2026-03")).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(monthRange("2026-03", "2026-01")).toEqual([]);
  });

  it("formats cents with sign and currency", () => {
    expect(formatCents(123456, "$")).toBe("$1,234.56");
    expect(formatCents(-500_00, "$")).toBe("-$500");
    expect(formatCents(0, "$")).toBe("$0");
  });

  it("parses currency strings to cents", () => {
    expect(parseCurrencyToCents("$1,234.56")).toBe(123456);
    expect(parseCurrencyToCents("4800")).toBe(480_000);
    expect(parseCurrencyToCents("20,500")).toBe(2_050_000);
  });
});
