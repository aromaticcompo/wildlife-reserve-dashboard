import assert from "node:assert/strict";
import nodeTest from "node:test";
import { setImmediate } from "node:timers/promises";
import { createPollStore } from "./pollStore";

const test = (globalThis as { test?: typeof nodeTest }).test ?? nodeTest;
const url = "/api/reports";

function harness(...responses: (number | Promise<Response>)[]) {
  const requests: string[] = [];
  const timers = new Map<number, () => void>();
  const visibility = new Set<() => void>();
  let id = 0;
  const store = createPollStore({
    async fetch(input) {
      requests.push(String(input));
      const response = responses.shift() ?? 200;
      return typeof response === "number"
        ? Response.json(requests.length, { status: response })
        : response;
    },
    setInterval(tick, ms) {
      assert.equal(ms, 10000);
      timers.set(++id, tick);
      return id;
    },
    clearInterval(timer) { timers.delete(timer); },
    isHidden: () => false,
    subscribe(listener) {
      visibility.add(listener);
      return () => visibility.delete(listener);
    },
  });
  function watch(path = url, poll = true) {
    const states: ReturnType<typeof store.get>[] = [];
    const stop = store.subscribe(path, poll, () => states.push(store.get(path, poll)));
    return { states, stop };
  }
  async function tick() {
    timers.forEach(load => load());
    await setImmediate();
  }
  return { store, requests, timers, visibility, watch, tick };
}

test("three subscribers share each request and the same immutable snapshots", async () => {
  const { watch, requests, tick, store } = harness();
  const clients = [watch(), watch(), watch()];
  await setImmediate();
  assert.deepEqual(requests, [url]);
  const first = store.get(url, true);
  await tick();
  await tick();
  assert.deepEqual(requests, [url, url, url]);
  assert.equal(first.data, 1);
  for (const { states } of clients) {
    assert.deepEqual(states.map(state => state.data), [1, 2, 3]);
    assert.equal(states[0], first);
    assert.equal(states[2], store.get(url, true));
  }
});

test("URLs and one-shot loads have independent entries", async () => {
  const { watch, requests, tick } = harness();
  watch();
  watch("/other");
  const once = watch(url, false);
  await setImmediate();
  await tick();
  assert.deepEqual(requests, [url, "/other", url, url, "/other"]);
  assert.deepEqual(once.states.map(state => state.data), [3]);
});

test("a late subscriber immediately reads the existing result", async () => {
  const { watch, requests, store } = harness();
  const first = watch();
  await setImmediate();
  watch();
  assert.equal(store.get(url, true), first.states[0]);
  assert.deepEqual(requests, [url]);
});

test("failure preserves the last result for everyone until recovery", async () => {
  const { watch, tick } = harness(200, 404, 200);
  const clients = [watch(), watch()];
  await setImmediate();
  await tick();
  await tick();
  for (const { states } of clients) {
    assert.equal(typeof states[0].now, "number");
    assert.deepEqual(states[1], { ...states[0], failure: { status: 404 } });
    assert.equal(states[2].failure, undefined);
    assert.equal(states[2].data, 3);
  }
});

test("retry clears the error immediately and restarts one poll for everyone", async () => {
  const { watch, store, requests, timers, visibility, tick } = harness(500);
  const clients = [watch(), watch()];
  await setImmediate();
  store.retry(url, true);
  assert.deepEqual(requests, [url, url]);
  for (const { states } of clients) {
    assert.equal(states[0].failure?.status, 500);
    assert.equal(states[1].failure, undefined);
  }
  await setImmediate();
  assert.equal(timers.size, 1);
  assert.equal(visibility.size, 1);
  await tick();
  assert.equal(requests.length, 3);
  for (const { states } of clients) {
    assert.equal(states[2].data, 2);
    assert.equal(states[3].data, 3);
  }
});

test("only the last unsubscribe releases resources and the next mount loads fresh", async () => {
  const { watch, timers, visibility, requests, store } = harness();
  const a = watch();
  const b = watch();
  await setImmediate();
  a.stop();
  await Promise.resolve();
  assert.equal(timers.size, 1);
  assert.equal(visibility.size, 1);
  b.stop();
  assert.equal(timers.size, 1);
  await Promise.resolve();
  assert.equal(timers.size, 0);
  assert.equal(visibility.size, 0);
  assert.deepEqual(store.get(url, true), {});
  watch();
  assert.equal(requests.length, 2);
});

test("same-turn remount keeps the pending request and timer", async () => {
  const { watch, requests, tick } = harness();
  watch().stop();
  const next = watch();
  await setImmediate();
  assert.equal(requests.length, 1);
  await tick();
  assert.deepEqual(next.states.map(state => state.data), [1, 2]);
});

test("four synchronous retries restart once, then the next microtask can retry again", async () => {
  const { watch, store, requests } = harness();
  const { states } = watch();
  await setImmediate();
  for (let i = 0; i < 4; i++) store.retry(url, true);
  assert.deepEqual(requests, [url, url]);
  assert.equal(states.length, 2);
  await Promise.resolve();
  store.retry(url, true);
  assert.deepEqual(requests, [url, url, url]);
  await setImmediate();
  assert.equal(store.get(url, true).data, 3);
});

test("retry ignores the late result of the request it replaced", async () => {
  const first = Promise.withResolvers<Response>();
  const second = Promise.withResolvers<Response>();
  const { watch, store, requests } = harness(first.promise, second.promise);
  const { states } = watch();
  store.retry(url, true);
  assert.deepEqual(requests, [url, url]);
  second.resolve(Response.json("second"));
  await setImmediate();
  assert.equal(store.get(url, true).data, "second");
  first.resolve(Response.json("first"));
  await setImmediate();
  assert.equal(store.get(url, true).data, "second");
  assert.deepEqual(states.map(state => state.data), [undefined, "second"]);
});

test("last unsubscribe discards a pending result and the next subscriber loads fresh", async () => {
  const first = Promise.withResolvers<Response>();
  const { watch, store, requests } = harness(first.promise);
  const { states, stop } = watch();
  stop();
  await Promise.resolve();
  first.resolve(Response.json("stale"));
  await setImmediate();
  assert.deepEqual(states, []);
  assert.deepEqual(store.get(url, true), {});
  const next = watch();
  assert.deepEqual(requests, [url, url]);
  await setImmediate();
  assert.deepEqual(next.states.map(state => state.data), [2]);
});
