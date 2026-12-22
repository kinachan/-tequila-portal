import { memberRoute } from "../../../../lib/firebase/scope.ts";
import { deleteTask, getTask, updateTask, validateTask } from "../../../../lib/task-data.ts";
import { isObject } from "../../../../lib/api.ts";

type TaskRouteContext = { params: Promise<{ id: string }> };

async function patch(request: Request, { params }: TaskRouteContext) {
  const body: unknown = await request.json().catch(() => null);
  if (!isObject(body)) return Response.json({ error: "無効な入力です。" }, { status: 400 });

  const { id } = await params;
  const current = getTask(id);
  if (!current || current.archived) return Response.json({ error: "タスクが見つかりません。" }, { status: 404 });

  const result = validateTask({ ...current, ...body }, current.assigneeId);
  if ("error" in result) return Response.json(result, { status: 400 });

  return Response.json({ task: updateTask(id, result.data) });
}

async function remove(_request: Request, { params }: TaskRouteContext) {
  const { id } = await params;
  if (!deleteTask(id)) return Response.json({ error: "タスクが見つかりません。" }, { status: 404 });

  return new Response(null, { status: 204 });
}

export const PATCH = memberRoute(["tasks"], patch);
export const DELETE = memberRoute(["tasks"], remove);
