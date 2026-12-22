import { memberRequest } from "./member-request.mts";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as getDriveFiles } from "../src/app/api/drive/route.ts";
import { GET, POST } from "../src/app/api/tasks/route.ts";
import { DELETE, PATCH } from "../src/app/api/tasks/[id]/route.ts";
import { PUT as putCheck } from "../src/app/api/tasks/[id]/checks/route.ts";
import { POST as appendNote } from "../src/app/api/tasks/[id]/notes/route.ts";
import { formatScheduleDateTime, jstDateParts, todayInJst } from "../src/lib/task-dates.ts";
import type { Task, TaskList } from "../src/types/task.ts";

function write(method: string, body: unknown, id = "") {
  return memberRequest(`http://localhost/api/tasks${id ? `/${id}` : ""}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("タスクの追加・部分更新・削除が一覧に反映される", async () => {
  const seed = (await (await GET(memberRequest())).json()) as TaskList;
  assert.ok(seed.tasks.length > 0);
  const assigneeId = seed.members[0].uid;
  const created = await POST(write("POST", { title: "  機材の確認  ", assigneeId, dueDate: "2028-02-29", notes: "ケーブルを確認" }));
  assert.equal(created.status, 201);
  const { task } = (await created.json()) as { task: Task };
  const context = { params: Promise.resolve({ id: task.id }) };
  assert.equal(task.title, "機材の確認");
  assert.equal(task.status, "todo");

  const changed = await PATCH(write("PATCH", { status: "done" }, task.id), context);
  assert.equal(changed.status, 200);
  assert.deepEqual((await changed.json()).task, { ...task, status: "done" });

  const updatedList = (await (await GET(memberRequest())).json()) as TaskList;
  assert.deepEqual(updatedList.tasks[0], { ...task, status: "done" });

  const deleted = await DELETE(memberRequest(`http://localhost/api/tasks/${task.id}`, { method: "DELETE" }), context);
  assert.equal(deleted.status, 204);
  const finalList = (await (await GET(memberRequest())).json()) as TaskList;
  assert.equal(finalList.tasks.some(({ id }) => id === task.id), false);
  assert.equal((await PATCH(write("PATCH", { status: "todo" }, task.id), context)).status, 404);
});

test("無効な入力は400を返し、既存のタスクを変更しない", async () => {
  for (const input of [null, [], { title: " " }, { title: "日付", dueDate: "2027-02-29" }, { title: "担当者", assigneeId: "missing" }, { title: "状態", status: "unknown" }]) {
    assert.equal((await POST(write("POST", input))).status, 400);
  }
  const previous = (await (await GET(memberRequest())).json()) as TaskList;
  const id = previous.tasks[0].id;
  assert.equal((await PATCH(write("PATCH", { status: null }, id), { params: Promise.resolve({ id }) })).status, 400);
  assert.deepEqual(await (await GET(memberRequest())).json(), previous);
});

test("全員タスクは各メンバーのチェックがそろった時だけ一覧から外れる", async () => {
  const { members } = (await (await GET(memberRequest())).json()) as TaskList;
  const created = await POST(write("POST", { title: "全員で機材確認", assigneeId: "all", status: "done" }));
  assert.equal(created.status, 201);
  const { task } = (await created.json()) as { task: Task };
  const context = { params: Promise.resolve({ id: task.id }) };
  const check = (memberId: string, checked = true) => putCheck(write("PUT", { memberId, checked }, task.id), context);
  assert.equal(task.status, "todo");
  assert.equal((await check("unknown")).status, 400);
  const uid = members[0].uid;
  assert.equal((await check(uid)).status, 200);
  assert.deepEqual((await (await check(uid)).json()).task.checkedBy, [uid]);
  assert.deepEqual((await (await check(uid, false)).json()).task.checkedBy, []);
  await Promise.all(members.slice(0, -1).map(({ uid }) => check(uid)));
  const before = ((await (await GET(memberRequest())).json()) as TaskList).tasks.find(({ id }) => id === task.id);
  assert.equal(before?.status, "doing");
  assert.equal(before.checkedBy?.length, members.length - 1);

  const last = await check(members.at(-1)!.uid);
  assert.equal(last.status, 200);
  assert.equal((await last.json()).task.archived, true);
  assert.equal(((await (await GET(memberRequest())).json()) as TaskList).tasks.some(({ id }) => id === task.id), false);
  assert.equal((await PATCH(write("PATCH", { status: "todo" }, task.id), context)).status, 404);
});

