// Database tests. They WIPE the reports tables, so they only run against
// TEST_DATABASE_URL, never DATABASE_URL. Without it they are skipped.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import postgres from "postgres";
import type { Report } from "../lib/types";

const url = process.env.TEST_DATABASE_URL;

describe("reports database", { skip: url ? false : "TEST_DATABASE_URL not set" }, () => {
  let raw: postgres.Sql;
  let listReports: typeof import("./reports").listReports;
  let getReport: typeof import("./reports").getReport;
  let all: Report[];

  before(async () => {
    process.env.DATABASE_URL = url; // lib/db reads this
    raw = postgres(url!, { max: 1, onnotice: () => {} });
    const schema = readFileSync(join(import.meta.dirname, "schema.sql"), "utf8");
    await raw.unsafe(schema);
    await raw.unsafe(schema); // must be safe to re-run
    const { generateSeedReports } = await import("./seed-data");
    await raw`delete from reports`;
    for (const { row, events } of generateSeedReports(Date.now())) {
      const [{ id }] = await raw`insert into reports ${raw(row)} returning id`;
      for (const e of events) await raw`insert into report_events (report_id, status, at) values (${id}, ${e.status}, ${e.at})`;
    }
    ({ listReports, getReport } = await import("./reports"));
    all = await listReports();
  });

  after(async () => {
    await raw?.end();
    const { sql } = await import("../lib/db");
    await sql().end();
  });

  test("lists every report, newest first, mapped to the shared type", () => {
    assert.equal(all.length, 60);
    for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].reportedAt >= all[i].reportedAt);
    const crop = all.find((r) => r.type === "crop_damage")!;
    assert.equal(typeof crop.areaAcres, "number");
    assert.equal(typeof crop.lng, "number");
    assert.ok(!Number.isNaN(Date.parse(crop.reportedAt)));
    assert.ok(Array.isArray(all.find((r) => r.type === "disaster")!.affectedZones));
  });

  test("each filter returns exactly the matching reports", async () => {
    const expect = (pred: (r: Report) => boolean) => all.filter(pred).map((r) => r.id).sort();
    const got = async (f: Parameters<typeof listReports>[0]) => (await listReports(f)).map((r) => r.id).sort();

    assert.deepEqual(await got({ type: ["sighting", "disaster"] }), expect((r) => r.type === "sighting" || r.type === "disaster"));
    assert.deepEqual(await got({ severity: ["critical"] }), expect((r) => r.severity === "critical"));
    assert.deepEqual(await got({ status: ["new", "acknowledged"] }), expect((r) => r.status === "new" || r.status === "acknowledged"));
    const v = all.find((r) => r.village)!.village!;
    assert.deepEqual(await got({ village: [v] }), expect((r) => r.village === v));
    const mid = all[30].reportedAt;
    assert.deepEqual(await got({ since: mid }), expect((r) => r.reportedAt >= mid));
    assert.deepEqual(await got({ until: mid }), expect((r) => r.reportedAt < mid));
    assert.deepEqual(
      await got({ type: ["crop_damage"], status: ["resolved"], village: [v] }),
      expect((r) => r.type === "crop_damage" && r.status === "resolved" && r.village === v),
    );
    assert.deepEqual(await got({ village: ["no-such-village"] }), []);
  });

  test("getReport returns the timeline in order, and null when missing", async () => {
    const r = all.find((x) => x.status === "resolved")!;
    const full = (await getReport(r.id))!;
    assert.deepEqual(full.events.map((e) => e.status), ["new", "acknowledged", "responding", "resolved"]);
    assert.equal(await getReport("00000000-0000-0000-0000-000000000000"), null);
  });

  test("the database rejects reports missing their type's fields", async () => {
    const base = { zone: "x", lng: 76.2, lat: 11.9, severity: "low", source: "ranger" };
    await assert.rejects(raw`insert into reports ${raw({ ...base, type: "crop_damage", species: "gaur" })}`, /crop_damage_fields/);
    await assert.rejects(raw`insert into reports ${raw({ ...base, type: "disaster" })}`, /disaster_fields/);
    await assert.rejects(raw`insert into reports ${raw({ ...base, type: "sighting" })}`, /animal_fields/);
    await assert.rejects(raw`insert into reports ${raw({ ...base, type: "sighting", species: "gaur", lat: 120 })}`, /check/);
  });
});
