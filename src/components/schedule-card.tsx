"use client";

import { ArrowUpRight, CalendarDays, ChevronDown, CircleCheck, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { hasAnswered, SCHEDULE_STATUSES, SCHEDULE_TYPES, SCHEDULE_VOTES, type Schedule, type ScheduleWithLive, type ScheduleResponse, type ScheduleVote } from "@/types/schedule";
import { memberLabel, type MemberReference } from "@/types/task";
import { JstDate } from "./jst-date";

type Props = {
  schedule: ScheduleWithLive;
  members: MemberReference[];
  memberId: string;
  onEdit: () => void;
  onDelete: () => void;
  onVote: (memberId: string, response: ScheduleResponse) => Promise<void>;
};

export function ScheduleCard({ schedule, members, memberId, onEdit, onDelete, onVote }: Props) {
  const [answering, setAnswering] = useState(false);
  const active = members.filter((member) => !member.disabled);
  const answered = active.filter((member) => hasAnswered(schedule.candidates, schedule.responses[member.uid]));
  const allAnswered = active.length > 0 && answered.length === active.length;
  const commentList = members.filter((member) => schedule.responses[member.uid]?.comment);
  const myResponse = schedule.responses[memberId];
  const hasMyResponse = hasAnswered(schedule.candidates, myResponse);

  return (
    <article id={schedule.id} aria-labelledby={`${schedule.id}-title`} className="scroll-mt-4 overflow-hidden rounded-2xl border border-line bg-panel target:border-primary">
      <div className="space-y-4 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="rounded-md bg-subtle px-2 py-1 text-muted">{SCHEDULE_TYPES[schedule.type]}</span>
              <span className={`rounded-md px-2 py-1 ${schedule.status === "confirmed" ? "bg-green-soft text-green-ink" : "bg-amber-soft text-amber-ink"}`}>{SCHEDULE_STATUSES[schedule.status]}</span>
            </div>
            <h2 id={`${schedule.id}-title`} className="text-lg font-bold wrap-anywhere sm:text-xl">{schedule.title}</h2>
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" aria-label={`${schedule.title}を編集`} onClick={onEdit} className="button-secondary size-11 px-0"><Pencil size={16} aria-hidden="true" /></button>
            <button type="button" aria-label={`${schedule.title}を削除`} aria-haspopup="dialog" onClick={onDelete} className="button-secondary size-11 px-0 text-danger"><Trash2 size={16} aria-hidden="true" /></button>
          </div>
        </div>
        {schedule.decidedDate && <div className="flex flex-wrap items-center gap-2 rounded-xl bg-green-soft px-3 py-2.5 text-sm font-semibold text-green-ink"><CalendarDays size={17} aria-hidden="true" />確定日時 <JstDate value={schedule.decidedDate} /></div>}
        {schedule.fields.length > 0 && (
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {schedule.fields.map(({ label, value }, index) => <div key={index} className="flex flex-wrap items-baseline gap-x-2 text-sm wrap-anywhere"><dt className="font-semibold text-muted">{label}</dt><dd>{value || "—"}</dd></div>)}
          </dl>
        )}
        <ul aria-label="候補日時と回答数" className="divide-y divide-line rounded-xl border border-line">
          {schedule.candidates.map((candidate) => (
            <li key={candidate} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5 text-sm">
              <JstDate className="font-semibold" value={candidate} />
              <div className="flex gap-2 text-xs font-semibold tabular-nums" aria-label="候補への回答数">
                {SCHEDULE_VOTES.map((vote) => <span key={vote} className={`min-w-10 rounded-md px-2 py-1 text-center ${vote === "○" ? "bg-green-soft text-green-ink" : vote === "△" ? "bg-amber-soft text-amber-ink" : "bg-subtle text-muted"}`}>{vote} {active.filter((member) => schedule.responses[member.uid]?.votes[candidate] === vote).length}</span>)}
              </div>
            </li>
          ))}
        </ul>
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-2 rounded-lg text-sm font-semibold [&::-webkit-details-marker]:hidden">
            {allAnswered && <CircleCheck size={16} aria-hidden="true" className="text-green-ink" />}
            {allAnswered ? "全員回答済み" : `回答済み ${answered.length}/${active.length} 人`}
            <ChevronDown size={16} aria-hidden="true" className="text-muted group-open:rotate-180" />
          </summary>
          <ul aria-label="メンバー別の回答" className="grid gap-2 pb-2 sm:grid-cols-2">
            {members.filter((member) => !member.disabled || schedule.responses[member.uid]).map((member) => (
              <li key={member.uid} className="rounded-lg bg-subtle px-2.5 py-2 text-xs">
                <span className="font-semibold">{memberLabel(member)}</span>
                {schedule.responses[member.uid] ? (
                  <ul className="mt-1 space-y-1 text-muted">
                    {schedule.candidates.map((candidate) => <li key={candidate}><JstDate value={candidate} /> {schedule.responses[member.uid].votes[candidate] ?? "未回答"}</li>)}
                  </ul>
                ) : <span className="ml-2 text-muted">未回答</span>}
              </li>
            ))}
          </ul>
          {commentList.length > 0 && <dl className="space-y-2 text-sm">{commentList.map((member) => <div key={member.uid} className="flex flex-wrap gap-x-2 wrap-anywhere"><dt className="font-semibold">{member.displayName}</dt><dd>{schedule.responses[member.uid].comment}</dd></div>)}</dl>}
        </details>
      </div>
      <div className="border-t border-line bg-subtle/45 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="button-secondary" disabled={!memberId} aria-expanded={answering} onClick={() => setAnswering(!answering)}>
            {answering ? "回答フォームを閉じる" : hasMyResponse ? "回答を編集" : "回答する"}
          </button>
          {schedule.type === "live" && (schedule.liveId ? (
            <Link href={`/lives/${encodeURIComponent(schedule.liveId)}`} className="button-primary gap-1.5"><ArrowUpRight size={16} aria-hidden="true" />ライブ詳細・セットリスト</Link>
          ) : (
            <Link href={`/lives/new?schedule=${encodeURIComponent(schedule.id)}`} className="button-secondary"><Plus size={16} aria-hidden="true" />ライブ情報を追加</Link>
          ))}
        </div>
        {answering && memberId && <VoteForm key={`${memberId}:${schedule.candidates.join(",")}`} schedule={schedule} response={myResponse} memberName={members.find((member) => member.uid === memberId)?.displayName ?? ""} onSave={async (response) => { await onVote(memberId, response); setAnswering(false); }} />}
      </div>
    </article>
  );
}

function VoteForm({ schedule, response, memberName, onSave }: { schedule: Schedule; response?: ScheduleResponse; memberName: string; onSave: (response: ScheduleResponse) => Promise<void> }) {
  const [votes, setVotes] = useState<Record<string, ScheduleVote>>(response?.votes ?? {});
  const [comment, setComment] = useState(response?.comment ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onSave({ votes, comment });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "回答を保存できませんでした。");
      setBusy(false);
    }
  }

  return (
    <form className="mt-3 space-y-3" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <fieldset disabled={busy} className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">{memberName}の回答</legend>
        {schedule.candidates.map((candidate) => (
          <fieldset key={candidate} className="rounded-xl border border-line bg-panel px-3 pb-2">
            <legend className="px-1 text-sm font-medium"><JstDate value={candidate} /></legend>
            <div className="flex flex-wrap gap-1.5">
              {SCHEDULE_VOTES.map((vote) => (
                <label key={vote} className="relative inline-flex min-h-11 min-w-12 cursor-pointer items-center justify-center rounded-lg border border-line px-2 text-sm font-semibold has-checked:border-primary has-checked:bg-green-soft has-checked:text-green-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary">
                  <input className="sr-only" required name={candidate} type="radio" value={vote} checked={votes[candidate] === vote} onChange={() => setVotes({ ...votes, [candidate]: vote })} />{vote}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <label className="grid gap-1.5 text-sm font-semibold">コメント（任意）
          <textarea className="form-control font-normal" rows={2} maxLength={500} value={comment} onChange={(event) => setComment(event.target.value)} />
        </label>
      </fieldset>
      {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <button type="submit" className="button-primary" disabled={busy}>{busy ? "送信中…" : "回答を保存"}</button>
    </form>
  );
}