test("期限は日本時間の日付として扱う", () => {
  assert.equal(todayInJst(new Date("2027-01-01T15:00:00Z")), "2027-01-02");
  assert.equal(formatScheduleDateTime("2028-02-29"), "2028年2月29日（火）");
  assert.equal(formatScheduleDateTime("2027-01-03T00:15"), "2027年1月3日（日） 00:15");
  assert.equal(jstDateParts("2027-01-02").day, 6);
  assert.equal(jstDateParts("2027-01-03").day, 0);
});

test("音源URLを保存・更新でき、通常のWebリンク以外は拒否する", async () => {
  const audioUrl = "https://drive.google.com/open?id=mock-audio";
  const created = await POST(write("POST", { title: "リハーサル音源を確認", audioUrl }));
  assert.equal(created.status, 201);
  const { task } = (await created.json()) as { task: Task };
  const params = { params: Promise.resolve({ id: task.id }) };
  assert.equal(task.audioUrl, audioUrl);
  for (const invalid of ["javascript:alert(1)", "//example.com/audio", "https://name:password@example.com/audio", 42]) {
    assert.equal((await PATCH(write("PATCH", { audioUrl: invalid }, task.id), params)).status, 400);
  }
  const unchanged = await PATCH(write("PATCH", { notes: "確認済み" }, task.id), params);
  assert.equal((await unchanged.json()).task.audioUrl, audioUrl);
  const cleared = await PATCH(write("PATCH", { audioUrl: null }, task.id), params);
  assert.equal((await cleared.json()).task.audioUrl, null);
});

test("カテゴリを登録、変更でき、日時付きのメモ追記をタスク編集時にも保持する", async () => {
  const created = await POST(write("POST", { title: "進行確認", category: "スケジュール", notes: "元のメモの内容" }));
  assert.equal(created.status, 201);
  const { task } = (await created.json()) as { task: Task };
  assert.equal(task.category, "schedule");
  const params = { params: Promise.resolve({ id: task.id }) };

  const writeNote = (text: string, key: string) => appendNote(memberRequest(`http://localhost/api/tasks/${task.id}/notes`, {
    method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify({ text }),
  }), params);
  const results = await Promise.all([writeNote("  1件目の追記  ", "note-1"), writeNote("1件目の追記", "note-1")]);
  assert.deepEqual(results.map((response) => response.status).sort(), [200, 201]);
  assert.equal((await writeNote("違う内容", "note-1")).status, 409);
  assert.equal((await writeNote("2件目の追記\n複数行", "note-2")).status, 201);
  assert.equal((await writeNote("  ", "note-empty")).status, 400);
  assert.equal((await PATCH(write("PATCH", { category: "未定義カテゴリ" }, task.id), params)).status, 400);
  const updated = await PATCH(write("PATCH", { category: "planning", status: "doing" }, task.id), params);
  assert.equal(updated.status, 200);
  const saved = ((await (await GET(memberRequest())).json()) as TaskList).tasks.find(({ id }) => id === task.id);
  assert.equal(saved?.category, "planning");
  assert.equal(saved.notes, "元のメモの内容");
  assert.deepEqual(saved.noteEntries?.map((note) => note.text), ["1件目の追記", "2件目の追記\n複数行"]);
  saved.noteEntries?.forEach((note) => assert.match(note.createdAt, /^\d{4}-\d{2}-\d{2}T.*Z$/));
});

test("Drive API はサーバー側のモックファイル一覧を返す", async () => {
  const response = await getDriveFiles(memberRequest());
  assert.equal(response.status, 200);
  const { files } = (await response.json()) as { files: { name: string; mimeType: string; webViewLink: string }[] };
  assert.ok(files.some((file) => file.mimeType === "application/pdf"));
  assert.ok(files.every((file) => file.name && new URL(file.webViewLink).hostname === "drive.google.com"));
});
