"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Chip, Input, Select, Spinner, ErrorBanner, SuccessBanner, EmptyState } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import { formatCents, monthLabel, currentMonth, currentYear } from "@/lib/utils";

interface Category {
  id: number;
  name: string;
}

interface Actual {
  id: number;
  categoryId: number;
  month: string;
  amountCents: number;
  note?: string | null;
}

export default function ActualsPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [actuals, setActuals] = useState<Actual[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // form state
  const [catId, setCatId] = useState("");
  const [month, setMonth] = useState(currentMonth());
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // csv state
  const [csvText, setCsvText] = useState("");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string>("");

  // quick-add category state (shown when the account has none yet)
  const [newCatName, setNewCatName] = useState("");
  const [addingCat, setAddingCat] = useState(false);

  async function quickAddCategory(e: React.FormEvent) {
    e.preventDefault();
    const name = newCatName.trim();
    if (!name) return;
    setAddingCat(true);
    setError("");
    setNotice("");
    try {
      const res = await api<{ category: Category }>("/api/categories", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setNewCatName("");
      setCatId(String(res.category.id));
      await load();
      setNotice(`Category "${res.category.name}" created — now log your first entry.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create category.");
    } finally {
      setAddingCat(false);
    }
  }

  const load = async () => {
    const [catRes, actRes] = await Promise.all([
      api<{ categories: Category[] }>("/api/categories"),
      api<{ actuals: Actual[] }>("/api/actuals"),
    ]);
    setCategories(catRes.categories);
    setActuals(actRes.actuals);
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

  const catName = (id: number) => categories.find((c) => c.id === id)?.name ?? `#${id}`;

  async function addActual(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    const cents = Math.round(Number(amount.replace(/[$,\s]/g, "")) * 100);
    if (!catId || !Number.isFinite(cents) || cents < 0) {
      setError("Pick a category and enter a valid non-negative amount.");
      return;
    }
    setSubmitting(true);
    try {
      await api("/api/actuals", {
        method: "POST",
        body: JSON.stringify({
          categoryId: Number(catId),
          month,
          amountCents: cents,
          note: note || null,
        }),
      });
      setAmount("");
      setNote("");
      setNotice(`Logged ${formatCents(cents)} for ${monthLabel(month)}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to log actual.");
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteActual(id: number) {
    setError("");
    setNotice("");
    try {
      await api(`/api/actuals/${id}`, { method: "DELETE" });
      await load();
      setNotice("Entry deleted.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete entry.");
    }
  }

  async function importCsv(e: React.FormEvent) {
    e.preventDefault();
    if (!csvText.trim()) return;
    setImporting(true);
    setError("");
    setImportResult("");
    try {
      const res = await api<{ inserted: number; skipped: number; errors: { row: number; message: string }[] }>(
        "/api/actuals/import",
        { method: "POST", body: JSON.stringify({ csv: csvText }) },
      );
      setImportResult(
        `Inserted ${res.inserted} row(s), skipped ${res.skipped}.` +
          (res.errors.length
            ? ` Errors: ${res.errors
                .slice(0, 5)
                .map((er) => `row ${er.row} (${er.message})`)
                .join("; ")}`
            : ""),
      );
      setCsvText("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to import CSV.");
    } finally {
      setImporting(false);
    }
  }

  const total = actuals.reduce((s, a) => s + a.amountCents, 0);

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
        <div>
          <h1 className="text-2xl font-black text-clay-900">Actual spend</h1>
          <p className="text-sm font-semibold text-clay-500">
            Log what you actually spent, or import a CSV.
          </p>
        </div>

        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}
        {importResult && <SuccessBanner message={importResult} />}

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Log form */}
          <Card className="p-5">
            <h2 className="mb-4 text-base font-extrabold text-clay-800">Log an entry</h2>
            {categories.length === 0 ? (
              <div>
                <div className="rounded-2xl border border-clay-200 bg-clay-100/60 px-4 py-3 text-sm">
                  <p className="font-extrabold text-clay-800">No categories yet</p>
                  <p className="mt-0.5 font-semibold text-clay-600">
                    Create your first category to start logging spend — or set targets on the{" "}
                    <Link href="/plans" className="font-extrabold text-ember-600 hover:text-ember-700">
                      Plans page
                    </Link>
                    .
                  </p>
                </div>
                <form onSubmit={quickAddCategory} className="mt-4 flex gap-2">
                  <Input
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="e.g. Marketing"
                    required
                    aria-label="New category name"
                  />
                  <Button type="submit" disabled={addingCat} className="shrink-0">
                    {addingCat ? <Spinner /> : "Add category"}
                  </Button>
                </form>
              </div>
            ) : (
            <form onSubmit={addActual} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-clay-600">
                    Category
                  </label>
                  <Select value={catId} onChange={(e) => setCatId(e.target.value)} required>
                    <option value="">Pick one…</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-clay-600">
                    Month
                  </label>
                  <Select value={month} onChange={(e) => setMonth(e.target.value)}>
                    {Array.from({ length: 12 }, (_, i) => {
                      const m = `${currentYear()}-${String(i + 1).padStart(2, "0")}`;
                      return (
                        <option key={m} value={m}>
                          {monthLabel(m)}
                        </option>
                      );
                    })}
                  </Select>
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-clay-600">
                  Amount
                </label>
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-clay-600">
                  Note <span className="normal-case text-clay-400">(optional)</span>
                </label>
                <Input
                  type="text"
                  placeholder="e.g. Facebook ads + Google ads"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? <Spinner /> : "Log actual"}
              </Button>
            </form>
            )}
          </Card>

          {/* CSV import */}
          <Card className="p-5">
            <h2 className="mb-1 text-base font-extrabold text-clay-800">CSV import</h2>
            <p className="mb-4 text-sm font-semibold text-clay-500">
              Format: <code className="rounded bg-clay-100 px-1.5 py-0.5 text-xs font-bold">month,category,amount[,note]</code>
              <br />
              Categories must exist first. Invalid rows are reported, valid rows are inserted.
            </p>
            <form onSubmit={importCsv} className="space-y-3">
              <textarea
                className="input-clay min-h-[130px] font-mono text-xs"
                placeholder={`${currentYear()}-01,Marketing,4800\n${currentYear()}-01,Payroll,20500\n${currentYear()}-02,Payroll,19800`}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
              />
              <Button type="submit" variant="secondary" disabled={importing || !csvText.trim()} className="w-full">
                {importing ? <Spinner /> : "Import CSV"}
              </Button>
            </form>
          </Card>
        </div>

        {/* Entries */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="text-base font-extrabold text-clay-800">Entries</h2>
            <span className="text-sm font-black tnum text-clay-700">
              Total: {formatCents(total)}
            </span>
          </div>
          {actuals.length === 0 ? (
            <EmptyState title="No actuals logged yet" hint="Use the form above or import a CSV." />
          ) : (
            <div className="overflow-x-auto p-4 pt-2">
              <table className="table-clay">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Month</th>
                    <th className="text-right">Amount</th>
                    <th>Note</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {[...actuals].reverse().map((a) => (
                    <tr key={a.id}>
                      <td className="font-extrabold text-clay-800">{catName(a.categoryId)}</td>
                      <td className="text-clay-600">{monthLabel(a.month)}</td>
                      <td className="text-right tnum font-extrabold text-clay-900">
                        {formatCents(a.amountCents)}
                      </td>
                      <td className="text-clay-500">{a.note || <span className="text-clay-300">—</span>}</td>
                      <td className="text-right">
                        <button
                          onClick={() => deleteActual(a.id)}
                          className="btn-clay btn-clay-ghost px-2.5 py-1 text-xs text-rose-600"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
