import { memberRoute, canActAs } from "../../../../../lib/firebase/scope.ts";
import { isObject } from "../../../../../lib/api.ts";
import { isActiveMember } from "../../../../../lib/members.ts";
import { getTask, updateTaskCheck } from "../../../../../lib/task-data.ts";
import { ALL_MEMBERS } from "../../../../../types/task.ts";

async function put(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const body: unknown = await request.json().catch(() => null);
  const { id } = await params;
  if (!isObject(body) || !isActiveMember(body.memberId) || !canActAs(body.memberId) || typeof body.checked !== "boolean") {
    return Response.json({ error: "メンバーとチェック状態を指定してください。" }, { status: 400 });
  }

  const task = getTask(id);
  if (!task) return Response.json({ error: "タスクが見つかりません。" }, { status: 404 });
  if (task.assigneeId !== ALL_MEMBERS) return Response.json({ error: "このタスクには全員チェックを設定できません。" }, { status: 409 });
  if (task.archived) return Response.json({ task });

  return Response.json({ task: updateTaskCheck(task, body.memberId, body.checked) });
}

export const PUT = memberRoute(["tasks"], put);
