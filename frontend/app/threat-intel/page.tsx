"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ComposableMap,
  Geographies,
  Geography,
  Marker,
} from "react-simple-maps";

type Severity = "critical" | "warning" | "verified";
type TimelineFilter = "all" | "critical" | "resolved";

type ThreatEvent = {
  id: string;
  timestamp: string;
  eventType: string;
  wallet: string;
  severity: Severity;
  region: string;
  resolved: boolean;
  lat: number;
  lng: number;
};

type TimelinePoint = {
  hour: string;
  all: number;
  critical: number;
  resolved: number;
};

const WORLD_MAP_TOPO_JSON =
  "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

const REGIONS = [
  { name: "North America", lat: 40.73, lng: -73.93 },
  { name: "South America", lat: -23.55, lng: -46.63 },
  { name: "Europe", lat: 48.85, lng: 2.35 },
  { name: "Africa", lat: 6.52, lng: 3.38 },
  { name: "Middle East", lat: 25.2, lng: 55.27 },
  { name: "South Asia", lat: 19.07, lng: 72.88 },
  { name: "East Asia", lat: 35.67, lng: 139.65 },
  { name: "Oceania", lat: -33.87, lng: 151.2 },
];

const EVENT_TYPES = [
  "Double-claim verification attempt",
  "Wallet velocity anomaly",
  "Metadata tampering signature",
  "Voice attestation mismatch",
  "Off-market transfer burst",
  "Image provenance spoof signal",
  "Honeypot trigger interaction",
  "Contract exploit probe",
];

const MODEL_CARDS = [
  { name: "Image Detector", accuracy: 94.2, uptime: 99.96 },
  { name: "Voice Analyzer", accuracy: 91.8, uptime: 99.72 },
  { name: "Anomaly Engine", accuracy: 98.1, uptime: 99.99 },
  { name: "Smart Contract Auditor", accuracy: 99.3, uptime: 99.94 },
];

