import { useEffect, useState } from "react";

export function useReports<T>(url: string | null, poll = false) {
  const [snapshot, setSnapshot] = useState<{ url: string; data: T; now: number }>();
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!url) return;
    const endpoint = url;
    const controller = new AbortController();
    let busy = false;
    async function load() {
      if (busy || (poll && document.hidden)) return;
      busy = true;
      try {
        const response = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data: T = await response.json();
        if (!controller.signal.aborted) {
          setSnapshot({ url: endpoint, data, now: Date.now() });
          setFailure(undefined);
        }
      } catch {
        if (!controller.signal.aborted) setFailure(endpoint);
      } finally {
        busy = false;
      }
    }
    load();
    const timer = poll ? window.setInterval(load, 10000) : undefined;
    if (poll) document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [url, poll, attempt]);

  return {
    snapshot: snapshot?.url === url ? snapshot : undefined,
    failed: failure === url,
    retry() {
      setFailure(undefined);
      setAttempt(n => n + 1);
    },
  };
}
