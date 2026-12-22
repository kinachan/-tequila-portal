import { memberRoute } from "../../../../lib/firebase/scope.ts";
import { findSchedule, saveSchedule, validateSchedule } from "../../../../lib/schedule-data.ts";
import { linkedLiveId, withLinkedLive } from "../../../../lib/live-data.ts";

async function put(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const result = validateSchedule(await request.json().catch(() => null));
  if ("error" in result) return Response.json(result, { status: 400 });

  const { id } = await params;
  const previous = findSchedule(id);
  if (!previous) return Response.json({ error: "予定が見つかりません。" }, { status: 404 });
  if (result.data.type !== "live" && linkedLiveId(id)) return Response.json({ error: "種類を変更するには、先にライブ詳細の編集画面で日程の紐づけを解除してください。" }, { status: 409 });
  return Response.json({ schedule: withLinkedLive(saveSchedule(result.data, previous)) });
}

export const PUT = memberRoute(["schedules","lives","scheduleNotifications"], put);
