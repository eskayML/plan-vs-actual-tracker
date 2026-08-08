"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, Chip, Spinner, EmptyState, ErrorBanner } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import { formatCents, monthLabel, currentYear, currentMonth } from "@/lib/utils";

interface Category {
  id: number;
  name: string;
}

interface Plan {
  id: number;
  categoryId: number;
  month: string;
  amountCents: number;
}

interface Actual {
  id: number;
  categoryId: number;
  month: string;
  amountCents: number;
  note?: string | null;
}

interface Report {
  from: string;
  to: string;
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
}

export default function DashboardPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [actuals, setActuals] = useState<Actual[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const [catRes, planRes, actRes] = await Promise.all([
          api<{ categories: Category[] }>("/api/categories"),
          api<{ plans: Plan[] }>("/api/plans"),
          api<{ actuals: Actual[] }>("/api/actuals"),
        ]);
        setCategories(catRes.categories);
        setPlans(planRes.plans);
        setActuals(actRes.actuals);

        const from = `${currentYear()}-01`;
        const to = `${currentYear()}-12`;
        const rep = await api<Report>(`/api/report?from=${from}&to=${to}`);
        setReport(rep);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load data.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const thisMonth = currentMonth();
  const thisMonthActual = actuals
    .filter((a) => a.month === thisMonth)
    .reduce((s, a) => s + a.amountCents, 0);
  const totalPlannedThisYear = plans
    .filter((p) => p.month.startsWith(String(currentYear())))
    .reduce((s, p) => s + p.amountCents, 0);
  const totalActualThisYear = actuals
    .filter((a) => a.month.startsWith(String(currentYear())))
    .reduce((s, a) => s + a.amountCents, 0);

  if (loading) {
    return (
      <AppShell>
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8 text-ember-500" />
        </div>
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell>
        <ErrorBanner message={error} />
      </AppShell>
    );
  }

  const variance = (report?.totalVarianceCents ?? 0) + (thisMonthActual > 0 ? 0 : 0);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-black text-clay-900">Dashboard</h1>
          <p className="text-sm font-semibold text-clay-500">
            A quick pulse on your budgets for {currentYear()}.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card className="p-5 clay-pop">
            <p className="text-xs font-extrabold uppercase tracking-wider text-clay-500">Categories</p>
            <p className="mt-1 text-3xl font-black text-clay-900">{categories.length}</p>
          </Card>
          <Card className="p-5 clay-pop">
            <p className="text-xs font-extrabold uppercase tracking-wider text-clay-500">Plans ({currentYear()})</p>
            <p className="mt-1 text-3xl font-black text-clay-900">{plans.length}</p>
          </Card>
          <Card className="p-5 clay-pop">
            <p className="text-xs font-extrabold uppercase tracking-wider text-clay-500">Actual entries</p>
            <p className="mt-1 text-3xl font-black text-clay-900">{actuals.length}</p>
          </Card>
          <Card className="p-5 clay-pop">
            <p className="text-xs font-extrabold uppercase tracking-wider text-clay-500">YTD variance</p>
            <p
              className={
                "mt-1 text-2xl font-black tnum " +
                (variance <= 0 ? "text-sage-600" : "text-rose-600")
              }
            >
              {formatCents(variance)}
            </p>
          </Card>
        </div>

        {report && report.byCategory.length > 0 ? (
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-5 pt-5">
              <h2 className="text-base font-extrabold text-clay-800">By category ({currentYear()})</h2>
              <Link
                href="/report"
                className="text-sm font-extrabold text-ember-600 hover:text-ember-700"
              >
                Full report →
              </Link>
            </div>
            <div className="overflow-x-auto p-5 pt-3">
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
                  {report.byCategory.map((c) => (
                    <tr key={c.categoryId}>
                      <td className="font-extrabold text-clay-800">{c.categoryName}</td>
                      <td className="text-right tnum text-clay-600">{formatCents(c.planCents)}</td>
                      <td className="text-right tnum text-clay-800">{formatCents(c.actualCents)}</td>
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
        ) : (
          <Card>
            <EmptyState
              title="No budget data yet"
              hint="Create categories and set monthly plans to see the report."
            />
          </Card>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="p-5">
            <h3 className="text-sm font-extrabold text-clay-800">Next steps</h3>
            <ul className="mt-3 space-y-2 text-sm font-semibold text-clay-600">
              <li>
                <Link href="/plans" className="text-ember-600 hover:text-ember-700">
                  Set monthly targets →
                </Link>
              </li>
              <li>
                <Link href="/actuals" className="text-ember-600 hover:text-ember-700">
                  Log actual spend →
                </Link>
              </li>
              <li>
                <Link href="/report" className="text-ember-600 hover:text-ember-700">
                  View the variance report →
                </Link>
              </li>
            </ul>
          </Card>
          <Card className="p-5">
            <h3 className="text-sm font-extrabold text-clay-800">This month ({monthLabel(thisMonth)})</h3>
            <p className="mt-2 text-sm font-semibold text-clay-500">
              Logged actual spend:{" "}
              <span className="font-black text-clay-900">{formatCents(thisMonthActual)}</span>
            </p>
            <p className="mt-1 text-sm font-semibold text-clay-500">
              Planned ({currentYear()}):{" "}
              <span className="font-black text-clay-900">{formatCents(totalPlannedThisYear)}</span>
            </p>
            <p className="mt-1 text-sm font-semibold text-clay-500">
              Spent ({currentYear()}):{" "}
              <span className="font-black text-clay-900">{formatCents(totalActualThisYear)}</span>
            </p>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
