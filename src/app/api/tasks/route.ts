import { memberRoute } from "../../../lib/firebase/scope.ts";
import { createTask, listTasks, validateTask } from "../../../lib/task-data.ts";
import { isObject } from "../../../lib/api.ts";

function get() {
  return Response.json(listTasks(), { headers: { "Cache-Control": "no-store" } });
}

async function post(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!isObject(body)) return Response.json({ error: "無効な入力です。" }, { status: 400 });

  const result = validateTask(body);
  if ("error" in result) return Response.json(result, { status: 400 });

  return Response.json({ task: createTask(result.data) }, { status: 201 });
}

export const GET = memberRoute(["tasks", "memberHistory"], get);
export const POST = memberRoute(["tasks"], post);
