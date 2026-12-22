import { memberRoute } from "../../../../../lib/firebase/scope.ts";
import { readTicketBook, writeTicket } from "../../../../../lib/ticket-data.ts";

async function get(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const book = readTicketBook(id);
  const headers = { "Cache-Control": "no-store" };
  return book ? Response.json(book, { headers }) : Response.json({ error: "ライブが見つかりません。" }, { status: 404, headers });
}

async function post(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const input: unknown = await request.json().catch(() => null);
  const { id } = await params;
  const result = writeTicket(id, input);
  return "error" in result ? Response.json({ error: result.error }, { status: result.status }) : Response.json(result, { status: 201 });
}

export const GET = memberRoute(["lives", "schedules", "tickets", "memberHistory"], get);
export const POST = memberRoute(["lives","schedules","tickets"], post);
