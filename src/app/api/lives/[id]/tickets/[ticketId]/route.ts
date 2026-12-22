import { collection, memberRoute } from "../../../../../../lib/firebase/scope.ts";
import { writeTicket } from "../../../../../../lib/ticket-data.ts";

async function patch(request: Request, { params }: { params: Promise<{ id: string; ticketId: string }> }) {
  const input: unknown = await request.json().catch(() => null);
  const { id, ticketId } = await params;
  const result = writeTicket(id, input, ticketId);
  return "error" in result ? Response.json({ error: result.error }, { status: result.status }) : Response.json(result);
}

async function remove(_request: Request, { params }: { params: Promise<{ id: string; ticketId: string }> }) {
  const { id, ticketId } = await params;
  const tickets = collection("tickets");
  if (tickets.get(ticketId)?.liveId !== id) {
    return Response.json({ error: "予約が見つかりません。" }, { status: 404 });
  }
  tickets.delete(ticketId);
  return new Response(null, { status: 204 });
}

export const DELETE = memberRoute(["tickets"], remove);
export const PATCH = memberRoute(["lives","schedules","tickets"], patch);
