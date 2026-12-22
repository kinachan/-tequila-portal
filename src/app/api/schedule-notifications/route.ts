import { memberRoute, canActAs } from "../../../lib/firebase/scope.ts";
import { isObject } from "../../../lib/api.ts";
import { isActiveMember } from "../../../lib/members.ts";
import { listNotifications, markNotificationsRead } from "../../../lib/schedule-data.ts";

function get(request: Request) {
  const memberId = new URL(request.url).searchParams.get("memberId");
  if (!isActiveMember(memberId) || !canActAs(memberId)) return Response.json({ error: "メンバーを選択してください。" }, { status: 400 });
  return Response.json({ notifications: listNotifications(memberId) }, { headers: { "Cache-Control": "no-store" } });
}

async function put(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!isObject(body) || !isActiveMember(body.memberId) || !canActAs(body.memberId) || !Array.isArray(body.ids) || !body.ids.every((id: unknown) => typeof id === "string")) {
    return Response.json({ error: "メンバーと通知を指定してください。" }, { status: 400 });
  }
  markNotificationsRead(body.memberId, body.ids);
  return Response.json({ notifications: listNotifications(body.memberId) });
}

export const GET = memberRoute(["scheduleNotifications"], get);
export const PUT = memberRoute(["scheduleNotifications"], put);
