import type { NextRequest } from "next/server";
import { requireStaff, sameOrigin } from "@/lib/auth";
import { STATUSES } from "@/lib/types";
import { UUID } from "@/db/staff";
import { setReportStatus } from "@/db/reports";

const headers = { "Cache-Control": "no-store" };

function error(status: number, error: string) {
  return Response.json({ error }, { status, headers });
}

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/reports/[id]/status">) {
  if (!sameOrigin(request)) return error(403, "Request blocked.");
  try {
    const staff = await requireStaff(request);
    if (!staff) return error(401, "Sign in to change reports.");
    const { id } = await ctx.params;
    if (!UUID.test(id)) return error(404, "Report not found.");
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return error(400, "Expected JSON.");
    }
    const body = await request.json().catch(() => null);
    const status = STATUSES.find((value) => value === body?.status);
    if (!status) return error(400, "Invalid status.");
    const report = await setReportStatus(id, status, staff);
    if (report === "forbidden") return error(401, "Sign in to change reports.");
    if (report === "not_found") return error(404, "Report not found.");
    if (report === "unchanged") return error(409, "The report already has that status.");
    return Response.json({ report }, { headers });
  } catch {
    return error(500, "The status could not be changed. Try again.");
  }
}
