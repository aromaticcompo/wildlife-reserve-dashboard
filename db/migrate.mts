// Usage: npm run db:migrate  (reads DATABASE_URL from .env.local)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "./connect";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const sql = connect(url, { max: 1, onnotice: () => {} });
await sql.unsafe(readFileSync(join(import.meta.dirname, "schema.sql"), "utf8"));
await sql.end();
console.log("Schema is up to date.");
