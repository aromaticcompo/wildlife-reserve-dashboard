import assert from "node:assert/strict";
import { Duplex } from "node:stream";
import test from "node:test";
import { connectOptions } from "./connect";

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
  const hosts: string[] = [];
  const fakeStream = new Duplex();
  const result = connectOptions(
    sampleUrl,
    { max: 1 },
    { DATABASE_TRANSPORT: "websocket" },
    async (host) => {
      hosts.push(host);
      return fakeStream;
    },
  );
  assert.deepEqual(hosts, []);
  assert.ok(result.socket);
  const stream = await result.socket();
  assert.equal(stream, fakeStream);
  assert.deepEqual(hosts, ["ep-calm-meadow-123456.ap-south-1.aws.neon.tech"]);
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
