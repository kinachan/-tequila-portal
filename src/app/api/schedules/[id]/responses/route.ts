import { memberRoute, canActAs } from "../../../../../lib/firebase/scope.ts";
import { isObject } from "../../../../../lib/api.ts";
import { withLinkedLive } from "../../../../../lib/live-data.ts";
import { isActiveMember } from "../../../../../lib/members.ts";
import { findSchedule, saveScheduleResponse, validateResponse } from "../../../../../lib/schedule-data.ts";

async function put(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const body: unknown = await request.json().catch(() => null);
  const { id } = await params;
  if (!isObject(body) || !isActiveMember(body.memberId) || !canActAs(body.memberId)) return Response.json({ error: "回答する有効なメンバーを選択してください。" }, { status: 400 });

  const event = findSchedule(id);
  if (!event) return Response.json({ error: "予定が見つかりません。" }, { status: 404 });
  const result = validateResponse(event, body);
  if ("error" in result) return Response.json(result, { status: 400 });
  return Response.json({ schedule: withLinkedLive(saveScheduleResponse(event, body.memberId, result.data)) });
}

export const PUT = memberRoute(["schedules","lives","scheduleNotifications"], put);
