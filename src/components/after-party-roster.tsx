import { UsersRound } from "lucide-react";
import Link from "next/link";
import { formatYen } from "@/lib/ticket-finance";
import type { LiveAfterParty } from "@/types/live";
import { memberLabel, type MemberReference } from "@/types/task";
import type { Ticket } from "@/types/ticket";

export function AfterPartyRoster({ settings, members, tickets, editHref, onMemberPaidChange, disabled }: { settings?: LiveAfterParty; members: MemberReference[]; tickets?: Ticket[]; editHref: string; onMemberPaidChange?: (id: string, paid: boolean) => void; disabled?: boolean }) {
  const attendees = members.filter(({ uid, disabled }) => !disabled && settings?.members[uid]?.isAttending);
  const guests = tickets?.filter((ticket) => ticket.status !== "cancelled" && ticket.afterParty?.isAttending);
  const guestCount = guests?.reduce((total, ticket) => total + BigInt(ticket.afterParty?.count ?? 0), 0n);

  return (
    <section aria-labelledby="after-party-roster-title" className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="after-party-roster-title" className="inline-flex items-center gap-2 text-lg font-bold"><UsersRound size={18} aria-hidden="true" className="text-green-ink" />打ち上げ</h2>
        <Link href={editHref} className="button-secondary">打ち上げ設定を編集</Link>
      </div>
      {settings?.enabled ? (
        <>
          <dl className="mt-2 space-y-1 text-sm">
            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2"><dt className="text-muted">メンバー料金</dt><dd>{formatYen(settings.feePerPerson)} / 人</dd></div>
            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2"><dt className="text-muted">来場者料金</dt><dd>{formatYen(settings.guestFeePerPerson ?? settings.feePerPerson)} / 人</dd></div>
            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2"><dt className="text-muted">参加人数</dt><dd>メンバー {attendees.length} 名{guestCount !== undefined && ` ／ 来場者 ${guestCount} 名`}</dd></div>
          </dl>
          {settings.memo && <p className="mt-2 text-sm wrap-anywhere whitespace-pre-wrap">{settings.memo}</p>}
          <div className={`mt-4 grid gap-4 ${guests ? "md:grid-cols-2" : ""}`}>
            <div>
              <h3 className="mb-2 text-sm font-bold">メンバー出欠</h3>
              <ul className="divide-y divide-line rounded-lg border border-line">
                {members.filter((member) => !member.disabled || settings.members[member.uid]).map((member) => {
                  const answer = settings.members[member.uid];
                  return <li key={member.uid} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="font-medium">{memberLabel(member)}</span>
                    {answer?.isAttending && onMemberPaidChange && !member.disabled ? (
                      <label className="inline-flex min-h-11 items-center gap-2 font-semibold text-green-ink"><input type="checkbox" className="size-5 accent-primary" aria-label={`${member.displayName}の打ち上げ代支払済み`} checked={answer.isPaid} disabled={disabled} onChange={(event) => onMemberPaidChange(member.uid, event.target.checked)} />{answer.isPaid ? "支払済み" : "未払い"}</label>
                    ) : <span className={answer?.isAttending ? "text-green-ink" : "text-muted"}>{answer ? answer.isAttending ? `参加・${answer.isPaid ? "支払済み" : "未払い"}` : "不参加" : "未回答"}</span>}
                  </li>;
                })}
              </ul>
            </div>
            {guests && (
              <div>
                <h3 className="mb-2 text-sm font-bold">来場者の参加予約</h3>
                {guests.length > 0 ? (
                  <ul className="divide-y divide-line rounded-lg border border-line">
                    {guests.map((ticket) => <li key={ticket.id} className="space-y-1 px-3 py-2 text-sm wrap-anywhere">
                      <p className="font-semibold">{ticket.reading}</p>
                      <dl className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-muted">
                        <dt>参加人数</dt><dd>{ticket.afterParty?.count} 名</dd>
                        <dt>参加料</dt><dd>{formatYen(ticket.afterParty?.fee)}</dd>
                        <dt>支払状況</dt><dd>{ticket.afterParty?.isPaid ? "支払済み" : "未払い"}</dd>
                      </dl>
                    </li>)}
                  </ul>
                ) : <p className="text-sm text-muted">来場者の参加予約はありません。</p>}
              </div>
            )}
          </div>
        </>
      ) : <p className="mt-2 text-sm text-muted">打ち上げなし</p>}
    </section>
  );
}
