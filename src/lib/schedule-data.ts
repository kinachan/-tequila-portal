import { collection } from './firebase/scope.ts';
import { randomUUID } from "node:crypto";
import { isObject } from "./api.ts";
import { activeMembers } from "./members.ts";
import type { TaskMember } from "../types/task.ts";
import { isJstDateTime } from "./task-dates.ts";
import {
  hasAnswered, MAX_CANDIDATES, MAX_SCHEDULE_FIELDS, SCHEDULE_STATUSES, SCHEDULE_TYPES, SCHEDULE_VOTES,
  type Schedule, type ScheduleField, type ScheduleInput, type ScheduleNotification,
  type ScheduleResponse, type ScheduleStatus, type ScheduleType, type ScheduleVote,
} from "../types/schedule.ts";

export function listSchedules() {
  return Array.from(collection('schedules').values()).reverse();
}

export function findSchedule(id: string) {
  return collection('schedules').get(id);
}

export function validateSchedule(body: unknown): { data: ScheduleInput } | { error: string } {
  if (!isObject(body)) return { error: "無効な入力です。" };
  const { title, type, status, candidates, decidedDate, fields = [] } = body;
  if (typeof title !== "string" || !title.trim() || title.trim().length > 120) return { error: "予定名を1〜120文字で入力してください。" };
  if (typeof type !== "string" || !Object.hasOwn(SCHEDULE_TYPES, type)) return { error: "予定の種類を選択してください。" };
  if (typeof status !== "string" || !Object.hasOwn(SCHEDULE_STATUSES, status)) return { error: "予約状況を選択してください。" };
  if (!Array.isArray(candidates) || candidates.length === 0 || candidates.length > MAX_CANDIDATES || !candidates.every(isJstDateTime)) {
    return { error: `候補日時を1〜${MAX_CANDIDATES}件入力してください。` };
  }
  if (new Set(candidates).size !== candidates.length) return { error: "同じ候補日時が重複しています。" };
  if (status === "confirmed" && (typeof decidedDate !== "string" || !candidates.includes(decidedDate))) return { error: "確定日時を候補から選択してください。" };
  if (!Array.isArray(fields) || fields.length > MAX_SCHEDULE_FIELDS) return { error: `任意項目は${MAX_SCHEDULE_FIELDS}件まで追加できます。` };
  const items: ScheduleField[] = [];
  for (const field of fields) {
    if (!isObject(field) || typeof field.label !== "string" || !field.label.trim() || field.label.trim().length > 40 || typeof field.value !== "string" || field.value.trim().length > 500) {
      return { error: "任意項目には項目名（1〜40文字）と内容（500文字以内）を入力してください。" };
    }
    items.push({ label: field.label.trim(), value: field.value.trim() });
  }
  return { data: { title: title.trim(), type: type as ScheduleType, status: status as ScheduleStatus, candidates: [...candidates].sort(), decidedDate: status === "confirmed" ? decidedDate as string : null, fields: items } };
}

export function validateResponse(event: Schedule, body: unknown): { data: ScheduleResponse } | { error: string } {
  if (!isObject(body) || !isObject(body.votes)) return { error: "候補ごとの回答を入力してください。" };
  const { votes, comment = "" } = body;
  if (typeof comment !== "string" || comment.trim().length > 500) return { error: "コメントは500文字以内で入力してください。" };
  if (Object.keys(votes).length !== event.candidates.length || !event.candidates.every((candidate) => SCHEDULE_VOTES.some((vote) => vote === votes[candidate]))) {
    return { error: "現在のすべての候補に○・△・×で回答してください。" };
  }
  return { data: { votes: votes as Record<string, ScheduleVote>, comment: comment.trim() } };
}

function everyoneAnswered(event: Schedule, members = activeMembers()) {
  return members.length > 0 && members.every((member) => hasAnswered(event.candidates, event.responses[member.uid]));
}

function notify(event: Schedule) {
  const id = randomUUID();
  collection('scheduleNotifications').set(id, { id, scheduleId: event.id, title: event.title, createdAt: new Date().toISOString(), readBy: [] });
}

export function reconcileScheduleMembers(previous: TaskMember[]) {
  for (const event of collection('schedules').values()) {
    if (!everyoneAnswered(event, previous) && everyoneAnswered(event)) notify(event);
  }
}

function save(event: Schedule, previous?: Schedule) {
  collection('schedules').set(event.id, event);
  if (everyoneAnswered(event) && (!previous || !everyoneAnswered(previous))) {
    notify(event);
  }
  return event;
}

export function saveSchedule(input: ScheduleInput, previous?: Schedule) {
  const responses: Schedule["responses"] = {};
  for (const [memberId, response] of Object.entries(previous?.responses ?? {})) {
    const votes = Object.fromEntries(Object.entries(response.votes).filter(([candidate]) => input.candidates.includes(candidate)));
    if (Object.keys(votes).length) responses[memberId] = { ...response, votes };
  }
  return save({ ...input, id: previous?.id ?? randomUUID(), responses }, previous);
}

export function saveScheduleResponse(event: Schedule, memberId: string, response: ScheduleResponse) {
  return save({ ...event, responses: { ...event.responses, [memberId]: response } }, event);
}

export function listNotifications(memberId: string): ScheduleNotification[] {
  return Array.from(collection('scheduleNotifications').values()).reverse().map(({ readBy, ...item }) => ({ ...item, read: readBy.includes(memberId) }));
}

export function markNotificationsRead(memberId: string, ids: string[]) {
  for (const id of ids) {
    const item = collection('scheduleNotifications').get(id);
    if (item && !item.readBy.includes(memberId)) item.readBy.push(memberId);
  }
}
