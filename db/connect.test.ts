import assert from "node:assert/strict";
import { Duplex } from "node:stream";
import test from "node:test";
import postgres from "postgres";
import { type ConnectOptions, connectOptions, failedStream, openWebSocket } from "./connect";

const sampleUrl =
  "postgresql://ranger:secret-pass@ep-calm-meadow-123456.ap-south-1.aws.neon.tech:5432/wildlife?sslmode=require";

test("returns the same options object with no socket when DATABASE_TRANSPORT is absent", () => {
  const options = { max: 5, idle_timeout: 20 };
  const result = connectOptions(sampleUrl, options, {});
  assert.equal(result, options);
  assert.equal("socket" in result, false);
  assert.equal(connectOptions(sampleUrl, options, { DATABASE_TRANSPORT: undefined }), options);
});

test("returns the same options object for tcp or any other value", () => {
  for (const value of ["tcp", "", "http", "WEBSOCKET", "true", "1"]) {
    const options = { max: 5, idle_timeout: 20 };
    const result = connectOptions(sampleUrl, options, { DATABASE_TRANSPORT: value });
    assert.equal(result, options);
    assert.equal("socket" in result, false);
  }
});

test("keeps options, disables ssl, and adds a socket function when DATABASE_TRANSPORT is websocket", () => {
  const options = { max: 5, idle_timeout: 20, ssl: "require" as const };
  const result = connectOptions(sampleUrl, options, { DATABASE_TRANSPORT: "websocket" });
  assert.notEqual(result, options);
  assert.equal(options.ssl, "require");
  assert.equal("socket" in options, false);
  assert.equal(result.max, 5);
  assert.equal(result.idle_timeout, 20);
  assert.equal(result.ssl, false);
  assert.equal(typeof result.socket, "function");
});

test("passes only the URL hostname to the socket opener without connecting", async () => {
  const calls: Array<[string, number]> = [];
  const fakeStream = new Duplex();
  const opener = async (host: string, timeoutMs: number) => {
    calls.push([host, timeoutMs]);
    return fakeStream;
  };
  const result = connectOptions(
    sampleUrl,
    { max: 1 },
    { DATABASE_TRANSPORT: "websocket" },
    opener,
  );
  assert.deepEqual(calls, []);
  assert.ok(result.socket);
  const stream = await result.socket();
  assert.equal(stream, fakeStream);
  assert.deepEqual(calls, [["ep-calm-meadow-123456.ap-south-1.aws.neon.tech", 30_000]]);

  const customTimeout = connectOptions(
    sampleUrl,
    { max: 1, connect_timeout: 5 },
    { DATABASE_TRANSPORT: "websocket" },
    opener,
  );
  assert.ok(customTimeout.socket);
  await customTimeout.socket();
  assert.deepEqual(calls, [
    ["ep-calm-meadow-123456.ap-south-1.aws.neon.tech", 30_000],
    ["ep-calm-meadow-123456.ap-south-1.aws.neon.tech", 5_000],
  ]);
});

test("does not leak a malformed connection string in URL parse errors", () => {
  assert.throws(
    () => connectOptions("not-a-url-with-secret-pass", { max: 1 }, { DATABASE_TRANSPORT: "websocket" }),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(err.message.includes("secret-pass"), false);
      assert.equal("input" in err, false);
      return true;
    },
  );
});

test("failedStream emits error with the given error and then close, with readyState closed", async () => {
  const err = new Error("WebSocket connection to the database failed");
  const stream = failedStream(err);
  assert.equal(Reflect.get(stream, "readyState"), "closed");
  const events: string[] = [];
  let receivedError: unknown;
  await new Promise<void>((resolve) => {
    stream.on("error", (e) => {
      events.push("error");
      receivedError = e;
    });
    stream.on("close", () => {
      events.push("close");
      resolve();
    });
  });
  assert.deepEqual(events, ["error", "close"]);
  assert.equal(receivedError, err);
  assert.equal(Reflect.get(stream, "readyState"), "closed");
});

test("openWebSocket resolves failedStream instead of rejecting on constructor failure", async () => {
  const stream = await openWebSocket("invalid host");
  assert.equal(Reflect.get(stream, "readyState"), "closed");
  const events: string[] = [];
  let receivedError: unknown;
  await new Promise<void>((resolve) => {
    stream.on("error", (e) => {
      events.push("error");
      receivedError = e;
    });
    stream.on("close", () => {
      events.push("close");
      resolve();
    });
  });
  assert.deepEqual(events, ["error", "close"]);
  assert.ok(receivedError instanceof Error);
  assert.equal(receivedError.message, "WebSocket connection to the database failed");
});

test("pool does not leak when socket returns failedStream", async () => {
  const options: ConnectOptions = {
    max: 1,
    socket: async () => failedStream(new Error("WebSocket connection to the database failed")),
  };
  const sql = postgres("postgres://u:p@127.0.0.1:1/db", options);
  try {
    await assert.rejects(
      async () => {
        await sql`select 1`;
      },
      { message: "WebSocket connection to the database failed" },
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        assert.rejects(
          async () => {
            await sql`select 1`;
          },
          { message: "WebSocket connection to the database failed" },
        ),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Timed out waiting for second query")), 5_000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  } finally {
    await sql.end({ timeout: 1 });
  }
});
