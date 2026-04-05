"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { AlertTriangle, Mic, ShieldAlert, Siren } from "lucide-react";
import { toast } from "sonner";

import { verifyVoice } from "@/lib/api";
import type { VoiceVerificationResult } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const MAX_SECONDS = 60;

export function VoiceVerifier({
  imageAiScore,
  creditId,
}: {
  imageAiScore?: number;
  creditId?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const [claimText, setClaimText] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(MAX_SECONDS);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !isRecording) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          stopRecording();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRecording, mounted]);

  useEffect(() => {
    if (!mounted || !isRecording) {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
      return;
    }

    const draw = () => {
      const canvas = canvasRef.current;
      const analyser = analyserRef.current;
      if (!canvas || !analyser) {
        rafRef.current = requestAnimationFrame(draw);
        return;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        rafRef.current = requestAnimationFrame(draw);
        return;
      }

      const width = canvas.width;
      const height = canvas.height;
      const data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteTimeDomainData(data);

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "rgba(8, 18, 36, 0.7)";
      ctx.fillRect(0, 0, width, height);

      ctx.lineWidth = 2;
      ctx.strokeStyle = "#00ff87";
      ctx.beginPath();

      const sliceWidth = width / data.length;
      let x = 0;
      for (let i = 0; i < data.length; i += 1) {
        const v = data[i] / 128.0;
        const y = (v * height) / 2;
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
        x += sliceWidth;
      }

      ctx.lineTo(width, height / 2);
      ctx.stroke();

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [isRecording, mounted]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!audioBlob) {
        throw new Error("Please record audio before analysis.");
      }
      if (!claimText.trim()) {
        throw new Error("Please add claim text before analysis.");
      }

      const formData = new FormData();
      formData.append("audio", audioBlob, "claim-audio.webm");
      formData.append("claim_text", claimText);
      if (typeof imageAiScore === "number") {
        formData.append("image_ai_score", String(imageAiScore));
      }
      if (creditId) {
        formData.append("credit_id", creditId);
      }

      return verifyVoice(formData);
    },
    onSuccess: () => {
      toast.success("Voice authenticity analysis completed");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Voice analysis failed",
      );
    },
  });

  const result = mutation.data as VoiceVerificationResult | undefined;
  const deceptionScore = result?.analysis.deception_score ?? 0;
  const verdict = result?.analysis.verdict ?? "SUSPICIOUS";
  const mintBlocked = deceptionScore > 70;

  const verdictBadge = useMemo(() => {
    if (verdict === "CREDIBLE") return <Badge>CREDIBLE</Badge>;
    if (verdict === "LIKELY_FRAUDULENT")
      return <Badge variant="danger">FRAUDULENT</Badge>;
    return <Badge variant="warning">SUSPICIOUS</Badge>;
  }, [verdict]);

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const context = new AudioContext();
      audioContextRef.current = context;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      analyserRef.current = analyser;

      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setAudioBlob(blob);
      };

      setSecondsLeft(MAX_SECONDS);
      recorder.start();
      setIsRecording(true);
      toast.message("Recording started");
    } catch {
      toast.error("Microphone access denied or unavailable");
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    analyserRef.current = null;
    audioContextRef.current?.close().catch(() => {
      // Ignore close errors.
    });
    audioContextRef.current = null;
    setIsRecording(false);
  }

  return (
    <Card className="relative overflow-hidden border-emerald-300/20 bg-gradient-to-br from-[#081225]/90 via-[#0a1a2e]/80 to-[#061322]/90">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(0,255,135,0.16),transparent_40%),radial-gradient(circle_at_90%_20%,rgba(0,195,255,0.18),transparent_38%)]" />
      <CardHeader className="relative">
        <CardTitle className="flex items-center gap-2 text-2xl">
          <ShieldAlert className="h-6 w-6 text-emerald-300" />
          Voice Authenticity Analyzer
        </CardTitle>
      </CardHeader>
      <CardContent className="relative space-y-6">
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.15em] text-slate-400">
            Claim Narrative
          </p>
          <textarea
            value={claimText}
            onChange={(event) => setClaimText(event.target.value)}
            placeholder="Describe exactly what sustainability activity was completed..."
            className="h-28 w-full rounded-xl border border-white/15 bg-black/30 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400/70"
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <div className="space-y-3">
            <motion.button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              whileTap={{ scale: 0.96 }}
              className={`relative mx-auto grid h-40 w-40 place-items-center rounded-full border ${
                isRecording
                  ? "border-rose-300/70 bg-rose-500/20"
                  : "border-emerald-300/60 bg-emerald-500/20"
              }`}
            >
              {isRecording ? (
                <motion.span
                  className="absolute inset-0 rounded-full border border-rose-300/50"
                  animate={{ scale: [1, 1.25, 1], opacity: [0.7, 0.15, 0.7] }}
                  transition={{ duration: 1.2, repeat: Infinity }}
                />
              ) : null}
              <Mic
                className={`h-10 w-10 ${isRecording ? "text-rose-200" : "text-emerald-100"}`}
              />
            </motion.button>
            <p className="text-center text-sm text-slate-300">
              {isRecording
                ? `Recording... ${secondsLeft}s left`
                : "Tap to record (max 60s)"}
            </p>
          </div>

          <div className="space-y-3">
            <canvas
              ref={canvasRef}
              width={720}
              height={130}
              className="h-[130px] w-full rounded-xl border border-white/15 bg-black/35"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => mutation.mutate()}
                disabled={mutation.isPending || !audioBlob}
              >
                {mutation.isPending
                  ? "Analyzing Voice..."
                  : "Analyze Authenticity"}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setAudioBlob(null);
                  setClaimText("");
                  mutation.reset();
                }}
              >
                Reset
              </Button>
            </div>
            {audioBlob ? (
              <p className="text-xs text-emerald-300">
                Audio captured and ready for analysis
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-white/15 bg-black/35 p-4">
            <p className="text-xs uppercase tracking-[0.15em] text-slate-400">
              Deception Score
            </p>
            <div className="mt-3 grid place-items-center">
              <svg className="h-36 w-36 -rotate-90" viewBox="0 0 120 120">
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
                  stroke={
                    deceptionScore > 70
                      ? "#fb7185"
                      : deceptionScore > 45
                        ? "#f59e0b"
                        : "#00ff87"
                  }
                  strokeWidth={10}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={327}
                  style={{ strokeDashoffset: 327 }}
                  initial={{ strokeDashoffset: 327 }}
                  animate={{
                    strokeDashoffset: 327 - (327 * deceptionScore) / 100,
                  }}
                  transition={{ duration: 1.5, ease: "easeOut" }}
                />
              </svg>
              <div className="-mt-20 text-center">
                <p className="text-3xl font-semibold">
                  {Math.round(deceptionScore)}
                </p>
                <p className="text-xs text-slate-400">0-100</p>
              </div>
            </div>
            <div className="mt-3">{verdictBadge}</div>
          </div>

          <div className="rounded-xl border border-white/15 bg-black/35 p-4 lg:col-span-2">
            <p className="text-xs uppercase tracking-[0.15em] text-slate-400">
              Red Flags
            </p>
            <ul className="mt-2 space-y-2 text-sm text-slate-200">
              {(result?.analysis.red_flags.length
                ? result.analysis.red_flags
                : ["No major red flags detected yet"]
              ).map((flag) => (
                <li key={flag} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-300" />
                  <span>{flag}</span>
                </li>
              ))}
            </ul>

            {result?.analysis.reasoning ? (
              <p className="mt-4 text-sm text-slate-300">
                {result.analysis.reasoning}
              </p>
            ) : null}
          </div>
        </div>

        <div className="rounded-xl border border-white/15 bg-black/35 p-4">
          <p className="text-xs uppercase tracking-[0.15em] text-slate-400">
            Composite Trust Score
          </p>
          <p className="mt-2 text-3xl font-semibold text-emerald-300">
            {result?.composite_trust_score ?? 0}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              disabled={mintBlocked || !result}
              className="disabled:opacity-40"
            >
              Mint with Voice Proof
            </Button>
            {mintBlocked ? (
              <div className="inline-flex items-center gap-2 rounded-md border border-rose-300/40 bg-rose-500/15 px-3 py-2 text-sm text-rose-200">
                <Siren className="h-4 w-4" />
                Mint disabled: start appeal process with additional evidence.
              </div>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
