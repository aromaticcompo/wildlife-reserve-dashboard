import "server-only";
import type postgres from "postgres";
import { connect } from "../db/connect";

let client: postgres.Sql | undefined;

/** Shared Postgres client, created on first use so builds need no database. */
export function sql(): postgres.Sql {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    client = connect(url, { max: 5, idle_timeout: 20 });
  }
  return client;
}
