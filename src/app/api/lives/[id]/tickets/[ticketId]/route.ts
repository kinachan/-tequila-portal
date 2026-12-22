import { memberRoute } from "../../../../../../lib/firebase/scope.ts";
import { writeTicket } from "../../../../../../lib/ticket-data.ts";

async function patch(request: Request, { params }: { params: Promise<{ id: string; ticketId: string }> }) {
  const input: unknown = await request.json().catch(() => null);
  const { id, ticketId } = await params;
  const result = writeTicket(id, input, ticketId);
  return "error" in result ? Response.json({ error: result.error }, { status: result.status }) : Response.json(result);
}

export const PATCH = memberRoute(["lives","schedules","tickets"], patch);
