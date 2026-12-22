import { collection } from './firebase/scope.ts';
import { randomUUID } from "node:crypto";
import { isObject } from "./api.ts";
import { isActiveMember, isKnownMember, membersForHistory } from "./members.ts";
import { findSchedule, listSchedules } from "./schedule-data.ts";
import { isCalendarDate } from "./task-dates.ts";
import type { Live, LiveAfterParty, LiveInput, LiveSchedule } from "../types/live.ts";
import type { Schedule, ScheduleWithLive } from "../types/schedule.ts";

type LiveRecord = LiveInput & { id: string };

export function linkedLiveId(scheduleId: string) {
  return Array.from(collection('lives').values()).find((live) => live.scheduleId === scheduleId)?.id ?? null;
}

export function withLinkedLive(schedule: Schedule): ScheduleWithLive {
  return { ...schedule, liveId: linkedLiveId(schedule.id) };
}

function asLiveSchedule(schedule: Schedule): LiveSchedule {
  const { id, title, status, decidedDate } = schedule;
  return { id, title, status, decidedDate, liveId: linkedLiveId(id) };
}

function asLive(record: LiveRecord): Live {
  const linked = record.scheduleId ? findSchedule(record.scheduleId) : undefined;
  const schedule = linked ? asLiveSchedule(linked) : null;
  return { ...record, schedule, displayDate: schedule ? schedule.decidedDate?.slice(0, 10) ?? null : record.date };
}

export function findLive(id: string) {
  const record = collection('lives').get(id);
  return record ? asLive(record) : undefined;
}

export function availableLiveSchedules() {
  return listSchedules().filter((schedule) => schedule.type === "live").map(asLiveSchedule);
}

export function listLives() {
  return Array.from(collection('lives').values(), asLive).sort((a, b) => (a.displayDate ?? "9999-99-99").localeCompare(b.displayDate ?? "9999-99-99"));
}

function isOptionalTime(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value));
}

function isLineList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 50 && value.every((line: unknown) => typeof line === "string" && line.trim().length > 0 && line.length <= 120);
}

