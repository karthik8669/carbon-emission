"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import { Pause, Play, RotateCcw, SkipBack, SkipForward, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type DemoStep = {
  title: string;
  route: string;
  selector: string;
  durationSec: number;
  talkingPoint: string;
  demoOutcome: string;
};

const DEMO_STEPS: DemoStep[] = [
  {
    title: "Step 1: Threat dashboard",
    route: "/threat-intel",
    selector: "#demo-threat-dashboard",
    durationSec: 60,
    talkingPoint:
      "Lead with operational impact: the SOC panel blocked 23 fraud attempts today before minting.",
    demoOutcome: "23 fraud attempts blocked today",
  },
  {
    title: "Step 2: Fake proof submission",
    route: "/verify",
    selector: "#demo-verify-upload",
    durationSec: 120,
    talkingPoint:
      "Show the fake tree image workflow and explain that image + metadata checks run in seconds.",
    demoOutcome: "AI verdict: FRAUDULENT (94% confidence)",
  },
  {
    title: "Step 3: Real proof verification",
    route: "/verify",
    selector: "#demo-verify-result",
    durationSec: 60,
    talkingPoint:
      "Contrast with a real image: trust score rises and the mint gate opens for NFT issuance.",
    demoOutcome: "Verified proof accepted and ready to mint as NFT",
  },
  {
    title: "Step 4: Honeypot trigger",
    route: "/security",
    selector: "#demo-honeypot-map",
    durationSec: 60,
    talkingPoint:
      "Trigger a honeypot attempt and narrate how geo-signals update the fraud heatmap live.",
    demoOutcome: "Fraud map updated with live honeypot trigger",
  },
  {
    title: "Step 5: Solidity audit",
    route: "/audit",
    selector: "#demo-audit-editor",
    durationSec: 60,
    talkingPoint:
      "Paste vulnerable Solidity and highlight instant findings before deployment.",
    demoOutcome: "Critical vulnerabilities detected by AI auditor",
  },
  {
    title: "Step 6: DAO dispute and vote",
    route: "/governance",
    selector: "#demo-governance-active",
    durationSec: 120,
    talkingPoint:
      "Close with transparent governance: dispute raised, quorum tracked, and votes cast on-chain.",
    demoOutcome: "Dispute #1234 is active and voting flow demonstrated",
  },
];

