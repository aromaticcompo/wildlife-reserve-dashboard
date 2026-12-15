// Usage: npm run db:seed  (reads DATABASE_URL from .env.local)
// Seeds an empty table. npm run db:seed -- --reset deletes ALL reports
// and their status histories before reseeding.
import postgres from "postgres";
import { generateSeedReports } from "./seed-data";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const sql = postgres(url, { max: 1 });

const reports = generateSeedReports(Date.now());
const seeded = await sql.begin(async (tx) => {
  await tx`lock table reports in share row exclusive mode`;
  if (process.argv.slice(2).includes("--reset")) {
    await tx`delete from reports`;
  } else if ((await tx`select 1 from reports limit 1`).length) {
    return false;
  }
  for (const { row, events } of reports) {
    const [{ id }] = await tx`insert into reports ${tx(row)} returning id`;
    for (const e of events) {
      await tx`insert into report_events (report_id, status, at)
               values (${id}, ${e.status}, ${e.at})`;
    }
  }
  return true;
});
await sql.end();
if (seeded) {
  console.log(`Seeded ${reports.length} reports.`);
} else {
  console.error("Refusing to seed a nonempty reports table. Run npm run db:seed -- --reset to delete all reports and status histories and reseed.");
  process.exitCode = 1;
}
