"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Gavel,
  LayoutDashboard,
  Leaf,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
} from "lucide-react";

import { WalletButton } from "@/components/WalletButton";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard", label: "My Credits", icon: Leaf },
  { href: "/marketplace", label: "Marketplace", icon: ShoppingCart },
  { href: "/verify", label: "Verify Activity", icon: Sparkles },
  { href: "/security", label: "Security Log", icon: ShieldAlert },
  { href: "/governance", label: "DAO Governance", icon: Gavel },
];

export function AppShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-[#0a0f1e] text-slate-100">
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 md:px-6 lg:px-8">
        <aside className="sticky top-6 hidden h-[calc(100vh-3rem)] w-72 shrink-0 rounded-3xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl lg:block">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-emerald-300">
            CarbonShield AI
          </p>
          <h2 className="mt-2 text-xl font-semibold">Command Center</h2>
          <nav className="mt-8 space-y-2">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={`${href}-${label}`}
                  href={href}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-emerald-400/20 text-emerald-200"
                      : "text-slate-300 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              );
            })}
          </nav>
          <div className="mt-10 rounded-2xl border border-emerald-300/30 bg-emerald-400/10 p-4">
            <p className="text-sm text-emerald-100">Security stream active</p>
            <p className="mt-1 text-xs text-emerald-200/80">
              Real-time anomaly sentinel is monitoring wallet behavior.
            </p>
          </div>
        </aside>

        <section className="flex-1 space-y-6">
          <header className="rounded-3xl border border-white/10 bg-white/5 px-5 py-4 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-2xl font-semibold md:text-3xl">{title}</h1>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/50 bg-emerald-400/20 px-3 py-1 text-xs font-medium text-emerald-200">
                  <Activity className="h-3.5 w-3.5" />
                  Live
                </span>
                <WalletButton />
              </div>
            </div>
          </header>
          {children}
        </section>
      </div>
    </div>
  );
}
