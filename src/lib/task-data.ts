import { collection } from './firebase/scope.ts';
import { randomUUID } from "node:crypto";
import { isCalendarDate } from "./task-dates.ts";
import { ALL_MEMBERS, TASK_STATUSES, taskCategory, type Task, type TaskInput } from "../types/task.ts";
import { activeMembers, isActiveMember, membersForHistory } from "./members.ts";

export function listTasks() {
  return { tasks: Array.from(collection('tasks').values()).reverse().filter((task) => !task.archived), members: membersForHistory() };
}

export function validateTask(value: Record<string, unknown>, originalAssignee?: string | null): { data: TaskInput } | { error: string } {
  const { title, assigneeId = null, dueDate = null, status = "todo", notes = "", audioUrl = null, category = "other" } = value;
  if (typeof title !== "string" || !title.trim() || title.trim().length > 120) {
    return { error: "タスク名を1〜120文字で入力してください。" };
  }
  if (assigneeId !== null && assigneeId !== ALL_MEMBERS && assigneeId !== originalAssignee && !isActiveMember(assigneeId)) {
    return { error: "一覧から担当者を選択してください。" };
  }
  if (dueDate !== null && !isCalendarDate(dueDate)) {
    return { error: "有効な期限を入力してください。" };
  }
  const validStatus = TASK_STATUSES.find((option) => option === status);
  if (!validStatus) return { error: "有効なステータスを選択してください。" };
  const validCategory = taskCategory(category);
  if (!validCategory) return { error: "カテゴリは楽曲・企画・スケジュール・その他から選択してください。" };
  if (typeof notes !== "string" || notes.length > 2000) {
    return { error: "メモは2,000文字以内で入力してください。" };
  }
  let link: URL | null = null;
  if (audioUrl !== null && audioUrl !== "") {
    link = typeof audioUrl === "string" && audioUrl.length <= 2048 && /^https?:\/\//i.test(audioUrl.trim()) ? URL.parse(audioUrl.trim()) : null;
    if (!link || link.username || link.password) return { error: "音源URLには有効な http または https のURLを入力してください。" };
  }
  return { data: { title: title.trim(), assigneeId: typeof assigneeId === "string" ? assigneeId : null, dueDate, status: validStatus, notes: notes.trim(), audioUrl: link?.href ?? null, category: validCategory } };
}

export function createTask(input: TaskInput) {
  return updateTask(randomUUID(), input);
}

export function getTask(id: string) {
  return collection('tasks').get(id);
}

function taskRecord(id: string, input: TaskInput, previous?: Task) {
  const task: Task = { ...input, id };
  if (previous?.noteEntries) task.noteEntries = previous.noteEntries;
  if (input.assigneeId === ALL_MEMBERS) {
    task.checkedBy = previous?.checkedBy ?? [];
    task.status = task.checkedBy.some(isActiveMember) ? "doing" : "todo";
  }
  return task;
}

export function updateTask(id: string, input: TaskInput) {
  const task = taskRecord(id, input, collection('tasks').get(id));
  collection('tasks').set(id, task);
  return task;
}

export function importTasks(input: TaskInput[], requestId: string | null) {
  const payload = JSON.stringify(input);
  const previous = requestId ? collection('taskImports').get(requestId) : undefined;
  if (previous) {
    if (previous.payload !== payload) return { error: "同じインポートIDが別の内容ですでに使われています。" };
    return { count: previous.count, repeated: true };
  }

  const records = input.map((item) => taskRecord(randomUUID(), item));
  for (const record of records.reverse()) collection('tasks').set(record.id, record);
  if (requestId) collection('taskImports').set(requestId, { payload, count: records.length });
  return { count: records.length, repeated: false };
}

export function updateTaskCheck(task: Task, memberId: string, checked: boolean) {
  const checks = new Set(task.checkedBy);
  if (checked) checks.add(memberId);
  else checks.delete(memberId);

  const active = activeMembers();
  const finished = active.length > 0 && active.every((member) => checks.has(member.uid));
  const next: Task = { ...task, checkedBy: [...checks], status: finished ? "done" : active.some((member) => checks.has(member.uid)) ? "doing" : "todo" };
  if (finished) next.archived = true;
  collection('tasks').set(task.id, next);
  return next;
}

export function reconcileTaskMembers() {
  const active = activeMembers();
  for (const task of collection('tasks').values()) {
    if (task.assigneeId !== ALL_MEMBERS || task.archived) continue;
    const checked = active.filter((member) => task.checkedBy?.includes(member.uid)).length;
    if (active.length > 0 && checked === active.length) collection('tasks').set(task.id, { ...task, archived: true, status: "done" });
    else if (task.status !== (checked ? "doing" : "todo")) collection('tasks').set(task.id, { ...task, status: checked ? "doing" : "todo" });
  }
}

export function appendTaskNote(id: string, text: string, requestId?: string) {
  const task = collection('tasks').get(id);
  if (!task || task.archived) return { error: "タスクが見つかりません。", status: 404 } as const;
  const notes = task.noteEntries ?? [];
  const previous = requestId ? notes.find((note) => note.id === requestId) : undefined;
  if (previous) {
    if (previous.text !== text) return { error: "同じ追記IDが別のメモですでに使われています。", status: 409 } as const;
    return { task, status: 200 } as const;
  }
  const note = { id: requestId ?? randomUUID(), text, createdAt: new Date().toISOString() };
  const updated = { ...task, noteEntries: [...notes, note] };
  collection('tasks').set(id, updated);
  return { task: updated, status: 201 } as const;
}

export function deleteTask(id: string) {
  return collection('tasks').delete(id);
}
