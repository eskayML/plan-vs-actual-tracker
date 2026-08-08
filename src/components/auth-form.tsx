"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";
import { Button, Input, Card, Spinner, ErrorBanner } from "@/components/ui";
import { ChartColumn } from "lucide-react";
import { cn } from "@/lib/utils";

export default function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isLogin = mode === "login";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!isLogin) {
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      await api(`/api/auth/${isLogin ? "login" : "signup"}`, {
        method: "POST",
        body: JSON.stringify({ email, password, confirmPassword }),
      });
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-b from-ember-300 to-ember-500 text-clay-50 shadow-[0_4px_0_#b0583a,0_8px_18px_rgba(185,94,75,0.35),inset_0_1px_0_rgba(255,255,255,0.4)]">
            <ChartColumn className="h-8 w-8" strokeWidth={2.5} />
          </div>
          <h1 className="text-2xl font-black text-clay-900">Plan vs Actual</h1>
          <p className="mt-1 text-sm font-semibold text-clay-500">
            Monthly targets, real spend, honest variance.
          </p>
        </div>

        <Card className="p-6 clay-pop">
          <h2 className="mb-5 text-lg font-extrabold text-clay-800">
            {isLogin ? "Welcome back" : "Create your account"}
          </h2>

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-clay-600">
                Email
              </label>
              <Input
                type="email"
                required
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-clay-600">
                Password
              </label>
              <Input
                type="password"
                required
                minLength={isLogin ? 1 : 8}
                placeholder={isLogin ? "Your password" : "At least 8 characters"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isLogin ? "current-password" : "new-password"}
              />
            </div>

            {!isLogin && (
              <div>
                <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-clay-600">
                  Confirm password
                </label>
                <Input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Repeat your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
            )}

            {error && <ErrorBanner message={error} />}

            <Button type="submit" disabled={loading} className="w-full py-2.5">
              {loading ? (
                <Spinner />
              ) : isLogin ? (
                "Log in"
              ) : (
                "Create account"
              )}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm font-semibold text-clay-600">
            {isLogin ? "New here?" : "Already have an account?"}{" "}
            <Link
              href={isLogin ? "/signup" : "/login"}
              className="font-extrabold text-ember-600 hover:text-ember-700"
            >
              {isLogin ? "Create an account" : "Log in"}
            </Link>
          </p>
        </Card>

        {!isLogin && (
          <p className="mt-4 text-center text-xs font-semibold text-clay-400">
            Demo account: demo@example.com / demo1234 (seeded)
          </p>
        )}
      </div>
    </main>
  );
}
