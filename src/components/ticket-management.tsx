"use client";

import { ArrowLeft, CalendarDays, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { request } from "@/lib/api";
import { normalizeTicketReading } from "@/lib/ticket-reading";
import { formatYen, ticketFinance } from "@/lib/ticket-finance";
import type { LiveAfterParty } from "@/types/live";
import { TICKET_STATUSES, type AfterParty, type Ticket, type TicketBook, type TicketInput } from "@/types/ticket";
import { memberLabel, type MemberReference } from "@/types/task";
import { DeleteDialog } from "./delete-dialog";
import { JstDate } from "./jst-date";
import { LiveLoadState } from "./live-load-state";
import { AfterPartyRoster } from "./after-party-roster";
import { LiveFinance } from "./live-finance";
import { ReservationLink } from "./reservation-link";

export function TicketManagement({ liveId }: { liveId: string }) {
  const endpoint = `/api/lives/${encodeURIComponent(liveId)}/tickets`;
  const [book, setBook] = useState<TicketBook | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [ticketPending, setTicketPending] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Ticket | null>(null);
  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    if (ticketPending) return;
    const controller = new AbortController();
    void request(endpoint, { cache: "no-store", signal: controller.signal })
      .then((response) => response.json() as Promise<TicketBook>)
      .then((data) => { if (!controller.signal.aborted) setBook(data); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "チケット情報を読み込めませんでした。"); });
    return () => controller.abort();
  }, [endpoint, attempt, ticketPending]);

  function reload() {
    setError("");
    setAttempt((value) => value + 1);
  }

  async function writeTicket(ticket: Partial<TicketInput> & { afterPartyPaid?: boolean }, id?: string) {
    const response = await request(id ? `${endpoint}/${encodeURIComponent(id)}` : endpoint, {
      method: id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ticket),
    });
    const result = (await response.json()) as { ticket: Ticket };
    setBook((current) => current && { ...current, tickets: id ? current.tickets.map((item) => item.id === id ? result.ticket : item) : [result.ticket, ...current.tickets] });
  }

  async function save(ticket: TicketInput, id?: string) {
    setNotice("");
    setTicketPending(true);
    try {
      await writeTicket(ticket, id);
      setEditing(null);
      if (!id) setKeyword("");
      setNotice(id ? "予約を更新しました。" : "予約を登録しました。");
    } finally {
      setTicketPending(false);
    }
  }

  async function remove(id: string) {
    setTicketPending(true);
    setError("");
    try {
      await request(`${endpoint}/${encodeURIComponent(id)}`, { method: "DELETE" });
      setBook((current) => current && { ...current, tickets: current.tickets.filter((ticket) => ticket.id !== id) });
      setNotice("予約を削除しました。");
    } finally {
      setTicketPending(false);
    }
  }

  async function quickUpdate(action: () => Promise<void>) {
    setError("");
    setTicketPending(true);
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "状態を更新できませんでした。"); }
    finally { setTicketPending(false); }
  }

  function changeMemberPaid(memberId: string, isPaid: boolean) {
    void quickUpdate(async () => {
      const response = await request(`/api/lives/${encodeURIComponent(liveId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberId, isPaid }) });
      const { afterParty } = (await response.json()) as { afterParty: LiveAfterParty };
      setBook((current) => current && { ...current, live: { ...current.live, afterParty } });
    });
  }

  const active = book?.tickets.filter((ticket) => ticket.status !== "cancelled") ?? [];
  const lookup = normalizeTicketReading(keyword);
  const visible = book?.tickets.filter((ticket) => ticket.reading.includes(lookup)) ?? [];
  const settings = book?.live.afterParty;
  const feePerPerson = settings?.enabled ? settings.guestFeePerPerson ?? settings.feePerPerson : null;
  const quickDisabled = ticketPending || editing !== null;

  return (
    <>
      <Link href={`/lives/${encodeURIComponent(liveId)}`} className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-green-ink hover:underline"><ArrowLeft size={16} aria-hidden="true" />ライブ詳細</Link>
      <h1 className="mb-2 text-3xl font-bold tracking-tight sm:text-[2.5rem] sm:leading-tight">チケット管理</h1>
      {!book ? <LiveLoadState error={error} retry={reload} /> : (
        <>
          <p className="mb-6 flex flex-wrap items-center gap-2 text-sm font-medium text-muted"><span className="font-bold wrap-anywhere text-ink">{book.live.title}</span>{book.live.displayDate && <span className="inline-flex items-center gap-1.5"><CalendarDays size={15} aria-hidden="true" /><JstDate value={book.live.displayDate} /></span>}</p>
          {notice && <p role="status" className="mb-3 text-sm font-medium text-green-ink">{notice}</p>}
          {error && <p role="alert" className="mb-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
          <ReservationLink key={liveId} endpoint={`${endpoint}/link`} />
          <section aria-labelledby="ticket-list-title" className="overflow-hidden rounded-2xl border border-line bg-panel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <div>
                <h2 id="ticket-list-title" className="text-lg font-bold">予約一覧</h2>
                <p className="mt-1 text-sm text-muted">有効 {active.length} 件 / {active.reduce((total, ticket) => total + BigInt(ticket.quantity), 0n).toString()} 枚</p>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <input type="search" aria-label="よみかたで絞り込み" placeholder="よみかたで絞り込み" className="form-control min-w-0 sm:w-52" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
                <button type="button" aria-label="予約を再読み込み" className="button-secondary size-11 shrink-0 px-0" disabled={ticketPending} onClick={reload}><RefreshCw size={16} aria-hidden="true" /></button>
                <button type="button" disabled={ticketPending} aria-expanded={editing === "new"} className="button-primary" onClick={() => { setNotice(""); setEditing(editing === "new" ? null : "new"); }}><Plus size={16} aria-hidden="true" />予約を追加</button>
              </div>
            </div>
            {editing === "new" && <div className="border-b border-line px-4 pb-4 sm:px-5"><TicketEditor members={book.members} feePerPerson={feePerPerson} onSave={save} onCancel={() => setEditing(null)} /></div>}
            {!visible.length && <p className="p-5 text-sm text-muted">{book.tickets.length ? "該当する予約がありません。" : "予約はまだありません。"}</p>}
            <ul className="divide-y divide-line">
              {visible.map((ticket) => (
                <li key={ticket.id} className="px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold wrap-anywhere">{ticket.reading} <span className="ml-1 text-sm font-normal text-muted">{ticket.quantity} 枚</span></p>
                      {ticket.invitedBy && <p className="text-xs text-muted">紹介 {book.members.find((member) => member.uid === ticket.invitedBy)?.displayName}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className={`rounded-md px-2 py-1 ${ticket.status === "paid" ? "bg-green-soft text-green-ink" : ticket.status === "cancelled" ? "bg-subtle text-muted" : "bg-amber-soft text-amber-ink"}`}>{TICKET_STATUSES[ticket.status]}</span>
                      <span className="rounded-md bg-subtle px-2 py-1 text-muted">{ticket.isCollected ? "受取済み" : "未受取"}</span>
                      <button type="button" aria-expanded={editing === ticket.id} aria-label={`${ticket.reading}のチケットを編集`} className="button-secondary size-11 px-0" disabled={ticketPending} onClick={() => setEditing(editing === ticket.id ? null : ticket.id)}><Pencil size={16} aria-hidden="true" /></button>
                      <button type="button" aria-label={`${ticket.reading}の予約を削除`} aria-haspopup="dialog" className="button-secondary size-11 px-0 text-danger" disabled={quickDisabled} onClick={() => setDeleting(ticket)}><Trash2 size={16} aria-hidden="true" /></button>
                    </div>
                  </div>
                  {ticket.status !== "cancelled" && <label className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold"><input type="checkbox" className="size-5 accent-primary" aria-label={`${ticket.reading}のライブ来場済み`} checked={Boolean(ticket.isAttended)} disabled={quickDisabled} onChange={(event) => { const isAttended = event.target.checked; void quickUpdate(() => writeTicket({ isAttended }, ticket.id)); }} />ライブ来場済み</label>}
                  {ticket.memo && <p className="mt-2 text-sm wrap-anywhere whitespace-pre-wrap"><span className="mr-2 font-semibold text-muted">予約メモ</span>{ticket.memo}</p>}
                  {settings?.enabled && <AfterPartySummary afterParty={ticket.afterParty} reading={ticket.reading} disabled={quickDisabled || ticket.status === "cancelled"} onPaidChange={(afterPartyPaid) => void quickUpdate(() => writeTicket({ afterPartyPaid }, ticket.id))} />}
                  {editing === ticket.id && <TicketEditor ticket={ticket} members={book.members} feePerPerson={feePerPerson} onSave={save} onCancel={() => setEditing(null)} />}
                </li>
              ))}
            </ul>
          </section>
          <div className="mt-4 grid gap-4">
            <LiveFinance live={book.live} finance={ticketFinance(book.live, book.tickets)} />
            <AfterPartyRoster settings={settings} members={book.members} tickets={book.tickets} editHref={`/lives/${encodeURIComponent(liveId)}/edit#after-party`} onMemberPaidChange={changeMemberPaid} disabled={quickDisabled} />
          </div>
        </>
      )}
      {deleting && <DeleteDialog
        title={`「${deleting.reading}」の予約を削除しますか？`}
        description="予約と、その予約の精算・打ち上げ情報を削除します。この操作は取り消せません。"
        onClose={() => setDeleting(null)}
        onDelete={() => remove(deleting.id)}
      />}
    </>
  );
}