function randomHex(length: number): string {
  const chars = "abcdef0123456789";
  let out = "";
  for (let idx = 0; idx < length; idx += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function walletSnippet(): string {
  const value = randomHex(40);
  return `0x${value.slice(0, 6)}...${value.slice(-4)}`;
}

function buildThreatEvent(seed = 0): ThreatEvent {
  const region = REGIONS[Math.floor(Math.random() * REGIONS.length)];
  const severityRoll = Math.random();
  const severity: Severity =
    severityRoll < 0.28
      ? "critical"
      : severityRoll < 0.62
        ? "warning"
        : "verified";

  const resolved = severity === "verified" ? true : Math.random() > 0.72;

  return {
    id: `${Date.now()}-${seed}-${Math.random().toString(16).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    eventType: EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)],
    wallet: walletSnippet(),
    severity,
    region: region.name,
    resolved,
    lat: region.lat + (Math.random() * 8 - 4),
    lng: region.lng + (Math.random() * 10 - 5),
  };
}

function buildInitialFeed(): ThreatEvent[] {
  return Array.from({ length: 18 }, (_, idx) => buildThreatEvent(idx));
}

function buildTimeline(): TimelinePoint[] {
  const points: TimelinePoint[] = [];
  const now = new Date();

  for (let idx = 23; idx >= 0; idx -= 1) {
    const date = new Date(now.getTime() - idx * 60 * 60 * 1000);
    points.push({
      hour: date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      all: Math.floor(18 + Math.random() * 20),
      critical: Math.floor(2 + Math.random() * 8),
      resolved: Math.floor(6 + Math.random() * 14),
    });
  }

  return points;
}

function severityClass(severity: Severity): string {
  if (severity === "critical") {
    return "text-rose-300 border-rose-500/50 bg-rose-500/10";
  }
  if (severity === "warning") {
    return "text-amber-200 border-amber-400/50 bg-amber-500/10";
  }
  return "text-emerald-200 border-emerald-400/40 bg-emerald-500/10";
}

export default function ThreatIntelPage() {
  const [feed, setFeed] = useState<ThreatEvent[]>(() => buildInitialFeed());
  const [timeline, setTimeline] = useState<TimelinePoint[]>(() =>
    buildTimeline(),
  );
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>("all");
  const [selectedRegion, setSelectedRegion] = useState<string>("Global");
  const [isFeedPaused, setIsFeedPaused] = useState(false);
  const [animatedThreatsBlocked, setAnimatedThreatsBlocked] = useState(0);
  const [scanTimestamp, setScanTimestamp] = useState(new Date().toISOString());
  const feedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setFeed((prev) => {
        const next = [buildThreatEvent(prev.length + 1), ...prev].slice(0, 120);
        return next;
      });
      setTimeline((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (!last) {
          return prev;
        }
        const event = buildThreatEvent();
        const increment = event.severity === "critical" ? 2 : 1;
        next[next.length - 1] = {
          ...last,
          all: last.all + increment,
          critical: last.critical + (event.severity === "critical" ? 1 : 0),
          resolved: last.resolved + (event.resolved ? 1 : 0),
        };

        return next;
      });
      setScanTimestamp(new Date().toISOString());
    }, 2400);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!feedRef.current || isFeedPaused) {
      return;
    }
    feedRef.current.scrollTo({ top: 0, behavior: "smooth" });
  }, [feed, isFeedPaused]);

  const metrics = useMemo(() => {
    const threatsBlockedToday =
      feed.filter((event) => event.severity === "critical").length * 3;
    const trustScoreAverage =
      feed.reduce((acc, event) => {
        if (event.severity === "verified") {
          return acc + 99;
        }
        if (event.severity === "warning") {
          return acc + 82;
        }
        return acc + 58;
      }, 0) / Math.max(feed.length, 1);

    const activeInvestigations = feed.filter(
      (event) => event.severity !== "verified" && !event.resolved,
    ).length;

    return {
      threatsBlockedToday,
      trustScoreAverage,
      activeInvestigations,
    };
  }, [feed]);

  useEffect(() => {
    const target = metrics.threatsBlockedToday;
    setAnimatedThreatsBlocked((current) => {
      if (current > target) {
        return target;
      }
      return current;
    });

    const timer = window.setInterval(() => {
      setAnimatedThreatsBlocked((current) => {
        if (current >= target) {
          window.clearInterval(timer);
          return target;
        }
        return Math.min(
          target,
          current + Math.max(1, Math.floor((target - current) / 6)),
        );
      });
    }, 45);

    return () => window.clearInterval(timer);
  }, [metrics.threatsBlockedToday]);

  const regionStats = useMemo(() => {
    const base =
      selectedRegion === "Global"
        ? feed
        : feed.filter((event) => event.region === selectedRegion);
    const critical = base.filter(
      (event) => event.severity === "critical",
    ).length;
    const warning = base.filter((event) => event.severity === "warning").length;
    const verified = base.filter(
      (event) => event.severity === "verified",
    ).length;

    return {
      total: base.length,
      critical,
      warning,
      verified,
    };
  }, [feed, selectedRegion]);

  const mapMarkers = useMemo(() => {
    return feed.slice(0, 64).map((event) => ({
      id: event.id,
      coordinates: [event.lng, event.lat] as [number, number],
      severity: event.severity,
    }));
  }, [feed]);

  const clusteredRegions = useMemo(() => {
    return REGIONS.map((region) => {
      const events = feed.filter((event) => event.region === region.name);
      const critical = events.filter(
        (event) => event.severity === "critical",
      ).length;
      const warning = events.filter(
        (event) => event.severity === "warning",
      ).length;
      return {
        ...region,
        critical,
        warning,
        score: critical * 2 + warning,
      };
    }).sort((a, b) => b.score - a.score);
  }, [feed]);

  const timelineData = useMemo(() => {
    if (timelineFilter === "critical") {
      return timeline.map((point) => ({ ...point, visible: point.critical }));
    }
    if (timelineFilter === "resolved") {
      return timeline.map((point) => ({ ...point, visible: point.resolved }));
    }
    return timeline.map((point) => ({ ...point, visible: point.all }));
  }, [timeline, timelineFilter]);

  const timelineSpikes = useMemo(() => {
    return timelineData
      .filter((point) => point.critical >= 8)
      .map((point) => ({ hour: point.hour, value: point.visible }));
  }, [timelineData]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-black px-4 pb-6 pt-5 text-slate-100 md:px-6 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,#00e0ff16_0%,#020202_45%,#000_100%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-20 [background:repeating-linear-gradient(to_bottom,rgba(13,255,181,0.08)_0px,rgba(13,255,181,0.08)_1px,transparent_2px,transparent_4px)]" />

      <div className="relative z-10 mx-auto w-full max-w-[1800px] font-['Space_Mono','IBM_Plex_Mono',monospace]">
        <div className="mb-4 flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <div>
            <p className="text-xs uppercase tracking-[0.35em] text-cyan-300/80">
              CarbonShield Threat Command
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-wide text-cyan-100 md:text-3xl">
              SOC Threat Intelligence Dashboard
            </h1>
          </div>
          <div className="rounded-md border border-cyan-400/40 bg-cyan-500/5 px-3 py-2 text-xs text-cyan-100">
            Live scan heartbeat: {new Date(scanTimestamp).toLocaleTimeString()}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <motion.div
            id="demo-threat-dashboard"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-4"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-emerald-200/85">
              Threats Blocked Today
            </p>
            <p className="mt-2 text-3xl font-semibold text-emerald-100">
              {animatedThreatsBlocked}
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="rounded-xl border border-cyan-500/40 bg-cyan-500/5 p-4"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-cyan-100/85">
              Trust Score Average
            </p>
            <div className="mt-3 flex items-center gap-3">
              <div
                className="h-12 w-12 rounded-full"
                style={{
                  background: `conic-gradient(#00f7ff ${metrics.trustScoreAverage * 3.6}deg, #123541 0deg)`,
                }}
              >
                <div className="m-[4px] flex h-10 w-10 items-center justify-center rounded-full bg-black text-[11px] text-cyan-100">
                  {metrics.trustScoreAverage.toFixed(1)}
                </div>
              </div>
              <p className="text-xl text-cyan-50">
                {metrics.trustScoreAverage.toFixed(1)}%
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="rounded-xl border border-indigo-500/45 bg-indigo-500/10 p-4"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-indigo-200/85">
              Active Investigations
            </p>
            <p className="mt-2 text-3xl font-semibold text-indigo-50">
              {metrics.activeInvestigations}
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="rounded-xl border border-emerald-400/45 bg-emerald-500/10 p-4"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-emerald-200/85">
              System Status
            </p>
            <p className="mt-2 text-lg font-medium text-emerald-100">
              ALL SYSTEMS OPERATIONAL
            </p>
          </motion.div>
        </div>

        <div className="mt-4 grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)_330px]">
          <section className="rounded-xl border border-slate-700/80 bg-slate-950/80 p-3 xl:row-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm uppercase tracking-[0.2em] text-cyan-100">
                Live Threat Feed
              </h2>
              <span className="text-[11px] text-slate-300/80">
                Stream: LIVE
              </span>
            </div>

            <div
              ref={feedRef}
              onMouseEnter={() => setIsFeedPaused(true)}
              onMouseLeave={() => setIsFeedPaused(false)}
              className="h-[580px] overflow-y-auto pr-1"
            >
              <div className="space-y-2">
                {feed.map((event) => (
                  <motion.div
                    key={event.id}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={`rounded-md border px-3 py-2 ${severityClass(event.severity)}`}
                  >
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.18em]">
                      <span>
                        {new Date(event.timestamp).toLocaleTimeString()}
                      </span>
                      <span>{event.severity}</span>
                    </div>
                    <p className="mt-1 text-xs leading-snug text-slate-100">
                      {event.eventType}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-300">
                      {event.wallet} • {event.region}
                    </p>
                  </motion.div>
                ))}
              </div>
            </div>

            <p className="mt-3 text-[10px] uppercase tracking-[0.18em] text-slate-400">
              {isFeedPaused ? "Feed paused" : "Auto-scroll active"}
            </p>
          </section>

          <section className="rounded-xl border border-cyan-600/40 bg-slate-950/80 p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm uppercase tracking-[0.2em] text-cyan-100">
                Global Threat Map
              </h2>
              <div className="rounded-md border border-cyan-400/40 bg-cyan-500/5 px-2 py-1 text-[11px] text-cyan-100">
                Region focus: {selectedRegion}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-black/60 p-2">
              <ComposableMap
                projectionConfig={{ scale: 155 }}
                style={{ width: "100%", height: "380px" }}
              >
                <Geographies geography={WORLD_MAP_TOPO_JSON}>
                  {({ geographies }) =>
                    geographies.map((geo) => (
                      <Geography
                        key={geo.rsmKey}
                        geography={geo}
                        fill="#06121a"
                        stroke="#1d3340"
                        strokeWidth={0.45}
                        style={{
                          default: { outline: "none", cursor: "pointer" },
                          hover: { fill: "#0a2230", outline: "none" },
                          pressed: { fill: "#0a2230", outline: "none" },
                        }}
                        onClick={() => {
                          const name = String(geo.properties.NAME ?? "Global");
                          const knownRegion = REGIONS.find((region) =>
                            name.includes(region.name.split(" ")[0]),
                          );
                          setSelectedRegion(knownRegion?.name ?? "Global");
                        }}
                      />
                    ))
                  }
                </Geographies>

                {clusteredRegions
                  .filter((region) => region.score > 0)
                  .map((region) => (
                    <Marker
                      key={`${region.name}-cluster`}
                      coordinates={[region.lng, region.lat]}
                    >
                      <circle
                        r={Math.max(6, Math.min(15, 4 + region.score))}
                        fill="rgba(239, 68, 68, 0.20)"
                        stroke="rgba(248,113,113,0.6)"
                        strokeWidth={1.1}
                      />
                    </Marker>
                  ))}

                {mapMarkers.map((marker) => (
                  <Marker key={marker.id} coordinates={marker.coordinates}>
                    <circle
                      r={
                        marker.severity === "critical"
                          ? 4.5
                          : marker.severity === "warning"
                            ? 3.5
                            : 2.8
                      }
                      fill={
                        marker.severity === "critical"
                          ? "#fb7185"
                          : marker.severity === "warning"
                            ? "#facc15"
                            : "#4ade80"
                      }
                      opacity={0.85}
                    >
                      <animate
                        attributeName="r"
                        from={marker.severity === "critical" ? "4" : "2.5"}
                        to={marker.severity === "critical" ? "10" : "6"}
                        dur="1.4s"
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="opacity"
                        from="0.9"
                        to="0.2"
                        dur="1.4s"
                        repeatCount="indefinite"
                      />
                    </circle>
                  </Marker>
                ))}
              </ComposableMap>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-4">
              <div className="rounded-md border border-slate-700 bg-slate-900/70 p-2">
                <p className="text-[10px] uppercase tracking-[0.18em] text-slate-400">
                  Total
                </p>
                <p className="mt-1 text-lg text-slate-100">
                  {regionStats.total}
                </p>
              </div>
              <div className="rounded-md border border-rose-500/40 bg-rose-500/10 p-2">
                <p className="text-[10px] uppercase tracking-[0.18em] text-rose-200">
                  Critical
                </p>
                <p className="mt-1 text-lg text-rose-100">
                  {regionStats.critical}
                </p>
              </div>
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2">
                <p className="text-[10px] uppercase tracking-[0.18em] text-amber-200">
                  Suspicious
                </p>
                <p className="mt-1 text-lg text-amber-100">
                  {regionStats.warning}
                </p>
              </div>
              <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-2">
                <p className="text-[10px] uppercase tracking-[0.18em] text-emerald-200">
                  Verified
                </p>
                <p className="mt-1 text-lg text-emerald-100">
                  {regionStats.verified}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-indigo-500/40 bg-slate-950/80 p-3">
            <h2 className="mb-3 text-sm uppercase tracking-[0.2em] text-indigo-100">
              AI Model Status
            </h2>
            <div className="space-y-3">
              {MODEL_CARDS.map((model) => (
                <div
                  key={model.name}
                  className="rounded-lg border border-indigo-400/30 bg-indigo-500/5 p-3"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-indigo-50">{model.name}</p>
                    <p className="text-xs text-emerald-300">ONLINE ●</p>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    Accuracy {model.accuracy.toFixed(1)}%
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>Uptime {model.uptime.toFixed(2)}%</span>
                    <span>
                      Last scan {new Date(scanTimestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-cyan-700/40 bg-slate-950/80 p-3 xl:col-span-2">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm uppercase tracking-[0.2em] text-cyan-100">
                Anomaly Timeline (24h)
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTimelineFilter("all")}
                  className={`rounded px-2 py-1 text-xs ${timelineFilter === "all" ? "bg-cyan-400/20 text-cyan-100" : "bg-slate-800 text-slate-300"}`}
                >
                  All Events
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineFilter("critical")}
                  className={`rounded px-2 py-1 text-xs ${timelineFilter === "critical" ? "bg-rose-400/20 text-rose-100" : "bg-slate-800 text-slate-300"}`}
                >
                  Critical Only
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineFilter("resolved")}
                  className={`rounded px-2 py-1 text-xs ${timelineFilter === "resolved" ? "bg-emerald-400/20 text-emerald-100" : "bg-slate-800 text-slate-300"}`}
                >
                  Resolved
                </button>
              </div>
            </div>

            <div className="h-[270px] w-full">
              <ResponsiveContainer>
                <AreaChart data={timelineData}>
                  <defs>
                    <linearGradient id="threatFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00d9ff" stopOpacity={0.7} />
                      <stop
                        offset="95%"
                        stopColor="#00d9ff"
                        stopOpacity={0.08}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" stroke="#183042" />
                  <XAxis
                    dataKey="hour"
                    tick={{ fill: "#9fcbe3", fontSize: 11 }}
                    stroke="#1c465c"
                  />
                  <YAxis
                    tick={{ fill: "#9fcbe3", fontSize: 11 }}
                    stroke="#1c465c"
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#020810",
                      border: "1px solid #1f5266",
                      color: "#d2f5ff",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="visible"
                    stroke="#00d9ff"
                    fill="url(#threatFill)"
                    strokeWidth={2}
                  />
                  {timelineSpikes.map((spike) => (
                    <ReferenceDot
                      key={`spike-${spike.hour}`}
                      x={spike.hour}
                      y={spike.value}
                      r={4}
                      fill="#fb7185"
                      stroke="#fecdd3"
                      label={{
                        value: "Spike",
                        position: "top",
                        fill: "#fecdd3",
                        fontSize: 10,
                      }}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
