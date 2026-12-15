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
    try {
      const request = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
      const response = await deps.fetch(url, { signal: request, cache: "no-store" });
      request.throwIfAborted();
      if (!response.ok) return failure(response.status);
      const data: T = await response.json();
      request.throwIfAborted();
      success(data);
    } catch {
      if (!signal.aborted) failure();
    } finally {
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
