import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import { NextRequest } from "next/server";
import { GET } from "../../app/api/reports/[id]/route";
import { sql } from "../db";
import { runSimulation } from "./run";

const url = process.env.TEST_DATABASE_URL;

describe("simulator database", { skip: url ? false : "TEST_DATABASE_URL not set" }, () => {
  // Other test files reset the public tables concurrently.
  const schema = `simulator_${process.pid}`;
  before(async () => {
    const testUrl = new URL(url!);
    testUrl.searchParams.set("search_path", schema);
    process.env.DATABASE_URL = testUrl.href;
    const db = sql();
    await db`create schema ${db(schema)}`;
    await db.unsafe(readFileSync(new URL("../../db/schema.sql", import.meta.url), "utf8"));
  });

  after(async () => {
    const db = sql();
    try {
      await db`drop schema ${db(schema)} cascade`;
    } finally {
      await db.end();
    }
  });

  beforeEach(async () => {
    await sql()`truncate reports cascade`;
  });

  test("creates one anonymous report and hides the event marker in detail", async () => {
    const db = sql();
    const { created, moved } = await runSimulation(db);
    assert.ok(created);
    assert.deepEqual(moved, []);
    const rows = await db`select r.id, r.created_by_id, r.created_by_name, r.status,
      e.status as event_status, e.by_id, e.by_name,
      r.reported_at = r.updated_at and e.at = r.reported_at as same_time
      from reports r join report_events e on e.report_id = r.id`;
    assert.deepEqual([...rows], [{
      id: created, created_by_id: null, created_by_name: null, status: "new",
      event_status: "new", by_id: null, by_name: "Simulator", same_time: true,
    }]);
    const response = await GET(new NextRequest(`http://localhost/api/reports/${created}`),
      { params: Promise.resolve({ id: created }) });
    const { report } = await response.json();
    assert.equal(report.createdBy, null);
    assert.equal(report.events[0].by, null);
  });

  async function fixture(status: string, staff = false, minutes = 60) {
    const [row] = await sql()<{ id: string }[]>`
      insert into reports (type, species, zone, lng, lat, severity, source, status,
        created_by_id, reported_at, updated_at)
      values ('sighting', 'tiger', 'test', 77, 12, 'low', 'ranger', ${status},
        ${staff ? "staff" : null}, now() - interval '5 days', now() - make_interval(mins => ${minutes}))
      returning id`;
    return row.id;
  }

  test("only idle open demo reports advance, one step each", async () => {
    const db = sql();
    const eligible = await fixture("acknowledged");
    const staff = await fixture("new", true);
    const resolved = await fixture("resolved");
    const recent = await fixture("new", false, 20);
    const result = await runSimulation(db);
    assert.deepEqual(result.moved, [{ id: eligible, from: "acknowledged", to: "responding" }]);
    const rows = await db`select id, status from reports`;
    assert.ok(result.created);
    assert.deepEqual(Object.fromEntries(rows.map(r => [r.id, r.status])), {
      [eligible]: "responding", [staff]: "new", [resolved]: "resolved",
      [recent]: "new", [result.created]: "new",
    });
    const events = await db`select status, by_id, by_name from report_events where report_id = ${eligible}`;
    assert.deepEqual([...events], [{ status: "responding", by_id: null, by_name: "Simulator" }]);
  });

  test("cleanup requires a simulated creation event and no creator", async () => {
    const db = sql();
    const { created } = await runSimulation(db);
    assert.ok(created);
    await db`update reports set reported_at = now() - interval '5 days' where id = ${created}`;
    const seed = await fixture("new");
    const staff = await fixture("new", true);
    const result = await runSimulation(db);
    assert.equal(result.deleted, 1);
    const rows = await db`select id from reports`;
    assert.deepEqual(new Set(rows.map(r => r.id)), new Set([seed, staff, result.created]));
    assert.equal((await db`select 1 from report_events where report_id = ${created}`).length, 0);
  });

  test("overlapping runs skip as busy without changing report or event counts", { timeout: 15_000 }, async () => {
    const db = sql();
    const counts = async () => {
      const [row] = await db`select (select count(*) from reports) as reports,
        (select count(*) from report_events) as events`;
      return row;
    };
    const beforeCounts = await counts();
    await db.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(1100)`;
      const result = await runSimulation(db);
      assert.equal(result.skipped, "busy");
      assert.equal(result.created, undefined);
      assert.deepEqual(result.moved, []);
      assert.equal(result.deleted, 0);
    });
    assert.deepEqual(await counts(), beforeCounts);
  });

  test("stale deliveries write nothing", async () => {
    const db = sql();
    const now = Date.now();
    const stale = await runSimulation(db, { now, scheduledAt: new Date(now - 31 * 60_000) });
    assert.equal(stale.skipped, "stale");
    assert.equal((await db`select id from reports`).length, 0);
  });

  test("two runs with the same recent scheduledAt each insert a report", async () => {
    const db = sql();
    const scheduledAt = new Date(Date.now() - 60_000);
    const first = await runSimulation(db, { scheduledAt });
    const second = await runSimulation(db, { scheduledAt });
    assert.ok(first.created);
    assert.ok(second.created);
    assert.notEqual(first.created, second.created);
    assert.equal((await db`select id from reports`).length, 2);
  });
});
