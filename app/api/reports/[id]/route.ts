import type { NextRequest } from "next/server";
import { getReport } from "@/db/reports";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** GET /api/reports/:id — one report with its status timeline. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/reports/[id]">) {
  const { id } = await ctx.params;
  const report = UUID.test(id) ? await getReport(id) : null;
  if (!report) return Response.json({ error: "Report not found." }, { status: 404 });
  return Response.json({ report }, { headers: { "Cache-Control": "no-store" } });
}
