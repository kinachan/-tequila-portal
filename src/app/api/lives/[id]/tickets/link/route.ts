import { randomBytes } from "node:crypto";
import { isObject } from "../../../../../../lib/api.ts";
import { configuredReservationOrigin, firebaseMode } from "../../../../../../lib/firebase/config.ts";
import { collection, memberRoute } from "../../../../../../lib/firebase/scope.ts";
import { findLive } from "../../../../../../lib/live-data.ts";

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "no-store" };
const collections = ["lives", "schedules", "reservationLinks"] as const;

function currentLink(id: string) {
  const link = collection("reservationLinks").get(id);
  return Response.json({ path: link ? `${configuredReservationOrigin() ?? ""}/reserve/${link.token}` : null }, { headers });
}

export const GET = memberRoute([...collections], async (_request, { params }: Context) => {
  const { id } = await params;
  if (!findLive(id)) return Response.json({ error: "ライブが見つかりません。" }, { status: 404, headers });
  return currentLink(id);
});

export const PUT = memberRoute([...collections], async (request, { params }: Context) => {
  const { id } = await params;
  if (!findLive(id)) return Response.json({ error: "ライブが見つかりません。" }, { status: 404, headers });
  const body: unknown = await request.json().catch(() => null);
  if (!isObject(body) || typeof body.enabled !== "boolean") return Response.json({ error: "受付状態を指定してください。" }, { status: 400, headers });
  if (body.enabled && firebaseMode() === "firebase" && !configuredReservationOrigin()) {
    return Response.json({ error: "受付用の公開URLを設定してください。" }, { status: 503, headers });
  }
  const links = collection("reservationLinks");
  if (!body.enabled) links.delete(id);
  else if (!links.has(id)) links.set(id, { token: randomBytes(32).toString("base64url") });
  return currentLink(id);
});
