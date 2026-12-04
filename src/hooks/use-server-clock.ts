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
    const initialTimer = setTimeout(() => {
      void sync();
    }, 0);
    // Jittered 25-35s interval avoids synchronized /api/time spikes from 100+ clients
    const intervalMs = 25_000 + Math.floor(Math.random() * 10_000);
    const interval = setInterval(() => {
      void sync();
    }, intervalMs);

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
      clearTimeout(initialTimer);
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
  const [tickNow, setTickNow] = useState<{
    target: number | null;
    remaining: number;
  }>({
    target: null,
    remaining: 0,
  });

  useEffect(() => {
    if (!closesAtMs) return;

    const update = () => {
      setTickNow({
        target: closesAtMs,
        remaining: computeRemainingSeconds(
          closesAtMs,
          getEstimatedServerNowMs(),
        ),
      });
    };

    const initialTimer = setTimeout(update, 0);
    const timer = setInterval(update, 250);
    const onVis = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [closesAtMs, synced, getEstimatedServerNowMs]);

  const syncedTarget = Boolean(closesAtMs && tickNow.target === closesAtMs);
  const remainingSec = syncedTarget ? tickNow.remaining : 0;

  return {
    remainingSec,
    expired: syncedTarget && remainingSec <= 0,
    clockSynced: synced,
  };
}
