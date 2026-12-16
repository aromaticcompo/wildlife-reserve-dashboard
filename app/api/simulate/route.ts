import { handleSchedule } from "@vercel/schedules";
import { sql } from "@/lib/db";
import { runSimulation } from "@/lib/simulate/run";

export const POST = handleSchedule(async (meta) => {
  const r = await runSimulation(sql(), { scheduledAt: meta.scheduledAt });
  console.log(JSON.stringify({ execution: meta.executionId, ...r }));
});
