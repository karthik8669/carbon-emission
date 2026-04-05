"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Leaf, ShieldCheck, Sparkles } from "lucide-react";

import { StatCounter } from "@/components/stat-counter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchDashboardData } from "@/lib/api";

const features = [
  {
    icon: ShieldCheck,
    title: "AI Tamper Detection",
    text: "Vision models and anomaly engines screen evidence before credits are minted.",
  },
  {
    icon: Leaf,
    title: "Tokenized Climate Assets",
    text: "Every verified action can be minted into traceable on-chain carbon credit NFTs.",
  },
  {
    icon: Sparkles,
    title: "Autonomous Fraud Watch",
    text: "Continuous wallet behavior analysis flags suspicious trading loops in real-time.",
  },
];

export default function HomePage() {
  const statsQuery = useQuery({
    queryKey: ["landing-stats"],
    queryFn: fetchDashboardData,
  });

  const statFallback = [
    { label: "Credits Verified", value: 12480, suffix: "" },
    { label: "Fraud Prevented", value: 319, suffix: "" },
    { label: "CO2 Offset", value: 45921, suffix: " t" },
  ];

  const statData = statsQuery.data
    ? [
        { label: "Credits Verified", value: 12480, suffix: "" },
        { label: "Fraud Prevented", value: 319, suffix: "" },
        { label: "CO2 Offset", value: 45921, suffix: " t" },
      ]
    : statFallback;

  return (
    <main className="relative overflow-hidden px-6 py-12 md:px-10">
      <div className="mx-auto max-w-6xl">
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="relative rounded-3xl border border-white/10 bg-white/5 p-8 backdrop-blur-2xl md:p-12"
        >
          <p className="inline-flex rounded-full border border-emerald-400/40 bg-emerald-400/15 px-4 py-1 text-xs uppercase tracking-[0.2em] text-emerald-200">
            CarbonShield AI
          </p>
          <h1 className="mt-6 max-w-4xl text-4xl font-semibold leading-tight md:text-6xl">
            The World&apos;s First AI-Secured Carbon Credit Platform
          </h1>
          <p className="mt-5 max-w-3xl text-lg text-slate-300">
            Cyber-trust meets ecological impact. Verify activities, prevent
            fraud, and launch transparent climate assets.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/dashboard">
              <Button size="lg">Connect Wallet</Button>
            </Link>
            <Link href="/verify">
              <Button size="lg" variant="outline">
                Start Verification
              </Button>
            </Link>
          </div>
        </motion.section>

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          {(statsQuery.isError ? statFallback : statData).map((item) => (
            <StatCounter
              key={item.label}
              label={item.label}
              target={item.value}
              suffix={item.suffix}
            />
          ))}
        </section>

        <section className="mt-10 grid gap-4 md:grid-cols-3">
          {features.map((feature, idx) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.1, duration: 0.5 }}
            >
              <Card>
                <CardHeader>
                  <feature.icon className="h-6 w-6 text-emerald-300" />
                  <CardTitle>{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-300">{feature.text}</p>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </section>
      </div>
    </main>
  );
}