function AfterPartySummary({ afterParty, reading, disabled, onPaidChange }: { afterParty: Ticket["afterParty"]; reading: string; disabled: boolean; onPaidChange: (paid: boolean) => void }) {
  return (
    <div className="mt-2 max-w-md rounded-xl border border-line bg-subtle/70 p-3 text-sm">
      <h3 className="font-semibold text-ink">打ち上げ</h3>
      <dl className="mt-2 divide-y divide-line">
        <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-2 py-1.5"><dt className="text-muted">参加状況</dt><dd className="font-medium">{afterParty ? afterParty.isAttending ? `参加 ${afterParty.count} 名` : "不参加" : "未設定"}</dd></div>
        {afterParty?.isAttending && <>
          <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2 py-1.5"><dt className="text-muted">参加料（合計）</dt><dd className="font-medium wrap-anywhere">{formatYen(afterParty.fee)}</dd></div>
          <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-2"><dt className="text-muted">支払状況</dt><dd>
            <label className={`inline-flex min-h-11 items-center gap-2 font-semibold ${afterParty.isPaid ? "text-green-ink" : "text-amber-ink"}`}><input type="checkbox" className="size-5 accent-primary" aria-label={`${reading}の打ち上げ代支払済み`} checked={afterParty.isPaid} disabled={disabled || afterParty.fee === null} onChange={(event) => onPaidChange(event.target.checked)} />{afterParty.isPaid ? "支払済み" : "未払い"}</label>
          </dd></div>
        </>}
        {afterParty?.memo && <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2 py-1.5"><dt className="text-muted">メモ</dt><dd className="wrap-anywhere whitespace-pre-wrap">{afterParty.memo}</dd></div>}
      </dl>
    </div>
  );
}

function TicketEditor({ ticket, members, feePerPerson, onSave, onCancel }: { ticket?: Ticket; members: MemberReference[]; feePerPerson: number | null; onSave: (ticket: TicketInput, id?: string) => Promise<void>; onCancel: () => void }) {
  const [initialAfterParty] = useState(ticket?.afterParty);
  const [form, setForm] = useState<TicketInput>(ticket ?? { reading: "", quantity: 1, invitedBy: null, status: "reserved", isCollected: false, memo: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const afterParty = form.afterParty;

  function suggestedFee(count: number) {
    if (feePerPerson === null || count < 1) return null;
    const fee = feePerPerson * count;
    return Number.isSafeInteger(fee) ? fee : null;
  }

  function changeAttendance(value: string) {
    if (value === "yes") {
      const count = Number.isSafeInteger(form.quantity) && form.quantity > 0 ? form.quantity : ticket?.quantity ?? 1;
      setForm({ ...form, afterParty: { isAttending: true, count, fee: suggestedFee(count), isPaid: false, memo: afterParty?.memo } });
    } else {
      setForm({ ...form, afterParty: value === "no" ? { isAttending: false, count: 0, fee: null, isPaid: false, memo: afterParty?.memo } : null });
    }
  }

  function changeAfterParty(values: Partial<AfterParty>) {
    if (afterParty) setForm({ ...form, afterParty: { ...afterParty, ...values } });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { reading, quantity, invitedBy, status, isCollected, memo } = form;
      await onSave({ reading, quantity, invitedBy, status, isCollected, memo, afterParty: form.afterParty === initialAfterParty ? undefined : form.afterParty }, ticket?.id);
    }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : "予約を保存できませんでした。");
      setBusy(false);
    }
  }

  return (
    <form className="mt-3 space-y-3 rounded-xl border border-line p-3 sm:p-4" onSubmit={(event) => void submit(event)}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-semibold">よみかた
          <input className="form-control font-normal" required maxLength={120} value={form.reading} onChange={(event) => setForm({ ...form, reading: event.target.value })} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">ライブのチケット枚数
          <input className="form-control font-normal" type="number" min={1} step={1} required value={Number.isNaN(form.quantity) ? "" : form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.valueAsNumber })} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">紹介メンバー
          <select className="form-control font-normal" value={form.invitedBy ?? ""} onChange={(event) => setForm({ ...form, invitedBy: event.target.value || null })}>
            <option value="">未設定</option>{members.filter((member) => !member.disabled || member.uid === ticket?.invitedBy).map((member) => <option key={member.uid} value={member.uid} disabled={member.disabled && member.uid !== form.invitedBy}>{memberLabel(member)}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">精算状況
          <select className="form-control font-normal" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as Ticket["status"] })}>
            {Object.entries(TICKET_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">予約メモ（メンバー用）
          <textarea className="form-control font-normal" rows={2} maxLength={2000} value={form.memo} onChange={(event) => setForm({ ...form, memo: event.target.value })} />
        </label>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" className="size-5 accent-primary" checked={form.isCollected} onChange={(event) => setForm({ ...form, isCollected: event.target.checked })} />チケット受取済み</label>
      </fieldset>
      {feePerPerson !== null && <fieldset disabled={busy} className="grid gap-3 rounded-xl border border-line px-3 pt-2 pb-3 sm:grid-cols-2 sm:px-4">
        <legend className="px-1 text-sm font-bold">打ち上げ</legend>
        <label className="grid gap-1.5 text-sm font-semibold">参加有無
          <select className="form-control font-normal" value={afterParty ? afterParty.isAttending ? "yes" : "no" : "unset"} onChange={(event) => changeAttendance(event.target.value)}>
            <option value="unset">未設定</option><option value="yes">参加</option><option value="no">不参加</option>
          </select>
        </label>
        {afterParty?.isAttending && (
          <>
            <label className="grid gap-1.5 text-sm font-semibold">打ち上げの参加人数
              <input className="form-control font-normal" type="number" min={1} step={1} required value={Number.isNaN(afterParty.count) ? "" : afterParty.count} onChange={(event) => {
                const count = event.target.valueAsNumber;
                const useSuggested = afterParty.fee === null || afterParty.fee === suggestedFee(afterParty.count);
                changeAfterParty({ count, fee: useSuggested ? suggestedFee(count) : afterParty.fee });
              }} />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">参加料（予約合計・円）
              <input className="form-control font-normal" type="number" min={0} step={1} required value={afterParty.fee ?? ""} onChange={(event) => changeAfterParty({ fee: event.target.value === "" ? null : event.target.valueAsNumber })} />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">打ち上げの支払状況
              <select className="form-control font-normal" value={afterParty.isPaid ? "paid" : "unpaid"} onChange={(event) => changeAfterParty({ isPaid: event.target.value === "paid" })}>
                <option value="unpaid">未払い</option><option value="paid">支払済み</option>
              </select>
            </label>
          </>
        )}
        {afterParty && <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">打ち上げメモ（メンバー用）
          <textarea className="form-control resize-y font-normal" rows={2} maxLength={2000} value={afterParty.memo ?? ""} onChange={(event) => changeAfterParty({ memo: event.target.value })} />
        </label>}
        {initialAfterParty?.isAttending && !afterParty?.isAttending && <p className="text-sm text-muted sm:col-span-2">保存すると、参加人数・参加料・支払状況がクリアされます。</p>}
      </fieldset>}
      {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="button-secondary" onClick={onCancel} disabled={busy}>閉じる</button>
        <button type="submit" className="button-primary" disabled={busy}>{busy ? "保存中…" : ticket ? "保存" : "予約を登録"}</button>
      </div>
    </form>
  );
}
