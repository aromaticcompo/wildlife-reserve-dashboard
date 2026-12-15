import "server-only";
import type { ISql } from "postgres";
import { sql } from "@/lib/db";
import type { StaffRef } from "@/lib/types";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findStaffByName(name: string, db: ISql = sql()) {
  const [row] = await db<(StaffRef & { totpSecret: string; lastStep: number | null })[]>`
    select id, name, totp_secret as "totpSecret", last_step::float8 as "lastStep"
    from staff where lower(name) = lower(${name.trim()})`;
  return row ?? null;
}

export async function getStaff(id: string, tx?: ISql): Promise<StaffRef | null> {
  if (!UUID.test(id)) return null;
  const db = tx ?? sql();
  const [row] = await db<StaffRef[]>`select id, name from staff where id = ${id}`;
  return row ?? null;
}

export const staffDirectory = { getStaff };

export async function claimStep(id: string, step: number, db: ISql = sql()) {
  const rows = await db`update staff set last_step = ${step}
    where id = ${id} and (last_step is null or last_step < ${step}) returning id`;
  return rows.length > 0;
}

export async function recentFailures(nameKey: string, ip: string, db: ISql = sql()) {
  const [counts] = await db<{ name: number; ip: number }[]>`
    select count(*) filter (where name_key = ${nameKey})::int as name,
           count(*) filter (where ip = ${ip})::int as ip
    from sign_in_attempts where not ok and at >= statement_timestamp() - interval '15 minutes'
      and (name_key = ${nameKey} or ip = ${ip})`;
  return counts;
}

export async function recordAttempt(nameKey: string, ip: string, ok: boolean, db: ISql = sql()) {
  await db`insert into sign_in_attempts (name_key, ip, ok, at) values (${nameKey}, ${ip}, ${ok}, statement_timestamp())`;
  await db`delete from sign_in_attempts where at < now() - interval '1 day'`;
}
