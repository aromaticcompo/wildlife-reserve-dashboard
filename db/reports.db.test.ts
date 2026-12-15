// Database tests. They WIPE the reports tables, so they only run against
// TEST_DATABASE_URL, never DATABASE_URL. Without it they are skipped.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { promisify } from "node:util";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { GET as getDetail } from "../app/api/reports/[id]/route";
import { GET as getList } from "../app/api/reports/route";
import { HAZARDS, SPECIES, type Report } from "../lib/types";

const url = process.env.TEST_DATABASE_URL;

const schema = readFileSync(join(import.meta.dirname, "schema.sql"), "utf8");

test("schema membership checks match the shared species and hazards", () => {
  for (const [field, allowed] of [["species", SPECIES], ["hazard", HAZARDS]] as const) {
    const values = schema.match(new RegExp(field + "\\s+in\\s*\\(([^)]+)\\)", "i"))?.[1];
    assert.ok(values, field);
    assert.deepEqual(values.split(",").map((v) => v.trim()).sort(), allowed.map((v) => `'${v}'`).sort());
  }
});

describe("reports database", { skip: url ? false : "TEST_DATABASE_URL not set" }, () => {
  const seed = (...args: string[]) =>
    promisify(execFile)(process.execPath, ["--import", "tsx", join(import.meta.dirname, "seed.mts"), ...args]);
  let raw: postgres.Sql;
  let listReports: typeof import("./reports").listReports;
  let getReport: typeof import("./reports").getReport;
  let all: Report[];

  before(async () => {
    process.env.DATABASE_URL = url; // lib/db reads this
    raw = postgres(url!, { max: 1, onnotice: () => {} });
    await raw.unsafe(schema);
    await raw.unsafe(schema); // must be safe to re-run
    await seed("--reset");
    ({ listReports, getReport } = await import("./reports"));
    all = await listReports();
  });

  after(async () => {
    await raw?.end();
    const { sql } = await import("../lib/db");
    await sql().end();
  });

  test("reseeding without --reset preserves reports and histories", async () => {
    const before = await getReport(all[0].id);
    const { stdout } = await seed();
    assert.match(stdout, /already seeded.*npm run db:seed -- --reset/);
    assert.deepEqual(await listReports(), all);
    assert.deepEqual(await getReport(all[0].id), before);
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
    const full = (await getReport(r.id.toUpperCase()))!;
    assert.ok(full.events.every((event) => event.reportId === full.id));
    assert.deepEqual(full.events.map((e) => e.status), ["new", "acknowledged", "responding", "resolved"]);
    assert.ok(full.events.every((event, i) => i === 0 || event.at >= full.events[i - 1].at));
    assert.equal(await getReport("00000000-0000-0000-0000-000000000000"), null);
  });

  test("seeded staff fields are null in storage", async () => {
    const reports = await raw`select id from reports where created_by_id is not null or created_by_name is not null`;
    const events = await raw`select id from report_events where by_id is not null or by_name is not null`;
    assert.equal(reports.length, 0);
    assert.equal(events.length, 0);
  });

  test("maps staff IDs and names on reports and timeline events", async () => {
    const staff = { id: "user_test", name: "Test Ranger" };
    const [{ id }] = await raw`
      insert into reports (type, species, zone, lng, lat, severity, source, created_by_id, created_by_name)
      values ('sighting', 'gaur', 'reserve-core', 76.2, 11.9, 'low', 'ranger', ${staff.id}, ${staff.name})
      returning id`;
    try {
      await raw`insert into report_events (report_id, status, by_id, by_name)
                values (${id}, 'new', ${staff.id}, ${staff.name})`;
      const report = await getReport(id);
      assert.deepEqual(report?.createdBy, staff);
      assert.deepEqual(report?.events[0].by, staff);
    } finally {
      await raw`delete from reports where id = ${id}`;
    }
  });

  test("the API returns filtered reports and details, with a JSON 404 for a missing UUID", async () => {
    const base = "http://localhost/api/reports";
    const list = await getList(new NextRequest(`${base}?severity=critical`));
    assert.equal(list.status, 200);
    assert.equal(list.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(await list.json(), { reports: all.filter((r) => r.severity === "critical") });

    const id = all.find((r) => r.status === "resolved")!.id;
    const detail = await getDetail(new NextRequest(`${base}/${id}`), { params: Promise.resolve({ id }) });
    assert.equal(detail.status, 200);
    assert.deepEqual(await detail.json(), { report: await getReport(id) });

    const missing = "00000000-0000-0000-0000-000000000000";
    const response = await getDetail(new NextRequest(`${base}/${missing}`), { params: Promise.resolve({ id: missing }) });
    assert.equal(response.status, 404);
    assert.equal(typeof (await response.json()).error, "string");
  });

  test("the API caps results at the 500 newest reports", async () => {
    const zone = "report-limit-test";
    await raw`
      insert into reports (type, species, zone, lng, lat, severity, source, reported_at)
      select 'sighting', 'gaur', ${zone}, 76.2, 11.9, 'critical', 'ranger',
             timestamp with time zone '2000-01-01 00:00:00+00' + n * interval '1 second'
      from generate_series(0, 500) as times(n)`;
    try {
      const request = new NextRequest("http://localhost/api/reports?since=2000-01-01&until=2000-01-02");
      const response = await getList(request);
      assert.equal(response.status, 200);
      const { reports }: { reports: Report[] } = await response.json();
      assert.deepEqual(reports.map((r) => r.reportedAt), Array.from({ length: 500 }, (_, i) =>
        new Date(Date.UTC(2000, 0, 1) + (500 - i) * 1000).toISOString(),
      ));
    } finally {
      await raw`delete from reports where zone = ${zone}`;
    }
  });

  test("the database rejects missing, incompatible and invalid fields independently", async () => {
    const base = { zone: "x", lng: 76.2, lat: 11.9, severity: "low", source: "ranger" };
    const sighting = { type: "sighting", species: "gaur" };
    const crop = { ...sighting, type: "crop_damage", crop: "rice", area_acres: 1 };
    const disaster = { type: "disaster", hazard: "flood", affected_zones: ["x"] };
    const reject = (fields: Record<string, string | number | string[] | null>, constraint: RegExp) =>
      assert.rejects(raw`insert into reports ${raw({ ...base, ...fields })}`, constraint);

    await reject({ type: "sighting" }, /animal_fields/);
    await reject({ type: "conflict" }, /animal_fields/);
    await reject({ ...crop, species: null }, /animal_fields/);
    await reject({ ...disaster, species: "gaur" }, /animal_fields/);
    await reject({ ...crop, crop: null }, /crop_damage_fields/);
    await reject({ ...crop, crop: "" }, /crop_damage_fields/);
    for (const area_acres of [null, 0, -1, "NaN"]) {
      await reject({ ...crop, area_acres }, /crop_damage_fields/);
    }
    await reject({ ...sighting, crop: "rice" }, /crop_damage_fields/);
    await reject({ ...sighting, area_acres: 1 }, /crop_damage_fields/);
    await reject({ ...disaster, hazard: null }, /disaster_fields/);
    await reject({ ...disaster, affected_zones: [] }, /disaster_fields/);
    await reject({ ...sighting, hazard: "flood" }, /disaster_fields/);
    await reject({ ...sighting, affected_zones: ["x"] }, /disaster_fields/);
    await reject({ ...sighting, species: "unknown" }, /valid_species/);
    await reject({ ...disaster, hazard: "unknown" }, /valid_hazard/);
    await reject({ ...sighting, lat: 120 }, /reports_lat_check/);
    await reject({ ...sighting, lng: 181 }, /reports_lng_check/);
  });
});
