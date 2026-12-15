import type { NextRequest } from "next/server";
import { requireStaff, sameOrigin } from "@/lib/auth";
import { parseNewReport } from "./new-report";
import { createReport, listReports } from "@/db/reports";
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

export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  const error = (status: number, error: string) => Response.json({ error }, { status, headers });
  if (!sameOrigin(request)) return error(403, "Request blocked.");
  try {
    const staff = await requireStaff(request);
    if (!staff) return error(401, "Sign in to log reports.");
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
      return error(400, "Expected JSON.");
    const input = parseNewReport(await request.json().catch(() => null));
    const report = await createReport(input, staff);
    if (report === "forbidden") return error(401, "Sign in to log reports.");
    return Response.json({ report }, { status: 201, headers });
  } catch (e) {
    if (e instanceof BadRequest) return error(400, e.message);
    return error(500, "The report could not be saved. Try again.");
  }
}
