import type { NextRequest } from "next/server";
import { listReports } from "@/db/reports";
import { BadRequest, parseFilters } from "./filters";

/** GET /api/reports?type=&severity=&status=&village=&since=&until=&hours= */
export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  let filters;
  try {
    filters = parseFilters(request.nextUrl.searchParams);
  } catch (e) {
    if (e instanceof BadRequest) return Response.json({ error: e.message }, { status: 400, headers });
    throw e;
  }
  const reports = await listReports(filters);
  return Response.json({ reports }, { headers });
}
