import { startPolling } from "./polling";

type State = Readonly<{
  data?: unknown;
  now?: number;
  failure?: { readonly status?: number };
}>;

export const emptyState: State = {};

type Entry = {
  state: State;
  listeners: Set<() => void>;
  stop: () => void;
  retrying: boolean;
};

function key(url: string, poll: boolean) {
  return `${poll ? "poll" : "once"} ${url}`;
}

function publish(entry: Entry, state: State) {
  entry.state = state;
  entry.listeners.forEach(listener => listener());
}

export function createPollStore(deps: Parameters<typeof startPolling>[2]) {
  const entries = new Map<string, Entry>();

  function start(entry: Entry, url: string, poll: boolean) {
    return startPolling(url, poll, deps,
      data => publish(entry, { data, now: Date.now() }),
      status => publish(entry, { ...entry.state, failure: { status } }),
    );
  }

  return {
    get(url: string, poll: boolean) {
      return entries.get(key(url, poll))?.state ?? emptyState;
    },

    subscribe(url: string, poll: boolean, listener: () => void) {
      const id = key(url, poll);
      let entry = entries.get(id);
      if (!entry) {
        entry = { state: emptyState, retrying: false, listeners: new Set(), stop: () => {} };
        entries.set(id, entry);
        entry.stop = start(entry, url, poll);
      }
      const notify = () => listener();
      entry.listeners.add(notify);
      return () => {
        if (!entry.listeners.delete(notify) || entry.listeners.size) return;
        // StrictMode can subscribe again before this turn ends.
        queueMicrotask(() => {
          if (entry.listeners.size || entries.get(id) !== entry) return;
          entry.stop();
          entries.delete(id);
        });
      };
    },

    retry(url: string, poll: boolean) {
      const entry = entries.get(key(url, poll));
      if (!entry || entry.retrying) return;
      // Several report-saved listeners and onSaved retry the same list synchronously.
      entry.retrying = true;
      queueMicrotask(() => { entry.retrying = false; });
      publish(entry, { ...entry.state, failure: undefined });
      entry.stop();
      entry.stop = start(entry, url, poll);
    },
  };
}
