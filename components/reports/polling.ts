type Dependencies = {
  fetch: typeof fetch;
  setInterval: (tick: () => void, ms: number) => number;
  clearInterval: (timer: number) => void;
  isHidden: () => boolean;
  subscribe: (tick: () => void) => () => void;
};

export function startPolling<T>(
  url: string, poll: boolean, deps: Dependencies,
  success: (data: T) => void, failure: (status?: number) => void,
) {
  const controller = new AbortController();
  const { signal } = controller;
  let busy = false;

  async function load() {
    if (signal.aborted || busy || (poll && deps.isHidden())) return;
    busy = true;
    const request = new AbortController();
    const abort = () => request.abort();
    const timeout = globalThis.setTimeout(abort, 15000);
    signal.addEventListener("abort", abort);
    try {
      const response = await deps.fetch(url, { signal: request.signal, cache: "no-store" });
      request.signal.throwIfAborted();
      if (!response.ok) return failure(response.status);
      const data: T = await response.json();
      request.signal.throwIfAborted();
      success(data);
    } catch {
      if (!signal.aborted) failure();
    } finally {
      globalThis.clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      busy = false;
    }
  }

  void load();
  const timer = poll ? deps.setInterval(load, 10000) : undefined;
  const unsubscribe = poll ? deps.subscribe(load) : undefined;
  return () => {
    controller.abort();
    if (timer !== undefined) deps.clearInterval(timer);
    unsubscribe?.();
  };
}
