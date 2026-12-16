import { useCallback, useMemo, useSyncExternalStore } from "react";
import { createPollStore, emptyState } from "./pollStore";

let store: ReturnType<typeof createPollStore> | undefined;

function browserStore() {
  return store ??= createPollStore({
    // Wrapped: window.fetch throws "Illegal invocation" when called as deps.fetch().
    fetch: (input, init) => fetch(input, init),
    setInterval: (tick, ms) => window.setInterval(tick, ms),
    clearInterval: timer => window.clearInterval(timer),
    isHidden: () => document.hidden,
    subscribe(tick) {
      document.addEventListener("visibilitychange", tick);
      return () => document.removeEventListener("visibilitychange", tick);
    },
  });
}

function getServerSnapshot() {
  return emptyState;
}

export function useReports<T>(url: string, poll = false) {
  const subscribe = useCallback(
    (listener: () => void) => browserStore().subscribe(url, poll, listener),
    [url, poll],
  );
  const { data, now, failure } = useSyncExternalStore(
    subscribe, () => browserStore().get(url, poll), getServerSnapshot,
  );
  const snapshot = useMemo(
    () => now === undefined ? undefined : { url, data: data as T, now },
    [url, data, now],
  );

  return {
    snapshot,
    failed: !!failure,
    notFound: failure?.status === 404,
    retry: useCallback(() => browserStore().retry(url, poll), [url, poll]),
  };
}
