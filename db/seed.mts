// Usage: npm run db:seed  (reads DATABASE_URL from .env.local)
// Replaces all reports with about 60 realistic ones over the past 14 days.
import postgres from "postgres";
import { generateSeedReports } from "./seed-data";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const sql = postgres(url, { max: 1 });

const reports = generateSeedReports(Date.now());
await sql.begin(async (tx) => {
  await tx`delete from reports`;
  for (const { row, events } of reports) {
    const [{ id }] = await tx`insert into reports ${tx(row)} returning id`;
    for (const e of events) {
      await tx`insert into report_events (report_id, status, at)
               values (${id}, ${e.status}, ${e.at})`;
    }
  }
});
await sql.end();
console.log(`Seeded ${reports.length} reports.`);
