import { collection } from "./firebase/scope.ts";
import { randomUUID } from "node:crypto";
import { isObject } from "./api.ts";
import { findLive } from "./live-data.ts";
import { isActiveMember, membersForHistory } from "./members.ts";
import { normalizeTicketReading } from "./ticket-reading.ts";
import { TICKET_STATUSES, type AfterParty, type Ticket, type TicketBook, type TicketRequest, type TicketStatus } from "../types/ticket.ts";
import type { Collections } from "../types/firebase.ts";

type Invalid = { error: string; status: 400 | 404 | 409 };

function liveTickets(liveId: string) {
  return Array.from(collection("tickets").values()).filter((ticket) => ticket.liveId === liveId);
}

function ticketFromDocument({ liveId, ...ticket }: Collections["tickets"]): Ticket {
  void liveId;
  return ticket;
}

export function readTicketBook(liveId: string): TicketBook | undefined {
  const live = findLive(liveId);
  if (!live) return;
  const { title, displayDate, afterParty, ticketPrice, quotaAmount } = live;
  return { live: { title, displayDate, afterParty, ticketPrice, quotaAmount }, tickets: liveTickets(liveId).reverse().map(ticketFromDocument), members: membersForHistory() };
}

function validateRequest(input: unknown): { data: TicketRequest } | Invalid {
  if (!isObject(input)) return { error: "入力内容を確認してください。", status: 400 };
  const { reading, quantity } = input;
  const normalized = typeof reading === "string" && reading.length <= 120 ? normalizeTicketReading(reading) : "";
  if (!/^[ぁ-ゖゝゞー\u3099\u309A]{1,80}$/u.test(normalized) || !/[ぁ-ゖ]/u.test(normalized)) {
    return { error: "よみかたをひらがな、またはカタカナで入力してください。", status: 400 };
  }
  if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 1) {
    return { error: "チケット枚数を1以上の整数で入力してください。", status: 400 };
  }
  return { data: { reading: normalized, quantity } };
}

function validateAfterParty(value: unknown): { afterParty: AfterParty | null } | Invalid {
  if (value === null) return { afterParty: null };
  if (!isObject(value) || typeof value.isAttending !== "boolean") return { error: "打ち上げの参加有無を選択してください。", status: 400 };
  const { count, fee, isPaid, memo = "" } = value;
  if (typeof memo !== "string" || memo.length > 2000) return { error: "打ち上げメモは2,000文字以内で入力してください。", status: 400 };
  const note = memo.trim();
  if (!value.isAttending) return { afterParty: { isAttending: false, count: 0, fee: null, isPaid: false, ...(note ? { memo: note } : {}) } };
  if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 1) return { error: "打ち上げの参加人数を1以上の整数で入力してください。", status: 400 };
  if (typeof fee !== "number" || !Number.isSafeInteger(fee) || fee < 0) return { error: "打ち上げの参加料を0円以上の整数で入力してください。", status: 400 };
  if (typeof isPaid !== "boolean") return { error: "打ち上げの支払状況を選択してください。", status: 400 };

  return { afterParty: { isAttending: true, count, fee, isPaid, ...(note ? { memo: note } : {}) } };
}

export function writeTicket(liveId: string, input: unknown, ticketId?: string): { ticket: Ticket } | Invalid {
  const live = findLive(liveId);
  if (!live) return { error: "ライブが見つかりません。", status: 404 };
  const tickets = liveTickets(liveId);
  const stored = ticketId ? tickets.find((item) => item.id === ticketId) : undefined;
  const ticket = stored && ticketFromDocument(stored);
  if (ticketId && !ticket) return { error: "予約が見つかりません。", status: 404 };
  if (!isObject(input)) return { error: "入力内容を確認してください。", status: 400 };

  const values = { ...ticket, ...input };
  const reservation = validateRequest(values);
  if ("error" in reservation) return reservation;
  const { invitedBy = null, status = "reserved", isCollected = false, memo = "" } = values;
  if (invitedBy !== null && invitedBy !== ticket?.invitedBy && !isActiveMember(invitedBy)) return { error: "有効な紹介メンバーを一覧から選択してください。", status: 400 };
  if (typeof status !== "string" || !Object.hasOwn(TICKET_STATUSES, status)) return { error: "有効な精算状況を選択してください。", status: 400 };
  if (typeof isCollected !== "boolean" || typeof memo !== "string" || memo.length > 2000) return { error: "受取状況とメモの入力内容を確認してください。", status: 400 };

  const updated: Ticket = { ...ticket, ...reservation.data, id: ticketId ?? randomUUID(), invitedBy, status: status as TicketStatus, isCollected, memo: memo.trim() };
  if (Object.hasOwn(input, "isAttended")) {
    if (typeof input.isAttended !== "boolean") return { error: "ライブ来場の状態を確認してください。", status: 400 };
    if (input.isAttended && updated.status === "cancelled") return { error: "キャンセル済みの予約は来場済みにできません。", status: 409 };
    updated.isAttended = input.isAttended;
  }
  if (Object.hasOwn(input, "afterParty")) {
    if (!live.afterParty?.enabled) return { error: "この公演は打ち上げなしに設定されています。", status: 409 };
    const result = validateAfterParty(input.afterParty);
    if ("error" in result) return result;
    updated.afterParty = result.afterParty;
  }
  if (Object.hasOwn(input, "afterPartyPaid")) {
    if (typeof input.afterPartyPaid !== "boolean" || !ticketId) return { error: "打ち上げの支払状況を確認してください。", status: 400 };
    if (!live.afterParty?.enabled || updated.status === "cancelled" || !updated.afterParty?.isAttending) return { error: "打ち上げに参加する有効な予約の支払状況のみ変更できます。", status: 409 };
    if (updated.afterParty.fee === null) return { error: "先に打ち上げの参加料を入力してください。", status: 409 };
    updated.afterParty = { ...updated.afterParty, isPaid: input.afterPartyPaid };
  }
  if (tickets.some((record) => record.id !== updated.id && record.reading === updated.reading)) {
    return { error: "この公演には同じよみかたの予約があります。入力内容をご確認ください。", status: 409 };
  }
  collection("tickets").set(updated.id, { ...updated, liveId });
  return { ticket: updated };
}