function isYen(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function validateAfterParty(value: unknown): { afterParty: LiveAfterParty } | { error: string } {
  if (!isObject(value) || typeof value.enabled !== "boolean") return { error: "打ち上げの有無を選択してください。" };
  const { enabled, feePerPerson = null, guestFeePerPerson, members = {}, memo = "" } = value;
  if ((enabled || feePerPerson !== null) && !isYen(feePerPerson)) return { error: "メンバーの打ち上げ料金を0円以上の整数で入力してください。" };
  if (guestFeePerPerson !== undefined && !isYen(guestFeePerPerson) && !(guestFeePerPerson === null && !enabled)) return { error: "来場者の打ち上げ料金を0円以上の整数で入力してください。" };
  if (typeof memo !== "string" || memo.length > 2000) return { error: "打ち上げメモは2,000文字以内で入力してください。" };
  if (!isObject(members)) return { error: "打ち上げのメンバー出欠を確認してください。" };
  const attendance: LiveAfterParty["members"] = {};
  for (const [id, response] of Object.entries(members)) {
    if (!isKnownMember(id) || !isObject(response) || typeof response.isAttending !== "boolean" || typeof response.isPaid !== "boolean") return { error: "打ち上げのメンバー出欠と支払状況を確認してください。" };
    attendance[id] = { isAttending: response.isAttending, isPaid: response.isAttending && response.isPaid };
  }
  const afterParty: LiveAfterParty = { enabled, feePerPerson: typeof feePerPerson === "number" ? feePerPerson : null, members: attendance, memo: memo.trim() };
  if (guestFeePerPerson === null || isYen(guestFeePerPerson)) afterParty.guestFeePerPerson = guestFeePerPerson;
  return { afterParty };
}

export function validateLive(body: unknown): { data: LiveInput } | { error: string } {
  if (!isObject(body)) return { error: "無効な入力です。" };
  const { title, date = null, venue = "", openTime = null, startTime = null, coPerformers = [], slotMinutes = null, setlist = [], memo = "", scheduleId = null } = body;
  if (typeof title !== "string" || !title.trim() || title.trim().length > 120) return { error: "ライブ名を1〜120文字で入力してください。" };
  if (date !== null && !isCalendarDate(date)) return { error: "有効な開催日を入力してください。" };
  if (!isOptionalTime(openTime) || !isOptionalTime(startTime)) return { error: "有効な開場・開演時刻を入力してください。" };
  if (typeof venue !== "string" || venue.trim().length > 120) return { error: "会場名は120文字以内で入力してください。" };
  if (slotMinutes !== null && (typeof slotMinutes !== "number" || !Number.isInteger(slotMinutes) || slotMinutes < 1 || slotMinutes > 1440)) return { error: "持ち時間は1〜1440分の整数で入力してください。" };
  if (!isLineList(coPerformers) || !isLineList(setlist)) return { error: "対バンとセットリストは、各行を120文字以内、各50件以内で入力してください。" };
  if (typeof memo !== "string" || memo.trim().length > 2000) return { error: "メモは2,000文字以内で入力してください。" };
  if (scheduleId !== null && typeof scheduleId !== "string") return { error: "連携する日程を選択してください。" };

  const data: LiveInput = { title: title.trim(), date, venue: venue.trim(), openTime, startTime, coPerformers: coPerformers.map((line) => line.trim()), slotMinutes, setlist: setlist.map((line) => line.trim()), memo: memo.trim(), scheduleId };
  for (const [field, label] of [["ticketPrice", "チケット単価"], ["quotaAmount", "ノルマ金額"]] as const) {
    const value = body[field];
    if (value === undefined) continue;
    if (value !== null && !isYen(value)) return { error: `${label}を0円以上の整数で入力してください。` };
    data[field] = value;
  }
  if (Object.hasOwn(body, "afterParty")) {
    const result = validateAfterParty(body.afterParty);
    if ("error" in result) return result;
    data.afterParty = result.afterParty;
  }
  return { data };
}

export function setMemberAfterPartyPaid(id: string, memberId: string, isPaid: boolean) {
  const record = collection('lives').get(id);
  if (!record) return { error: "ライブが見つかりません。", status: 404 };
  const settings = record.afterParty;
  const attendee = settings?.members[memberId];
  if (!settings?.enabled || !attendee?.isAttending || !isActiveMember(memberId)) return { error: "打ち上げに参加する有効なメンバーの支払状況のみ変更できます。", status: 409 };
  const afterParty = { ...settings, members: { ...settings.members, [memberId]: { ...attendee, isPaid } } };
  collection('lives').set(id, { ...record, afterParty });
  return { afterParty };
}

export function saveLive(input: LiveInput, id?: string): { live: Live } | { error: string; status: number } {
  if (id && !collection('lives').has(id)) return { error: "ライブが見つかりません。", status: 404 };
  if (input.scheduleId !== null) {
    if (findSchedule(input.scheduleId)?.type !== "live") return { error: "日程調整からライブの予定を選択してください。", status: 400 };
    const existing = linkedLiveId(input.scheduleId);
    if (existing && existing !== id) return { error: "この予定にはすでにライブ情報が登録されています。", status: 409 };
  }
  const previous = id ? collection('lives').get(id) : undefined;
  const record = { ...previous, ...input, id: id ?? randomUUID() };
  if (input.afterParty) {
    const members = { ...input.afterParty.members };
    for (const { uid } of membersForHistory().filter((member) => member.disabled)) {
      const saved = previous?.afterParty?.members[uid];
      const requested = members[uid];
      if (requested && (!saved || requested.isAttending !== saved.isAttending || requested.isPaid !== saved.isPaid)) {
        return { error: "無効なメンバーの打ち上げ記録は変更できません。", status: 409 };
      }
      if (saved) members[uid] = saved;
    }
    record.afterParty = { ...input.afterParty, members };
  }
  if (record.afterParty && record.afterParty.guestFeePerPerson === undefined && previous?.afterParty?.guestFeePerPerson != null) {
    record.afterParty = { ...record.afterParty, guestFeePerPerson: previous.afterParty.guestFeePerPerson };
  }
  collection('lives').set(record.id, record);
  return { live: asLive(record) };
}