const TOTAL_DEMO_SECONDS = DEMO_STEPS.reduce(
  (acc, step) => acc + step.durationSec,
  0,
);

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export function DemoMode() {
  const router = useRouter();
  const pathname = usePathname();

  const [mounted, setMounted] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(false);

  const [stepIndex, setStepIndex] = useState(0);
  const [stepRemaining, setStepRemaining] = useState(DEMO_STEPS[0].durationSec);
  const [totalRemaining, setTotalRemaining] = useState(TOTAL_DEMO_SECONDS);
  const [resetCountdown, setResetCountdown] = useState<number | null>(null);

  const [highlightRect, setHighlightRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentStep = DEMO_STEPS[stepIndex];
  const stepElapsed = currentStep.durationSec - stepRemaining;
  const stepProgress = Math.min(
    100,
    Math.max(0, (stepElapsed / currentStep.durationSec) * 100),
  );

  const scriptStatus = useMemo(() => {
    if (!isActive) {
      return "Demo idle";
    }
    if (stepProgress < 35) {
      return "Narrating context...";
    }
    if (stepProgress < 70) {
      return "Running scripted action...";
    }
    return currentStep.demoOutcome;
  }, [isActive, stepProgress, currentStep.demoOutcome]);

  useEffect(() => {
    if (!mounted || !isActive) {
      return;
    }
    if (pathname !== currentStep.route) {
      router.push(currentStep.route);
    }
  }, [isActive, currentStep.route, pathname, router, mounted]);

  useEffect(() => {
    if (!mounted || !isActive) {
      setHighlightRect(null);
      return;
    }

    const updateHighlight = () => {
      const target = document.querySelector(currentStep.selector);
      if (!target) {
        setHighlightRect(null);
        return;
      }
      const rect = target.getBoundingClientRect();
      setHighlightRect({
        top: Math.max(10, rect.top - 8),
        left: Math.max(10, rect.left - 8),
        width: rect.width + 16,
        height: rect.height + 16,
      });
    };

    updateHighlight();
    if (typeof window !== "undefined") {
      window.addEventListener("resize", updateHighlight);
      window.addEventListener("scroll", updateHighlight, true);
      const interval = window.setInterval(updateHighlight, 350);

      return () => {
        window.removeEventListener("resize", updateHighlight);
        window.removeEventListener("scroll", updateHighlight, true);
        window.clearInterval(interval);
      };
    }
  }, [isActive, currentStep.selector, pathname, mounted]);

  useEffect(() => {
    if (!isActive || isPaused) {
      return;
    }

    const timer = window.setInterval(() => {
      setStepRemaining((prev) => Math.max(0, prev - 1));
      setTotalRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isActive, isPaused]);

  useEffect(() => {
    if (!isActive || isPaused) {
      return;
    }

    if (stepRemaining > 0) {
      return;
    }

    if (!autoAdvance) {
      return;
    }

    if (stepIndex >= DEMO_STEPS.length - 1) {
      setIsActive(false);
      setIsPaused(false);
      return;
    }

    const nextStep = stepIndex + 1;
    setStepIndex(nextStep);
    setStepRemaining(DEMO_STEPS[nextStep].durationSec);
  }, [isActive, isPaused, stepRemaining, autoAdvance, stepIndex]);

  const startDemo = () => {
    setIsPanelOpen(true);
    setIsActive(true);
    setIsPaused(false);
    setStepIndex(0);
    setStepRemaining(DEMO_STEPS[0].durationSec);
    setTotalRemaining(TOTAL_DEMO_SECONDS);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("carbonshield-demo-active", "1");
    }
  };

  const stopDemo = () => {
    setIsActive(false);
    setIsPaused(false);
    setHighlightRect(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("carbonshield-demo-active");
    }
  };

  const jumpStep = (direction: -1 | 1) => {
    const next = Math.min(
      DEMO_STEPS.length - 1,
      Math.max(0, stepIndex + direction),
    );
    const previousElapsed = DEMO_STEPS[stepIndex].durationSec - stepRemaining;
    const baseElapsed = DEMO_STEPS.slice(0, stepIndex).reduce(
      (acc, step) => acc + step.durationSec,
      0,
    );
    const elapsedUntilNow = baseElapsed + previousElapsed;

    const nextBaseElapsed = DEMO_STEPS.slice(0, next).reduce(
      (acc, step) => acc + step.durationSec,
      0,
    );

    setStepIndex(next);
    setStepRemaining(DEMO_STEPS[next].durationSec);
    setTotalRemaining(
      Math.max(
        0,
        TOTAL_DEMO_SECONDS - Math.max(elapsedUntilNow, nextBaseElapsed),
      ),
    );
  };

  const resetDemo = () => {
    if (resetCountdown !== null) {
      return;
    }
    setResetCountdown(10);

    const timer = window.setInterval(() => {
      setResetCountdown((prev) => {
        if (prev === null) {
          window.clearInterval(timer);
          return null;
        }
        if (prev <= 1) {
          window.clearInterval(timer);
          if (typeof window !== "undefined") {
            window.localStorage.removeItem("carbonshield-demo-active");
            window.localStorage.removeItem("carbonshield-demo-seed");
          }
          setIsActive(false);
          setIsPaused(false);
          setStepIndex(0);
          setStepRemaining(DEMO_STEPS[0].durationSec);
          setTotalRemaining(TOTAL_DEMO_SECONDS);
          setHighlightRect(null);
          router.push("/dashboard");
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  };

  return (
    <>
      {isActive && highlightRect ? (
        <div
          className="pointer-events-none fixed z-[70] rounded-2xl border-2 border-emerald-300 shadow-[0_0_0_9999px_rgba(2,6,23,0.55),0_0_32px_rgba(16,185,129,0.45)]"
          style={{
            top: highlightRect.top,
            left: highlightRect.left,
            width: highlightRect.width,
            height: highlightRect.height,
          }}
        />
      ) : null}

      <button
        type="button"
        onClick={() => setIsPanelOpen((prev) => !prev)}
        className="fixed bottom-4 right-4 z-[75] rounded-full border border-emerald-300/70 bg-emerald-500/25 px-4 py-2 text-xs font-semibold tracking-[0.2em] text-emerald-100 backdrop-blur-md transition hover:bg-emerald-500/35"
      >
        DEMO
      </button>

      {isPanelOpen ? (
        <div className="fixed bottom-20 right-4 z-[80] w-[min(92vw,430px)] rounded-2xl border border-white/15 bg-[#060b17]/95 p-4 text-slate-100 shadow-2xl backdrop-blur-xl">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-emerald-300">
                Guided Judge Demo
              </p>
              <h3 className="mt-1 text-lg font-semibold">
                CarbonShield Demo Mode
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsPanelOpen(false)}
              className="rounded-md border border-white/20 p-1 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>
                {currentStep.title} ({stepIndex + 1}/{DEMO_STEPS.length})
              </span>
              <span>{formatClock(stepRemaining)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-emerald-400 transition-all"
                style={{ width: `${stepProgress}%` }}
              />
            </div>
            <p className="text-xs text-emerald-100">{scriptStatus}</p>
          </div>

          <div className="mt-3 rounded-xl border border-cyan-400/30 bg-cyan-400/5 p-3">
            <p className="text-[11px] uppercase tracking-[0.18em] text-cyan-300">
              Talking Point
            </p>
            <p className="mt-1 text-sm text-cyan-50">
              {currentStep.talkingPoint}
            </p>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {!isActive ? (
              <Button className="h-9" onClick={startDemo}>
                Start 8-minute sequence
              </Button>
            ) : (
              <>
                <Button
                  className="h-9"
                  variant="outline"
                  onClick={() => setIsPaused((prev) => !prev)}
                >
                  {isPaused ? (
                    <>
                      <Play className="mr-1 h-4 w-4" /> Resume
                    </>
                  ) : (
                    <>
                      <Pause className="mr-1 h-4 w-4" /> Pause
                    </>
                  )}
                </Button>
                <Button
                  className="h-9"
                  variant="outline"
                  onClick={() => jumpStep(-1)}
                >
                  <SkipBack className="mr-1 h-4 w-4" /> Prev
                </Button>
                <Button
                  className="h-9"
                  variant="outline"
                  onClick={() => jumpStep(1)}
                >
                  <SkipForward className="mr-1 h-4 w-4" /> Next
                </Button>
                <Button className="h-9" variant="outline" onClick={stopDemo}>
                  End Demo
                </Button>
              </>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-slate-300">
                Kiosk Mode
              </p>
              <p className="text-xs text-slate-400">
                Auto-advance for unattended judging
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAutoAdvance((prev) => !prev)}
              className={`h-6 w-12 rounded-full p-1 transition ${
                autoAdvance ? "bg-emerald-500" : "bg-slate-700"
              }`}
            >
              <span
                className={`block h-4 w-4 rounded-full bg-white transition ${
                  autoAdvance ? "translate-x-6" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <div className="text-xs text-slate-300">
              Sequence remaining:{" "}
              <span className="font-semibold">
                {formatClock(totalRemaining)}
              </span>
            </div>
            <Button variant="outline" className="h-8" onClick={resetDemo}>
              <RotateCcw className="mr-1 h-4 w-4" /> Reset demo data
            </Button>
          </div>

          {resetCountdown !== null ? (
            <div className="mt-2 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
              Reset in {resetCountdown}s. Demo state and local seed data will be
              cleared.
            </div>
          ) : null}

          {!highlightRect && isActive ? (
            <div className="mt-2 rounded-lg border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-100">
              Target UI not found on this screen yet. Navigation is in progress.
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO_STEPS.map((step, idx) => (
              <Badge
                key={step.title}
                variant={idx === stepIndex ? "default" : "muted"}
                className="cursor-pointer"
                onClick={() => {
                  setStepIndex(idx);
                  setStepRemaining(DEMO_STEPS[idx].durationSec);
                  const elapsedBefore = DEMO_STEPS.slice(0, idx).reduce(
                    (acc, item) => acc + item.durationSec,
                    0,
                  );
                  setTotalRemaining(
                    Math.max(0, TOTAL_DEMO_SECONDS - elapsedBefore),
                  );
                }}
              >
                {idx + 1}
              </Badge>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
