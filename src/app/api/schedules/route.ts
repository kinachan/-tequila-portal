import { memberRoute } from "../../../lib/firebase/scope.ts";
import { listSchedules, saveSchedule, validateSchedule } from "../../../lib/schedule-data.ts";
import { withLinkedLive } from "../../../lib/live-data.ts";

function get() {
  return Response.json({ schedules: listSchedules().map(withLinkedLive) }, { headers: { "Cache-Control": "no-store" } });
}

async function post(request: Request) {
  const result = validateSchedule(await request.json().catch(() => null));
  if ("error" in result) return Response.json(result, { status: 400 });
  return Response.json({ schedule: withLinkedLive(saveSchedule(result.data)) }, { status: 201 });
}

export const GET = memberRoute(["schedules","lives"], get);
export const POST = memberRoute(["schedules","lives","scheduleNotifications"], post);
