"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useMutation, useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Leaf, Sun, TreePine, Wind } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { VoiceVerifier } from "@/components/VoiceVerifier";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { analyzeAnomaly, verifyImage } from "@/lib/api";
import type { VerificationCertificate } from "@/lib/types";

const activityOptions = [
  { value: "TREE_PLANTING", label: "Tree Planting", icon: TreePine },
  { value: "SOLAR", label: "Solar", icon: Sun },
  { value: "WIND", label: "Wind", icon: Wind },
  { value: "REFORESTATION", label: "Reforestation", icon: Leaf },
];

export default function VerifyPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [activity, setActivity] = useState("TREE_PLANTING");
  const [lat, setLat] = useState("37.7749");
  const [lng, setLng] = useState("-122.4194");

  const anomalyQuery = useQuery({
    queryKey: ["verify-anomaly-preview"],
    queryFn: () => analyzeAnomaly("0x72a4f9Ec01"),
  });
  const anomalyData = anomalyQuery.data;

  const mutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Please upload an image first");
      const formData = new FormData();
      formData.append("image", file);
      formData.append("activity_type", activity);
      formData.append("location_lat", lat);
      formData.append("location_lng", lng);
      return verifyImage(formData);
    },
  });

  const confidence = useMemo(() => {
    const result = mutation.data as VerificationCertificate | undefined;
    if (!result) return 0;
    return Math.max(
      0,
      Math.min(100, Math.round(result.ai_result.confidence * 100)),
    );
  }, [mutation.data]);

  const verified = mutation.data?.ai_result?.is_authentic ?? false;

  const onSelectFile = (selected?: File | null) => {
    if (!selected) return;
    setFile(selected);
    const src = URL.createObjectURL(selected);
    setPreview(src);
  };

  return (
    <AppShell title="Verify Activity">
      <section className="grid gap-4 lg:grid-cols-2">
        <Card id="demo-verify-upload">
          <CardHeader>
            <CardTitle>Proof Upload</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <label
              htmlFor="proof-upload"
              onDrop={(e) => {
                e.preventDefault();
                onSelectFile(e.dataTransfer.files?.[0]);
              }}
              onDragOver={(e) => e.preventDefault()}
              className="flex h-56 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-white/25 bg-white/5 text-center"
            >
              <p className="text-sm text-slate-300">
                Drag & drop proof image here
              </p>
              <p className="mt-1 text-xs text-slate-500">or click to browse</p>
              <input
                id="proof-upload"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => onSelectFile(e.target.files?.[0])}
              />
            </label>

            {preview ? (
              <Image
                src={preview}
                alt="Upload preview"
                width={1200}
                height={420}
                unoptimized
                className="h-52 w-full rounded-2xl object-cover"
              />
            ) : (
              <div className="h-52 rounded-2xl border border-white/10 bg-slate-950/50" />
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <p className="mb-2 text-xs uppercase tracking-[0.15em] text-slate-400">
                  Activity Type
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {activityOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setActivity(option.value)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                        activity === option.value
                          ? "border-emerald-300/60 bg-emerald-400/15 text-emerald-200"
                          : "border-white/15 bg-white/5 text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      <option.icon className="h-4 w-4" />
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs uppercase tracking-[0.15em] text-slate-400">
                  Latitude
                </p>
                <Input value={lat} onChange={(e) => setLat(e.target.value)} />
              </div>
              <div>
                <p className="mb-2 text-xs uppercase tracking-[0.15em] text-slate-400">
                  Longitude
                </p>
                <Input value={lng} onChange={(e) => setLng(e.target.value)} />
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/10">
              <iframe
                title="Map preview"
                className="h-52 w-full"
                src={`https://maps.google.com/maps?q=${lat},${lng}&z=12&output=embed`}
              />
            </div>

            <Button
              className="w-full"
              onClick={() => mutation.mutate()}
              disabled={mutation.isPending}
            >
              {mutation.isPending ? "Verifying..." : "Run AI Verification"}
            </Button>
            {mutation.isError ? (
              <p className="text-sm text-rose-300">
                Verification failed. Showing fallback-safe UI.
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card id="demo-verify-result">
          <CardHeader>
            <CardTitle>AI Verification Result</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="mx-auto w-48">
              <div className="relative grid place-items-center">
                <svg className="h-44 w-44 -rotate-90" viewBox="0 0 120 120">
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="10"
                    fill="none"
                  />
                  <motion.circle
                    cx={60}
                    cy={60}
                    r={52}
                    stroke={verified ? "#00ff87" : "#f97316"}
                    strokeWidth={10}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={327}
                    style={{ strokeDashoffset: 327 }}
                    initial={{ strokeDashoffset: 327 }}
                    animate={{
                      strokeDashoffset: 327 - (327 * confidence) / 100,
                    }}
                    transition={{ duration: 1.5, ease: "easeOut" }}
                  />
                </svg>
                <div className="absolute text-center">
                  <p className="text-3xl font-semibold">{confidence}%</p>
                  <p className="text-xs text-slate-400">Authenticity</p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.15em] text-slate-400">
                Fraud Indicators
              </p>
              <ul className="mt-2 space-y-1 text-sm text-slate-200">
                {(
                  mutation.data?.ai_result.fraud_indicators ?? [
                    "No indicators available yet",
                  ]
                ).map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.15em] text-slate-400">
                  Carbon Estimation
                </p>
                <p className="mt-2 text-xl text-emerald-300">
                  {mutation.data?.ai_result.carbon_estimate_tons ?? 0} tons
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.15em] text-slate-400">
                  Anomaly Sentinel
                </p>
                {anomalyQuery.isLoading ? (
                  <p className="mt-2 text-sm text-slate-400">
                    Scanning wallet behavior...
                  </p>
                ) : anomalyQuery.isError ? (
                  <p className="mt-2 text-sm text-amber-300">
                    Sentinel unavailable, continue with manual review.
                  </p>
                ) : !anomalyData ? (
                  <p className="mt-2 text-sm text-slate-400">
                    Awaiting anomaly score...
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-slate-200">
                    Risk {anomalyData.risk_score}/100 •{" "}
                    {anomalyData.recommendation}
                  </p>
                )}
              </div>
            </div>

            <Button disabled={!verified} className="w-full disabled:opacity-40">
              Mint as NFT
            </Button>
            {verified ? (
              <Badge>Verified</Badge>
            ) : (
              <Badge variant="danger">Flagged for Review</Badge>
            )}
          </CardContent>
        </Card>
      </section>

      <section>
        <VoiceVerifier imageAiScore={confidence} />
      </section>
    </AppShell>
  );
}
