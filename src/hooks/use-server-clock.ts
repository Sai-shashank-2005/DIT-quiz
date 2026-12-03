"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { computeRemainingSeconds } from "@/lib/quiz/state-machine";

interface ClockAnchor {
  serverMs: number;
  perfMs: number;
}

export function useServerClock() {
  const anchorRef = useRef<ClockAnchor | null>(null);
  const [synced, setSynced] = useState(false);

  const sync = useCallback(async () => {
    try {
      const t0 = performance.now();
      const res = await fetch("/api/time", { cache: "no-store" });
      const t1 = performance.now();
      if (!res.ok) return;
      const data = (await res.json()) as { serverNowMs?: number };
      if (typeof data.serverNowMs === "number") {
        // Midpoint compensation approximates one-way latency
        const rtt = Math.max(0, t1 - t0);
        anchorRef.current = {
          serverMs: data.serverNowMs + rtt / 2,
          perfMs: t1,
        };
        setSynced(true);
      }
    } catch {
      // Keep last known anchor; next sync retries
    }
  }, []);

  useEffect(() => {
    void sync();
    const interval = setInterval(() => {
      void sync();
    }, 30_000);

    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        void sync();
      }
    };
    const handleOnline = () => {
      void sync();
    };

    document.addEventListener("visibilitychange", handleVisible);
    window.addEventListener("online", handleOnline);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("online", handleOnline);
    };
  }, [sync]);

  const getEstimatedServerNowMs = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return Date.now();
    return anchor.serverMs + (performance.now() - anchor.perfMs);
  }, []);

  return { synced, sync, getEstimatedServerNowMs };
}

export function useCountdown(closesAtMs: number | null) {
  const { synced, getEstimatedServerNowMs } = useServerClock();
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    computeRemainingSeconds(closesAtMs, Date.now()),
  );

  useEffect(() => {
    if (!closesAtMs) {
      setRemainingSec(0);
      return;
    }

    const update = () => {
      setRemainingSec(
        computeRemainingSeconds(closesAtMs, getEstimatedServerNowMs()),
      );
    };

    update();
    const timer = setInterval(update, 250);
    const onVis = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [closesAtMs, synced, getEstimatedServerNowMs]);

  return {
    remainingSec,
    expired: closesAtMs !== null && remainingSec <= 0,
    clockSynced: synced,
  };
}
