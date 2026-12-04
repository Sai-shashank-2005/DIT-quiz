"use client";

import { useCallback, useEffect, useState } from "react";
import { computeRemainingSeconds } from "@/lib/quiz/state-machine";

interface ClockAnchor {
  serverMs: number;
  perfMs: number;
}

let sharedAnchor: ClockAnchor | null = null;
let sharedSynced = false;
let sharedSettled = false;
let inFlightSync: Promise<void> | null = null;
const clockListeners = new Set<() => void>();

function notifyClockListeners() {
  for (const listener of clockListeners) {
    listener();
  }
}

async function syncServerClock(): Promise<void> {
  if (inFlightSync) return inFlightSync;

  inFlightSync = (async () => {
    try {
      const t0 = performance.now();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch("/api/time", {
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const t1 = performance.now();
      if (!res.ok) return;
      const data = (await res.json()) as { serverNowMs?: number };
      if (typeof data.serverNowMs === "number") {
        // Cap half-RTT compensation so serverless cold-starts don't push client ahead of server
        const rtt = Math.max(0, t1 - t0);
        const halfRtt = Math.min(rtt / 2, 1500);
        sharedAnchor = {
          serverMs: data.serverNowMs + halfRtt,
          perfMs: t1,
        };
        sharedSynced = true;
      }
    } catch {
      // Keep last known anchor; next sync retries
    } finally {
      sharedSettled = true;
      inFlightSync = null;
      notifyClockListeners();
    }
  })();

  return inFlightSync;
}

export function getEstimatedServerNowMs(): number {
  if (!sharedAnchor) return Date.now();
  return sharedAnchor.serverMs + (performance.now() - sharedAnchor.perfMs);
}

export function useServerClock() {
  const [state, setState] = useState(() => ({
    synced: sharedSynced,
    settled: sharedSettled,
  }));

  const sync = useCallback(() => syncServerClock(), []);

  useEffect(() => {
    const update = () => {
      setState((prev) =>
        prev.synced === sharedSynced && prev.settled === sharedSettled
          ? prev
          : { synced: sharedSynced, settled: sharedSettled },
      );
    };
    clockListeners.add(update);

    const initialTimer = setTimeout(() => {
      if (!sharedSynced) {
        void sync();
      }
    }, 0);
    // Jittered 35-45s interval avoids synchronized /api/time spikes from 100+ clients
    const intervalMs = 35_000 + Math.floor(Math.random() * 10_000);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void sync();
      }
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
      clockListeners.delete(update);
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("online", handleOnline);
    };
  }, [sync]);

  return {
    synced: state.synced,
    settled: state.settled,
    sync,
    getEstimatedServerNowMs,
  };
}

export function useCountdown(closesAtMs: number | null) {
  const { synced, settled } = useServerClock();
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
  }, [closesAtMs, synced]);

  const syncedTarget = Boolean(closesAtMs && tickNow.target === closesAtMs);
  const remainingSec = syncedTarget ? tickNow.remaining : 0;

  return {
    remainingSec,
    // Wait until initial /api/time check settles so local clock skew doesn't falsely expire Q1
    expired: settled && syncedTarget && remainingSec <= 0,
    clockSynced: synced,
  };
}
