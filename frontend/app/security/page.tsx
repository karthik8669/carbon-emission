"use client";

import { useQuery } from "@tanstack/react-query";

import { AppShell } from "@/components/app-shell";
import { HoneypotMonitor } from "@/components/HoneypotMonitor";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchSecurityEvents } from "@/lib/api";

export default function SecurityPage() {
  const query = useQuery({
    queryKey: ["security"],
    queryFn: fetchSecurityEvents,
  });
  const events = query.data ?? [];

  return (
    <AppShell title="Security Log">
      <HoneypotMonitor />

      <Card>
        <CardHeader>
          <CardTitle>AI Verification Events</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-slate-400">
                <tr>
                  <th className="pb-3">Event</th>
                  <th className="pb-3">Wallet</th>
                  <th className="pb-3">Risk</th>
                  <th className="pb-3">Outcome</th>
                  <th className="pb-3">Time</th>
                </tr>
              </thead>
              <tbody className="text-slate-200">
                {query.isLoading ? (
                  <tr>
                    <td className="py-3" colSpan={5}>
                      Loading security stream...
                    </td>
                  </tr>
                ) : query.isError ? (
                  <tr>
                    <td className="py-3 text-amber-300" colSpan={5}>
                      Security API unavailable. Fallback: no events loaded.
                    </td>
                  </tr>
                ) : (
                  events.map((event) => (
                    <tr
                      key={event.id}
                      className={event.risk >= 70 ? "bg-rose-500/10" : ""}
                    >
                      <td className="py-3">{event.event}</td>
                      <td className="py-3">{event.wallet}</td>
                      <td className="py-3">{event.risk}</td>
                      <td className="py-3">
                        <Badge
                          variant={
                            event.outcome === "Blocked"
                              ? "danger"
                              : event.outcome === "Review"
                                ? "warning"
                                : "default"
                          }
                        >
                          {event.outcome}
                        </Badge>
                      </td>
                      <td className="py-3">
                        {new Date(event.when).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </AppShell>
  );
}
