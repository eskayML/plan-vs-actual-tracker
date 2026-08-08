"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { LayoutDashboard, Target, ReceiptText, TrendingUp, ChartColumn, LogOut } from "lucide-react";
import { Spinner } from "@/components/ui";

interface ShellUser {
  id: number;
  email: string;
}

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/plans", label: "Plans", icon: Target },
  { href: "/actuals", label: "Actuals", icon: ReceiptText },
  { href: "/report", label: "Report", icon: TrendingUp },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<ShellUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    api<{ user: ShellUser | null }>("/api/auth/me")
      .then((d) => setUser(d.user))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    if (!checking && !user) {
      router.replace("/login");
    }
  }, [checking, user, router]);

  if (checking || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Spinner className="h-8 w-8 text-ember-500" />
      </main>
    );
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      {/* Header */}
      <header className="clay-card-flat flex items-center justify-between px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-b from-ember-300 to-ember-500 text-clay-50 shadow-[0_2px_0_#b0583a,inset_0_1px_0_rgba(255,255,255,0.4)]">
            <ChartColumn className="h-5 w-5" strokeWidth={2.5} />
          </div>
          <span className="text-base font-black text-clay-900">Plan vs Actual</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm font-bold text-clay-600 sm:block">{user.email}</span>
          <button
            onClick={logout}
            className="btn-clay btn-clay-ghost flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <LogOut className="h-3.5 w-3.5" />
            Log out
          </button>
        </div>
      </header>

      {/* Nav */}
      <nav className="clay-card-flat flex flex-wrap gap-1 px-3 py-2">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "nav-link flex items-center gap-1.5",
              pathname === item.href && "nav-link-active",
            )}
          >
            <item.icon className="h-4 w-4" />
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      {/* Content */}
      <main className="flex-1">{children}</main>

      <footer className="pb-4 text-center text-xs font-semibold text-clay-400">
        Plan vs Actual Tracker — monthly targets, real spend, honest variance.
      </footer>
    </div>
  );
}
