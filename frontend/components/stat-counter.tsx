"use client";

import { useEffect, useMemo, useState } from "react";

export function StatCounter({
  label,
  target,
  suffix = "",
}: {
  label: string;
  target: number;
  suffix?: string;
}) {
  const [mounted, setMounted] = useState(false);
  const [value, setValue] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    let raf = 0;
    const start = performance.now();
    const duration = 1200;

    const tick = (time: number) => {
      const progress = Math.min(1, (time - start) / duration);
      setValue(Math.floor(target * progress));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, mounted]);

  const formatted = useMemo(() => value.toLocaleString(), [value]);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
      <p className="text-xs uppercase tracking-[0.18em] text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold text-[#00ff87]">
        {formatted}
        {suffix}
      </p>
    </div>
  );
}
