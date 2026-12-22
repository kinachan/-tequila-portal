import { collection, memberRoute } from "../../../../lib/firebase/scope.ts";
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

async function remove(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const schedules = collection("schedules");
  const schedule = schedules.get(id);
  if (!schedule) return Response.json({ error: "予定が見つかりません。" }, { status: 404 });

  const lives = collection("lives");
  for (const [liveId, live] of lives) {
    if (live.scheduleId === id) {
      lives.set(liveId, { ...live, scheduleId: null, date: schedule.decidedDate?.slice(0, 10) ?? live.date });
    }
  }
  const notifications = collection("scheduleNotifications");
  for (const [noticeId, notice] of notifications) {
    if (notice.scheduleId === id) notifications.delete(noticeId);
  }
  schedules.delete(id);
  return new Response(null, { status: 204 });
}

export const DELETE = memberRoute(["schedules", "lives", "scheduleNotifications"], remove);
export const PUT = memberRoute(["schedules","lives","scheduleNotifications"], put);
