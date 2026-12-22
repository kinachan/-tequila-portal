import { memberRequest } from "./member-request.mts";
import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "../src/app/api/tasks/route.ts";
import { POST as importBatch } from "../src/app/api/tasks/import/route.ts";
import { TASK_IMPORT_LIMIT, TASK_IMPORT_MAX_BYTES } from "../src/lib/task-import.ts";
import type { TaskList } from "../src/types/task.ts";

function send(source: string, key?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (key !== undefined) headers.set("Idempotency-Key", key);
  return importBatch(memberRequest("http://localhost/api/tasks/import", { method: "POST", headers, body: source }));
}

const taskList = async () => (await (await GET(memberRequest())).json()) as TaskList;

test("一括登録は既存タスクを保ち、JSON順に担当・期限・進捗などを追加する", async () => {
  const before = await taskList();
  const existingTitle = before.tasks[0].title;
  const audioUrl = "https://drive.google.com/open?id=batch-audio";
  const batch = { tasks: [
    { title: existingTitle, assigneeId: before.members[0].uid, dueDate: "2028-02-29", status: "doing", notes: "機材を確認", audioUrl, category: "楽曲" },
    { title: "みんなで確認", assigneeId: "all", status: "done", category: "planning" },
    { title: "未割当を登録" },
  ] };
  const response = await send(`\uFEFF${JSON.stringify(batch)}`);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { count: 3 });
  const { tasks: after } = await taskList();
  const [first, second, third, ...previous] = after;
  assert.deepEqual(previous, before.tasks);
  assert.notEqual(first.id, before.tasks[0].id);
  assert.deepEqual(first, { id: first.id, ...batch.tasks[0], category: "music" });
  assert.deepEqual(second, { id: second.id, title: "みんなで確認", assigneeId: "all", dueDate: null, status: "todo", notes: "", audioUrl: null, category: "planning", checkedBy: [] });
  assert.deepEqual(third, { id: third.id, title: "未割当を登録", assigneeId: null, dueDate: null, status: "todo", notes: "", audioUrl: null, category: "other" });
});

test("不正な行の番号を返し、正常な行も含めて登録しない", async () => {
  const before = await taskList();
  const response = await send(JSON.stringify({ tasks: [
    { title: "有効なタスク" }, { title: "期限が無効", dueDate: "2027-02-29" }, { title: "未対応の項目", assignee: "aki" }, null, { title: "カテゴリ未対応", category: "meeting" },
  ] }));
  assert.equal(response.status, 400);
  const { error } = (await response.json()) as { error: string };
  assert.match(error, /2件目: .*期限/);
  assert.match(error, /3件目: .*assignee/);
  assert.match(error, /4件目: .*オブジェクト/);
  assert.match(error, /5件目: .*カテゴリ/);
  assert.deepEqual(await taskList(), before);
});

test("不正なJSON、配列の形式、件数とサイズの上限を検証する", async () => {
  const before = await taskList();
  for (const source of ["{", "[]", '{"items":[]}', '{"tasks":[]}', JSON.stringify({ tasks: Array.from({ length: TASK_IMPORT_LIMIT + 1 }, () => ({ title: "確認" })) }), " ".repeat(TASK_IMPORT_MAX_BYTES + 1)]) {
    assert.equal((await send(source)).status, 400);
  }
  assert.deepEqual(await taskList(), before);
});

test("同じキーで同時リトライしても二重登録せず、内容のすり替えは拒否する", async () => {
  const before = await taskList();
  const source = JSON.stringify({ tasks: [{ title: "一括リトライ確認" }] });
  const results = await Promise.all([send(source, "test-retry-key"), send(source, "test-retry-key")]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 201]);
  for (const result of results) assert.deepEqual(await result.json(), { count: 1 });
  const conflict = await send(JSON.stringify({ tasks: [{ title: "別のタスク" }] }), "test-retry-key");
  assert.equal(conflict.status, 409);
  const after = await taskList();
  assert.deepEqual(after.tasks.slice(1), before.tasks);
  assert.equal(after.tasks[0].title, "一括リトライ確認");
});
