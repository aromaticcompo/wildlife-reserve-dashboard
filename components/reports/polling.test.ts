import assert from "node:assert/strict";
import nodeTest, { mock } from "node:test";
import { setImmediate } from "node:timers/promises";
import { startPolling } from "./polling";

// Vitest supplies the global with --globals. npm test uses Node's runner.
const test = (globalThis as { test?: typeof nodeTest }).test ?? nodeTest;

function harness(hidden = false) {
  const requests: { signal: AbortSignal; resolve: (response: Response) => void }[] = [];
  const events: unknown[] = [];
  const clock = {
    hidden,
    tick: undefined as (() => void) | undefined,
    visibility: undefined as (() => void) | undefined,
  };
  function start(url = "/api/reports", poll = true) {
    return startPolling(url, poll, {
      fetch: (_, init) => new Promise((resolve, reject) => {
        const signal = init!.signal!;
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        requests.push({ signal, resolve });
      }),
      setInterval(tick, ms) {
        assert.equal(ms, 10000);
        clock.tick = tick;
        return 1;
      },
      clearInterval() { clock.tick = undefined; },
      isHidden: () => clock.hidden,
      subscribe(tick) {
        clock.visibility = tick;
        return () => { clock.visibility = undefined; };
      },
    }, data => events.push(data), status => events.push(status ?? "failure"));
  }
  return { clock, requests, events, start };
}

test("hidden tabs skip requests and becoming visible refreshes immediately", () => {
  const { clock, requests, start } = harness(true);
  const stop = start();
  clock.tick!();
  assert.equal(requests.length, 0);
  clock.hidden = false;
  clock.visibility!();
  assert.equal(requests.length, 1);
  stop();
});

test("ticks and visibility changes cannot overlap an outstanding request", async () => {
  const { clock, requests, start } = harness();
  const stop = start();
  clock.tick!();
  clock.visibility!();
  assert.equal(requests.length, 1);
  requests[0].resolve(Response.json([]));
  await setImmediate();
  clock.tick!();
  assert.equal(requests.length, 2);
  stop();
});

test("a late response from a replaced URL cannot overwrite the new result", async () => {
  const { start, requests, events } = harness();
  const stopOld = start("/old", false);
  stopOld();
  const stop = start("/new", false);
  requests[1].resolve(Response.json("new"));
  await setImmediate();
  requests[0].resolve(Response.json("old"));
  await setImmediate();
  assert.deepEqual(events, ["new"]);
  stop();
});

test("cleanup cancels the request, timer and subscription silently", async () => {
  const { start, requests, clock, events } = harness();
  const stop = start();
  stop();
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(clock.tick, undefined);
  assert.equal(clock.visibility, undefined);
  requests[0].resolve(new Response(null, { status: 500 }));
  await setImmediate();
  assert.deepEqual(events, []);
});

test("HTTP errors preserve the status and the next poll can recover", async () => {
  const { start, requests, clock, events } = harness();
  const stop = start();
  requests[0].resolve(new Response(null, { status: 404 }));
  await setImmediate();
  clock.tick!();
  requests[1].resolve(Response.json("ok"));
  await setImmediate();
  assert.deepEqual(events, [404, "ok"]);
  stop();
});

test("loads successfully without AbortSignal.any", async () => {
  const { start, requests, events } = harness();
  const original = Object.getOwnPropertyDescriptor(AbortSignal, "any");
  try {
    assert.ok(Reflect.deleteProperty(AbortSignal, "any"));
    const stop = start();
    requests[0].resolve(Response.json("ok"));
    await setImmediate();
    stop();
    assert.deepEqual(events, ["ok"]);
  } finally {
    if (original) Object.defineProperty(AbortSignal, "any", original);
  }
});

test("a pending request fails after 15 seconds and the next poll recovers", async () => {
  const { start, requests, clock, events } = harness();
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const stop = start();
    mock.timers.tick(14999);
    assert.equal(requests[0].signal.aborted, false);
    mock.timers.tick(1);
    await setImmediate();
    assert.equal(requests[0].signal.aborted, true);
    assert.deepEqual(events, ["failure"]);
    clock.tick!();
    requests[1].resolve(Response.json("ok"));
    await setImmediate();
    assert.deepEqual(events, ["failure", "ok"]);
    stop();
  } finally {
    mock.timers.reset();
  }
});
