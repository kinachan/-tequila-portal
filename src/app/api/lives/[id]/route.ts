import { collection, memberRoute } from "../../../../lib/firebase/scope.ts";
import { availableLiveSchedules, findLive, saveLive, setMemberAfterPartyPaid, validateLive } from "../../../../lib/live-data.ts";
import { isKnownMember, membersForHistory } from "../../../../lib/members.ts";
import { isObject } from "../../../../lib/api.ts";
import { readTicketBook } from "../../../../lib/ticket-data.ts";
import { ticketFinance } from "../../../../lib/ticket-finance.ts";

type Context = { params: Promise<{ id: string }> };

async function get(_request: Request, { params }: Context) {
  const { id } = await params;
  const live = findLive(id);
  if (!live) return Response.json({ error: "ライブが見つかりません。" }, { status: 404 });
  const finance = ticketFinance(live, readTicketBook(id)?.tickets ?? []);
  return Response.json({ live, schedules: availableLiveSchedules(), members: membersForHistory(), finance }, { headers: { "Cache-Control": "no-store" } });
}

async function patch(request: Request, { params }: Context) {
  const input: unknown = await request.json().catch(() => null);
  if (!isObject(input) || !isKnownMember(input.memberId) || typeof input.isPaid !== "boolean") return Response.json({ error: "メンバーと打ち上げの支払状況を指定してください。" }, { status: 400 });
  const { id } = await params;
  const result = setMemberAfterPartyPaid(id, input.memberId, input.isPaid);
  return "error" in result ? Response.json({ error: result.error }, { status: result.status }) : Response.json(result);
}

async function put(request: Request, { params }: Context) {
  const result = validateLive(await request.json().catch(() => null));
  if ("error" in result) return Response.json(result, { status: 400 });
  const { id } = await params;
  const saved = saveLive(result.data, id);
  if ("error" in saved) return Response.json({ error: saved.error }, { status: saved.status });
  return Response.json(saved);
}

async function remove(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!collection("lives").delete(id)) {
    return Response.json({ error: "ライブが見つかりません。" }, { status: 404 });
  }

  const tickets = collection("tickets");
  for (const [ticketId, ticket] of tickets) {
    if (ticket.liveId === id) tickets.delete(ticketId);
  }
  collection("reservationLinks").delete(id);
  return new Response(null, { status: 204 });
}

export const DELETE = memberRoute(["lives", "tickets", "reservationLinks"], remove);
export const GET = memberRoute(["lives", "schedules", "tickets", "memberHistory"], get);
export const PATCH = memberRoute(["lives", "memberHistory"], patch);
export const PUT = memberRoute(["lives", "schedules", "memberHistory"], put);
