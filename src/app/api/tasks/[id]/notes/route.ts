import { memberRoute } from "../../../../../lib/firebase/scope.ts";
import { isObject } from "../../../../../lib/api.ts";
import { appendTaskNote } from "../../../../../lib/task-data.ts";

async function post(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const requestId = request.headers.get("Idempotency-Key");
  if (requestId !== null && !/^[A-Za-z0-9_-]{1,80}$/.test(requestId)) return Response.json({ error: "追記IDが不正です。" }, { status: 400 });

  const input: unknown = await request.json().catch(() => null);
  if (!isObject(input) || typeof input.text !== "string" || input.text.length > 2000 || !input.text.trim()) {
    return Response.json({ error: "メモを1〜2,000文字で入力してください。" }, { status: 400 });
  }

  const { id } = await params;
  const { status, ...body } = appendTaskNote(id, input.text.trim(), requestId ?? undefined);
  return Response.json(body, { status });
}

export const POST = memberRoute(["tasks"], post);
