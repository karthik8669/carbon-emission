"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchDashboardData } from "@/lib/api";

const fallbackCards = [
  { label: "Total Credits", value: "12,480", delta: "+8.2%" },
  { label: "Portfolio Value", value: "$1.94M", delta: "+3.6%" },
  { label: "Carbon Offset", value: "45,921 tCO2", delta: "+12.1%" },
  { label: "Trust Score", value: "94.8", delta: "+1.1" },
];

const fallbackLine = [
  { day: "Mon", value: 120 },
  { day: "Tue", value: 138 },
  { day: "Wed", value: 132 },
  { day: "Thu", value: 167 },
  { day: "Fri", value: 181 },
  { day: "Sat", value: 173 },
  { day: "Sun", value: 196 },
];

const fallbackActivity = [
  { id: "1", title: "Solar credit listed", status: "Verified", time: "2m ago" },
  {
    id: "2",
    title: "Wallet anomaly detected",
    status: "Flagged",
    time: "12m ago",
  },
  {
    id: "3",
    title: "Reforestation batch pending",
    status: "Pending",
    time: "26m ago",
  },
] as const;

export default function DashboardPage() {
  const query = useQuery({
    queryKey: ["dashboard"],
    queryFn: fetchDashboardData,
  });

  const data = query.data;
  const cards = query.isError || !data ? fallbackCards : data.cards;
  const lineData = query.isError || !data ? fallbackLine : data.lineData;
  const activity = query.isError || !data ? fallbackActivity : data.activity;

  return (
    <AppShell title="Overview">
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardHeader>
              <CardTitle className="text-sm text-slate-300">
                {card.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold text-emerald-300">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {card.delta} from last week
              </p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Credit Value Over Time</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={lineData}>
                <XAxis dataKey="day" stroke="#94a3b8" />
                <YAxis stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101a33",
                    border: "1px solid rgba(255,255,255,0.15)",
                    borderRadius: "12px",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="#00ff87"
                  strokeWidth={3}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {activity.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-white/10 bg-white/5 p-3"
              >
                <p className="text-sm text-slate-100">{item.title}</p>
                <div className="mt-2 flex items-center justify-between">
                  <Badge
                    variant={
                      item.status === "Verified"
                        ? "default"
                        : item.status === "Flagged"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {item.status === "Verified"
                      ? "Verified ✓"
                      : item.status === "Flagged"
                        ? "Flagged ⚠"
                        : "Pending ..."}
                  </Badge>
                  <span className="text-xs text-slate-400">{item.time}</span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </AppShell>
  );
}
