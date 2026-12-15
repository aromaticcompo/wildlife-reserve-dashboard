import { useEffect, useState } from "react";
import { startPolling } from "./polling";

export function useReports<T>(url: string, poll = false) {
  const [snapshot, setSnapshot] = useState<{ url: string; data: T; now: number }>();
  const [failure, setFailure] = useState<{ url: string; status?: number }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => startPolling<T>(url, poll, {
    // Wrapped: window.fetch throws "Illegal invocation" when called as deps.fetch().
    fetch: (input, init) => fetch(input, init),
    setInterval: (tick, ms) => window.setInterval(tick, ms),
    clearInterval: timer => window.clearInterval(timer),
    isHidden: () => document.hidden,
    subscribe(tick) {
      document.addEventListener("visibilitychange", tick);
      return () => document.removeEventListener("visibilitychange", tick);
    },
  }, data => {
    setSnapshot({ url, data, now: Date.now() });
    setFailure(undefined);
  }, status => setFailure({ url, status })), [url, poll, attempt]);

  return {
    snapshot: snapshot?.url === url ? snapshot : undefined,
    failed: failure?.url === url,
    notFound: failure?.url === url && failure.status === 404,
    retry() {
      setFailure(undefined);
      setAttempt(n => n + 1);
    },
  };
}
