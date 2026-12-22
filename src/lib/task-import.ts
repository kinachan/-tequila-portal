import { isObject } from "./api.ts";
import type { TaskInput } from "../types/task.ts";

export const TASK_IMPORT_LIMIT = 100;
export const TASK_IMPORT_MAX_BYTES = 1024 * 1024;
export const TASK_IMPORT_SIZE_ERROR = "JSONは1 MiB以内で入力してください。";
export const TASK_IMPORT_FIELDS = ["title", "category", "assigneeId", "dueDate", "status", "notes", "audioUrl"] as const satisfies readonly (keyof TaskInput)[];

export function parseTaskImport(source: string): { data: { tasks: unknown[] } } | { error: string } {
  if (new TextEncoder().encode(source).length > TASK_IMPORT_MAX_BYTES) return { error: TASK_IMPORT_SIZE_ERROR };
  let parsed: unknown;
  try { parsed = JSON.parse(source.trim()); }
  catch { return { error: "有効なJSONを入力してください。" }; }

  if (!isObject(parsed) || Object.keys(parsed).length !== 1 || !Array.isArray(parsed.tasks)) {
    return { error: "トップレベルに tasks 配列を持つJSONを入力してください。" };
  }
  if (parsed.tasks.length < 1 || parsed.tasks.length > TASK_IMPORT_LIMIT) return { error: `1回に1〜${TASK_IMPORT_LIMIT}件のタスクを指定してください。` };
  return { data: { tasks: parsed.tasks } };
}
