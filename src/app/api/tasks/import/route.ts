import { memberRoute } from "../../../../lib/firebase/scope.ts";
import { isObject } from "../../../../lib/api.ts";
import { importTasks, validateTask } from "../../../../lib/task-data.ts";
import { parseTaskImport, TASK_IMPORT_FIELDS, TASK_IMPORT_MAX_BYTES, TASK_IMPORT_SIZE_ERROR } from "../../../../lib/task-import.ts";
import type { TaskInput } from "../../../../types/task.ts";

const fields = new Set<string>(TASK_IMPORT_FIELDS);

async function post(request: Request) {
  const requestId = request.headers.get("Idempotency-Key");
  if (requestId !== null && !/^[A-Za-z0-9_-]{1,80}$/.test(requestId)) return Response.json({ error: "インポートIDが不正です。" }, { status: 400 });

  const parsed = parseTaskImport(await request.text().catch(() => ""));
  if ("error" in parsed) return Response.json(parsed, { status: 400 });
  const validated: TaskInput[] = [];
  const errors: string[] = [];
  for (const [index, item] of parsed.data.tasks.entries()) {
    if (!isObject(item)) {
      errors.push(`${index + 1}件目: オブジェクトを指定してください。`);
      continue;
    }
    const unsupported = Object.keys(item).filter((field) => !fields.has(field));
    if (unsupported.length) {
      errors.push(`${index + 1}件目: 未対応の項目があります（${unsupported.slice(0, 3).map((field) => field.slice(0, 40)).join("、")}）。`);
      continue;
    }
    const result = validateTask(item);
    if ("error" in result) errors.push(`${index + 1}件目: ${result.error}`);
    else validated.push(result.data);
  }
  if (errors.length) return Response.json({ error: errors.join("\n") }, { status: 400 });

  const result = importTasks(validated, requestId);
  if ("error" in result) return Response.json(result, { status: 409 });
  return Response.json({ count: result.count }, { status: result.repeated ? 200 : 201 });
}

export const POST = memberRoute(["tasks", "taskImports"], post, {
  bytes: TASK_IMPORT_MAX_BYTES,
  error: () => Response.json({ error: TASK_IMPORT_SIZE_ERROR }, { status: 400 }),
});
