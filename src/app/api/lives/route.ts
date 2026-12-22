import { memberRoute } from "../../../lib/firebase/scope.ts";
import { availableLiveSchedules, listLives, saveLive, validateLive } from "../../../lib/live-data.ts";
import { listMembers } from "../../../lib/members.ts";

function get() {
  return Response.json({ lives: listLives(), schedules: availableLiveSchedules(), members: listMembers() }, { headers: { "Cache-Control": "no-store" } });
}

async function post(request: Request) {
  const result = validateLive(await request.json().catch(() => null));
  if ("error" in result) return Response.json(result, { status: 400 });
  const saved = saveLive(result.data);
  if ("error" in saved) return Response.json({ error: saved.error }, { status: saved.status });
  return Response.json(saved, { status: 201 });
}

export const GET = memberRoute(["lives","schedules"], get);
export const POST = memberRoute(["lives", "schedules", "memberHistory"], post);
