"use client";

import { useMemo } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { AlertTriangle, Shield, Siren } from "lucide-react";
import {
  ComposableMap,
  Geographies,
  Geography,
  Marker,
} from "react-simple-maps";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchHoneypotReport, triggerHoneypotDemo } from "@/lib/api";

const WORLD_MAP_TOPO_JSON =
  "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

const BADGE_VARIANT_BY_THREAT: Record<
  string,
  "default" | "danger" | "warning" | "muted"
> = {
  CRITICAL: "danger",
  HIGH: "danger",
  MEDIUM: "warning",
  LOW: "muted",
};

function randomDemoWallet(): string {
  const charset = "abcdef0123456789";
  let body = "";
  for (let i = 0; i < 40; i += 1) {
    body += charset[Math.floor(Math.random() * charset.length)];
  }
  return `0x${body}`;
}

export function HoneypotMonitor() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["honeypot-report"],
    queryFn: fetchHoneypotReport,
    refetchInterval: 5000,
  });

  const triggerDemoMutation = useMutation({
    mutationFn: async () => triggerHoneypotDemo(randomDemoWallet()),
    onSuccess: () => {
      toast.success("Honeypot trigger logged as processing");
      queryClient.invalidateQueries({ queryKey: ["honeypot-report"] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to trigger honeypot demo");
    },
  });

  const report = query.data;
  const todayTriggers = useMemo(() => {
    if (!report) {
      return 0;
    }
    const now = new Date();
    return report.recent_triggers.filter((point) => {
      const date = new Date(point.created_at);
      return (
        date.getUTCFullYear() === now.getUTCFullYear() &&
        date.getUTCMonth() === now.getUTCMonth() &&
        date.getUTCDate() === now.getUTCDate()
      );
    }).length;
  }, [report]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="border-rose-500/40 bg-gradient-to-br from-rose-500/15 to-red-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-200">
              Fraud Attempts Intercepted Today
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <Siren className="h-5 w-5 text-rose-300" />
              <motion.p
                key={todayTriggers}
                initial={{ scale: 0.8, opacity: 0.4 }}
                animate={{ scale: 1, opacity: 1 }}
                className="text-3xl font-semibold text-white"
              >
                {todayTriggers}
              </motion.p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-700/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-300">
              Total Traps Triggered
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-white">
              {report?.total_traps_triggered ?? 0}
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-700/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-300">
              Unique Wallets Caught
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-white">
              {report?.unique_wallets_caught ?? 0}
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 to-cyan-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-emerald-100">
              Carbon Credits Protected
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <Shield className="h-5 w-5 text-emerald-300" />
              <p className="text-3xl font-semibold text-white">
                {report?.saved_carbon_tons?.toFixed(2) ?? "0.00"} t
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card
        id="demo-honeypot-map"
        className="overflow-hidden border-rose-900/40 bg-slate-950/80"
      >
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-slate-100">
            Live Fraud Attempt Map
          </CardTitle>
          <Button
            variant="outline"
            className="border-rose-400/70 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30"
            onClick={() => triggerDemoMutation.mutate()}
            disabled={triggerDemoMutation.isPending}
          >
            {triggerDemoMutation.isPending
              ? "Triggering..."
              : "Trigger Demo Honeypot"}
          </Button>
        </CardHeader>
        <CardContent>
          {query.isError ? (
            <p className="text-amber-300">
              Honeypot feed unavailable right now.
            </p>
          ) : (
            <div className="relative rounded-xl border border-slate-800 bg-slate-900/60 p-2">
              <ComposableMap projectionConfig={{ scale: 145 }}>
                <Geographies geography={WORLD_MAP_TOPO_JSON}>
                  {({ geographies }) =>
                    geographies.map((geo) => (
                      <Geography
                        key={geo.rsmKey}
                        geography={geo}
                        fill="#1e293b"
                        stroke="#334155"
                        strokeWidth={0.35}
                      />
                    ))
                  }
                </Geographies>
                {(report?.recent_triggers ?? []).map((point) => (
                  <Marker
                    key={point.id}
                    coordinates={[point.longitude, point.latitude]}
                  >
                    <circle r={6} fill="rgba(244,63,94,0.30)">
                      <animate
                        attributeName="r"
                        from="4"
                        to="12"
                        dur="1.5s"
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="opacity"
                        from="0.9"
                        to="0.1"
                        dur="1.5s"
                        repeatCount="indefinite"
                      />
                    </circle>
                    <circle
                      r={3}
                      fill="#fb7185"
                      stroke="#fff1f2"
                      strokeWidth={0.8}
                    />
                  </Marker>
                ))}
              </ComposableMap>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Blacklisted Wallets</CardTitle>
          <Badge variant="danger">
            {report?.blacklisted_count ?? 0} Active Threats
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-slate-400">
                <tr>
                  <th className="pb-3">Wallet</th>
                  <th className="pb-3">Threat Level</th>
                  <th className="pb-3">Interactions</th>
                  <th className="pb-3">Reason</th>
                  <th className="pb-3">Last Seen</th>
                </tr>
              </thead>
              <tbody className="text-slate-100">
                {query.isLoading ? (
                  <tr>
                    <td className="py-3" colSpan={5}>
                      Loading honeypot intelligence...
                    </td>
                  </tr>
                ) : (report?.blacklisted_wallets?.length ?? 0) === 0 ? (
                  <tr>
                    <td className="py-3 text-slate-300" colSpan={5}>
                      No wallets blacklisted yet.
                    </td>
                  </tr>
                ) : (
                  report?.blacklisted_wallets.map((wallet) => (
                    <tr
                      key={wallet.id}
                      className="border-t border-slate-800/80"
                    >
                      <td className="py-3 font-mono text-xs md:text-sm">
                        {wallet.wallet_address}
                      </td>
                      <td className="py-3">
                        <Badge
                          variant={
                            BADGE_VARIANT_BY_THREAT[wallet.threat_level] ??
                            "warning"
                          }
                        >
                          {wallet.threat_level}
                        </Badge>
                      </td>
                      <td className="py-3">{wallet.interaction_count}</td>
                      <td className="py-3 text-slate-300">{wallet.reason}</td>
                      <td className="py-3 text-slate-300">
                        {wallet.last_seen
                          ? new Date(wallet.last_seen).toLocaleString()
                          : "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card className="border-amber-500/30 bg-amber-500/5">
        <CardContent className="pt-6 text-sm text-amber-100">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4" />
            <p>
              Honeypot listings are intentionally deceptive and should never be
              exposed to normal users. Trigger events are masked with a generic
              processing response to avoid tipping off malicious actors.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
