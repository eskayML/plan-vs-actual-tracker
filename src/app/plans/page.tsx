"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Chip, Input, Spinner, ErrorBanner, SuccessBanner } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import { Target, Lock, Unlock } from "lucide-react";
import { monthLabel, currentYear } from "@/lib/utils";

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

export default function PlansPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [lockedMonths, setLockedMonths] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [addingCat, setAddingCat] = useState(false);

  const months = useMemo(() => {
    const out: string[] = [];
    const year = currentYear();
    for (let m = 1; m <= 12; m++) out.push(`${year}-${String(m).padStart(2, "0")}`);
    return out;
  }, []);

  const load = async () => {
    const [catRes, planRes, lockRes] = await Promise.all([
      api<{ categories: Category[] }>("/api/categories"),
      api<{ plans: Plan[] }>("/api/plans"),
      api<{ lockedMonths: string[] }>("/api/locks"),
    ]);
    setCategories(catRes.categories);
    setPlans(planRes.plans);
    setLockedMonths(lockRes.lockedMonths);
  };

  useEffect(() => {
    (async () => {
      try {
        await load();
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const planFor = (categoryId: number, month: string): Plan | undefined =>
    plans.find((p) => p.categoryId === categoryId && p.month === month);

  const [draft, setDraft] = useState<Record<string, string>>({});

  async function savePlan(categoryId: number, month: string) {
    const key = `${categoryId}|${month}`;
    const raw = draft[key];
    if (raw === undefined) return;
    const amountCents = Math.round(Number(raw.replace(/[$,\s]/g, "")) * 100);
    if (!Number.isFinite(amountCents) || amountCents < 0) {
      setError("Enter a valid non-negative amount.");
      return;
    }
    setSaving((s) => ({ ...s, [key]: true }));
    setError("");
    setNotice("");
    try {
      await api("/api/plans", {
        method: "POST",
        body: JSON.stringify({ categoryId, month, amountCents }),
      });
      await load();
      setDraft((d) => {
        const next = { ...d };
        delete next[key];
        return next;
      });
      setNotice(`Saved ${monthLabel(month)} target.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save plan.");
    } finally {
      setSaving((s) => ({ ...s, [key]: false }));
    }
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setAddingCat(true);
    setError("");
    try {
      await api("/api/categories", {
        method: "POST",
        body: JSON.stringify({ name: newCatName.trim() }),
      });
      setNewCatName("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to add category.");
    } finally {
      setAddingCat(false);
    }
  }

  async function toggleLock(month: string) {
    setError("");
    setNotice("");
    const isLocked = lockedMonths.includes(month);
    try {
      if (isLocked) {
        await api("/api/locks", { method: "DELETE", body: JSON.stringify({ month }) });
        setNotice(`Unlocked ${monthLabel(month)}. Edits allowed again.`);
      } else {
        await api("/api/locks", { method: "POST", body: JSON.stringify({ month }) });
        setNotice(`Locked ${monthLabel(month)}. Plans and actuals are now read-only.`);
      }
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update lock.");
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="flex justify-center py-20">
          <Spinner className="h-8 w-8 text-ember-500" />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-clay-900">Monthly plans</h1>
            <p className="text-sm font-semibold text-clay-500">
              Set a target per category per month. Locked months are read-only.
            </p>
          </div>
          <form onSubmit={addCategory} className="flex gap-2">
            <Input
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category…"
              className="w-44"
            />
            <Button type="submit" variant="secondary" disabled={addingCat}>
              {addingCat ? <Spinner /> : "+ Add"}
            </Button>
          </form>
        </div>

        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}

        {categories.length === 0 ? (
          <Card>
            <div className="py-14 text-center">
              <Target className="mx-auto mb-3 h-10 w-10 text-clay-300" strokeWidth={1.75} />
              <p className="font-extrabold text-clay-700">No categories yet</p>
              <p className="mt-1 text-sm font-semibold text-clay-500">
                Add one above to start planning.
              </p>
            </div>
          </Card>
        ) : (
          <Card className="overflow-x-auto">
            <div className="min-w-[820px] p-4">
              <table className="table-clay">
                <thead>
                  <tr>
                    <th className="sticky left-0 bg-clay-50">Category</th>
                    {months.map((m) => (
                      <th key={m} className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          {monthLabel(m)}
                          {lockedMonths.includes(m) && (
                            <Lock
                              className="ml-1 inline h-3 w-3 text-clay-400"
                              aria-label="Locked"
                            />
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {categories.map((cat) => (
                    <tr key={cat.id}>
                      <td className="sticky left-0 bg-clay-50 font-extrabold text-clay-800">
                        {cat.name}
                      </td>
                      {months.map((m) => {
                        const plan = planFor(cat.id, m);
                        const locked = lockedMonths.includes(m);
                        const key = `${cat.id}|${m}`;
                        const value = draft[key] ?? (plan ? String(plan.amountCents / 100) : "");
                        return (
                          <td key={m} className="text-center">
                            <div className="mx-auto w-20">
                              <input
                                className={
                                  "input-clay px-2 py-1.5 text-center text-sm tnum " +
                                  (locked ? "opacity-50" : "")
                                }
                                type="text"
                                inputMode="decimal"
                                placeholder="—"
                                value={value}
                                disabled={locked}
                                onChange={(e) =>
                                  setDraft((d) => ({ ...d, [key]: e.target.value }))
                                }
                                onBlur={() => {
                                  if (draft[key] !== undefined && !locked) savePlan(cat.id, m);
                                }}
                              />
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        <Card>
          <div className="p-5">
            <h2 className="text-base font-extrabold text-clay-800">Locking</h2>
            <p className="mt-1 text-sm font-semibold text-clay-500">
              Locking a month makes its plans and actuals read-only. The server rejects edits with a{" "}
              <code className="rounded bg-clay-100 px-1.5 py-0.5 text-xs font-bold text-clay-700">409</code>{" "}
              error — the UI never lets you type in locked cells, and the API enforces it too.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {months.map((m) => {
                const locked = lockedMonths.includes(m);
                return (
                  <button
                    key={m}
                    onClick={() => toggleLock(m)}
                    className={`flex items-center gap-1 ${
                      locked
                        ? "btn-clay btn-clay-secondary px-3 py-1.5 text-xs"
                        : "btn-clay btn-clay-ghost px-3 py-1.5 text-xs"
                    }`}
                  >
                    {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    {monthLabel(m)}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
