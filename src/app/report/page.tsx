"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Chip, Select, Spinner, ErrorBanner, EmptyState } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import { formatCents, monthLabel, currentYear } from "@/lib/utils";

const BarChart = dynamic(() => import("@/components/monthly-chart"), {
  ssr: false,
  loading: () => (
    <div className="flex justify-center py-16">
      <Spinner className="h-6 w-6 text-ember-500" />
    </div>
  ),
});

interface ReportRow {
  categoryId: number;
  categoryName: string;
  month: string;
  planCents: number;
  actualCents: number;
  hasActual: boolean;
  varianceCents: number;
  variancePct: number | null;
}

interface ReportData {
  from: string;
  to: string;
  months: string[];
  rows: ReportRow[];
  byCategory: {
    categoryId: number;
    categoryName: string;
    planCents: number;
    actualCents: number;
    varianceCents: number;
    variancePct: number | null;
  }[];
  totalPlanCents: number;
  totalActualCents: number;
  totalVarianceCents: number;
  monthlyNet: { month: string; planCents: number; actualCents: number; varianceCents: number }[];
}

export default function ReportPage() {
  const [from, setFrom] = useState(`${currentYear()}-01`);
  const [to, setTo] = useState(`${currentYear()}-03`);
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  const years = useMemo(
    () => [String(currentYear() - 1), String(currentYear()), String(currentYear() + 1)],
    [],
  );
  const monthsInYear = useMemo(() => {
    const out: string[] = [];
    for (let m = 1; m <= 12; m++) out.push(`${String(m).padStart(2, "0")}`);
    return out;
  }, []);

  const monthOptions = years.flatMap((y) =>
    monthsInYear.map((m) => `${y}-${m}`),
  );

  async function fetchReport(f = from, t = to) {
    setLoading(true);
    setError("");
    try {
      const res = await api<ReportData>(`/api/report?from=${f}&to=${t}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load report.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function exportCsv() {
    setExporting(true);
    try {
      const res = await fetch(`/api/report/export?from=${from}&to=${to}`, {
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error("Export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `plan-vs-actual-${from}-${to}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  }

  const totals = data
    ? {
        plan: data.rows.reduce((s, r) => s + r.planCents, 0),
        actual: data.rows.reduce((s, r) => s + r.actualCents, 0),
      }
    : { plan: 0, actual: 0 };

  const variancePctTotal =
    totals.plan !== 0 ? ((totals.actual - totals.plan) / totals.plan) * 100 : null;

  const categoryNames = useMemo(() => {
    const map = new Map<string, string>();
    data?.rows.forEach((r) => map.set(`${r.categoryId}`, r.categoryName));
    return map;
  }, [data]);

  // group rows by category for the category-totals view
  const byCategory = useMemo(() => {
    if (!data) return [];
    const acc = new Map<number, { name: string; plan: number; actual: number }>();
    for (const r of data.rows) {
      const cur = acc.get(r.categoryId) ?? { name: r.categoryName, plan: 0, actual: 0 };
      cur.plan += r.planCents;
      cur.actual += r.actualCents;
      acc.set(r.categoryId, cur);
    }
    return [...acc.entries()].map(([id, v]) => ({
      categoryId: id,
      ...v,
      varianceCents: v.actual - v.plan,
      variancePct: v.plan !== 0 ? ((v.actual - v.plan) / v.plan) * 100 : null,
    }));
  }, [data]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-clay-900">Plan vs Actual report</h1>
            <p className="text-sm font-semibold text-clay-500">
              Variance = Actual − Plan. Negative is under plan (good).
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-clay-500">
                From
              </label>
              <Select value={from} onChange={(e) => setFrom(e.target.value)} className="w-32">
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-clay-500">
                To
              </label>
              <Select value={to} onChange={(e) => setTo(e.target.value)} className="w-32">
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              variant="secondary"
              onClick={() => fetchReport()}
              disabled={loading || from > to}
            >
              {loading ? <Spinner /> : "Apply"}
            </Button>
            <Button variant="ghost" onClick={exportCsv} disabled={exporting || !data}>
              {exporting ? <Spinner /> : "⬇ CSV"}
            </Button>
          </div>
        </div>

        {error && <ErrorBanner message={error} />}

        {data && (
          <>
            {/* Summary cards */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Card className="p-5 clay-pop">
                <p className="text-xs font-extrabold uppercase tracking-wider text-clay-500">Plan</p>
                <p className="mt-1 text-2xl font-black tnum text-clay-900">{formatCents(totals.plan)}</p>
              </Card>
              <Card className="p-5 clay-pop">
                <p className="text-xs font-extrabold uppercase tracking-wider text-clay-500">Actual</p>
                <p className="mt-1 text-2xl font-black tnum text-clay-900">{formatCents(totals.actual)}</p>
              </Card>
              <Card className="p-5 clay-pop">
                <p className="text-xs font-extrabold uppercase tracking-wider text-clay-500">Variance</p>
                <p
                  className={
                    "mt-1 text-2xl font-black tnum " +
                    (totals.actual - totals.plan <= 0 ? "text-sage-600" : "text-rose-600")
                  }
                >
                  {formatCents(totals.actual - totals.plan)}
                </p>
              </Card>
              <Card className="p-5 clay-pop">
                <p className="text-xs font-extrabold uppercase tracking-wider text-clay-500">Variance %</p>
                <p className="mt-1 text-2xl font-black tnum text-clay-900">
                  {variancePctTotal === null ? (
                    <span className="text-clay-400">N/A</span>
                  ) : (
                    <>
                      {variancePctTotal > 0 ? "+" : ""}
                      {variancePctTotal.toFixed(1)}%
                    </>
                  )}
                </p>
              </Card>
            </div>

            {/* Chart */}
            <Card className="p-5">
              <h2 className="mb-1 text-base font-extrabold text-clay-800">Monthly net variance</h2>
              <p className="mb-4 text-sm font-semibold text-clay-500">
                Plan vs actual per month. Bars below zero mean you stayed under target.
              </p>
              <BarChart data={data.monthlyNet} />
            </Card>

            {/* Category totals */}
            <Card className="overflow-hidden">
              <div className="px-5 pt-5">
                <h2 className="text-base font-extrabold text-clay-800">By category</h2>
              </div>
              <div className="overflow-x-auto p-4 pt-2">
                <table className="table-clay">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th className="text-right">Plan</th>
                      <th className="text-right">Actual</th>
                      <th className="text-right">Variance</th>
                      <th className="text-right">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byCategory.map((c) => (
                      <tr key={c.categoryId}>
                        <td className="font-extrabold text-clay-800">{c.name}</td>
                        <td className="text-right tnum text-clay-600">{formatCents(c.plan)}</td>
                        <td className="text-right tnum text-clay-800">{formatCents(c.actual)}</td>
                        <td className="text-right tnum font-extrabold">
                          {c.varianceCents < 0 ? (
                            <span className="text-sage-600">{formatCents(c.varianceCents)}</span>
                          ) : c.varianceCents > 0 ? (
                            <span className="text-rose-600">{formatCents(c.varianceCents)}</span>
                          ) : (
                            <span className="text-clay-500">{formatCents(0)}</span>
                          )}
                        </td>
                        <td className="text-right">
                          {c.variancePct === null ? (
                            <Chip tone="neutral">N/A</Chip>
                          ) : (
                            <Chip tone={c.variancePct <= 0 ? "pos" : "neg"}>
                              {c.variancePct > 0 ? "+" : ""}
                              {c.variancePct.toFixed(1)}%
                            </Chip>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Detail table */}
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between px-5 pt-5">
                <h2 className="text-base font-extrabold text-clay-800">Category × month detail</h2>
                <span className="text-xs font-bold text-clay-400">
                  <span className="tooltip-dot" /> missing actual, treated as 0
                </span>
              </div>
              {data.rows.length === 0 ? (
                <EmptyState
                  title="No data in this range"
                  hint="Add categories, set plans, and log actuals — the report fills in automatically."
                />
              ) : (
                <div className="overflow-x-auto p-4 pt-2">
                  <table className="table-clay">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Month</th>
                        <th className="text-right">Plan</th>
                        <th className="text-right">Actual</th>
                        <th className="text-right">Variance</th>
                        <th className="text-right">Variance %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((r) => (
                        <tr key={`${r.categoryId}-${r.month}`}>
                          <td className="font-extrabold text-clay-800">{r.categoryName}</td>
                          <td className="text-clay-600">{monthLabel(r.month)}</td>
                          <td className="text-right tnum text-clay-600">
                            {r.planCents === 0 ? <span className="text-clay-300">—</span> : formatCents(r.planCents)}
                          </td>
                          <td className="text-right tnum text-clay-800">
                            {formatCents(r.actualCents)}
                            {!r.hasActual && <span className="tooltip-dot" title="No actual logged — treated as 0" />}
                          </td>
                          <td className="text-right tnum font-extrabold">
                            {r.varianceCents < 0 ? (
                              <span className="text-sage-600">{formatCents(r.varianceCents)}</span>
                            ) : r.varianceCents > 0 ? (
                              <span className="text-rose-600">{formatCents(r.varianceCents)}</span>
                            ) : (
                              <span className="text-clay-500">{formatCents(0)}</span>
                            )}
                          </td>
                          <td className="text-right">
                            {r.variancePct === null ? (
                              <Chip tone="neutral">N/A</Chip>
                            ) : (
                              <Chip tone={r.variancePct <= 0 ? "pos" : "neg"}>
                                {r.variancePct > 0 ? "+" : ""}
                                {r.variancePct.toFixed(2)}%
                              </Chip>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
