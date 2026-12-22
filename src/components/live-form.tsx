"use client";

import { ArrowLeft, CalendarDays } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { request } from "@/lib/api";
import { isCalendarDate } from "@/lib/task-dates";
import type { Live, LiveAfterParty, LiveInput, LiveSchedule, MemberAttendance } from "@/types/live";
import { SCHEDULE_STATUSES } from "@/types/schedule";
import { memberLabel, type MemberReference } from "@/types/task";
import { JstDate } from "./jst-date";
import { LiveLoadState } from "./live-load-state";
import { useLiveData } from "./use-live-data";

function lines(value: string) {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export function LiveFormPage({ id, scheduleId }: { id?: string; scheduleId?: string }) {
  const { data, error, retry } = useLiveData(id);
  const live = id ? data?.lives[0] : undefined;
  const backHref = id ? `/lives/${encodeURIComponent(id)}` : scheduleId ? `/schedules#${encodeURIComponent(scheduleId)}` : "/lives";

  return (
    <>
      <Link href={backHref} className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-green-ink hover:underline"><ArrowLeft size={16} aria-hidden="true" />戻る</Link>
      <h1 className="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">{id ? "ライブを編集" : "ライブを追加"}</h1>
      {data ? <LiveForm live={live} members={data.members} schedules={data.schedules} scheduleId={scheduleId} backHref={backHref} /> : <LiveLoadState error={error} retry={retry} />}
    </>
  );
}

function LiveForm({ live, members, schedules, scheduleId, backHref }: { live?: Live; members: MemberReference[]; schedules: LiveSchedule[]; scheduleId?: string; backHref: string }) {
  const router = useRouter();
  const options = schedules.filter((schedule) => !schedule.liveId || schedule.liveId === live?.id);
  const preset = options.find((schedule) => schedule.id === scheduleId);
  const existingLink = schedules.find((schedule) => schedule.id === scheduleId)?.liveId;
  const [input, setInput] = useState<LiveInput>(live ?? {
    title: preset?.title ?? "", date: null, venue: "", openTime: null, startTime: null, coPerformers: [],
    slotMinutes: null, setlist: [], memo: "", scheduleId: preset?.id ?? null,
  });
  const [performers, setPerformers] = useState(live?.coPerformers.join("\n") ?? "");
  const [setlist, setSetlist] = useState(live?.setlist.join("\n") ?? "");
  const [afterParty, setAfterParty] = useState<LiveAfterParty>(() => live?.afterParty ? {
    ...live.afterParty, guestFeePerPerson: live.afterParty.guestFeePerPerson ?? live.afterParty.feePerPerson,
  } : { enabled: false, feePerPerson: null, guestFeePerPerson: null, members: {}, memo: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = options.find((schedule) => schedule.id === input.scheduleId);

  useEffect(() => {
    if (window.location.hash === "#after-party") document.getElementById("after-party")?.scrollIntoView();
  }, []);

  function change<K extends keyof LiveInput>(field: K, value: LiveInput[K]) {
    setInput((current) => ({ ...current, [field]: value }));
  }

  function changeMember(id: string, response?: MemberAttendance) {
    setAfterParty((current) => {
      const responses = { ...current.members };
      if (response) responses[id] = response;
      else delete responses[id];
      return { ...current, members: responses };
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const { title, date, venue, openTime, startTime, slotMinutes, memo, scheduleId, ticketPrice, quotaAmount } = input;
      const response = await request(live ? `/api/lives/${encodeURIComponent(live.id)}` : "/api/lives", {
        method: live ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, date, venue, openTime, startTime, slotMinutes, memo, scheduleId, ticketPrice, quotaAmount, afterParty, coPerformers: lines(performers), setlist: lines(setlist) }),
      });
      const result = (await response.json()) as { live: Live };
      router.push(`/lives/${encodeURIComponent(result.live.id)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ライブを保存できませんでした。");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} className="max-w-3xl space-y-4">
      <fieldset disabled={busy} className="grid gap-4 rounded-2xl border border-line bg-panel p-5 sm:grid-cols-2 sm:p-6">
        <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">ライブ名
          <input type="text" required maxLength={120} value={input.title} onChange={(event) => change("title", event.target.value)} className="form-control font-normal" />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">日程調整との紐づけ
          <select className="form-control font-normal" value={input.scheduleId ?? ""} onChange={(event) => change("scheduleId", event.target.value || null)}>
            <option value="">紐づけなし</option>
            {options.map((schedule) => <option key={schedule.id} value={schedule.id}>{schedule.title}（{SCHEDULE_STATUSES[schedule.status]}）</option>)}
          </select>
        </label>
        {scheduleId && !preset && <p className="text-sm text-muted sm:col-span-2">{existingLink ? <Link href={`/lives/${encodeURIComponent(existingLink)}`} className="font-semibold text-green-ink underline">この予定に紐づくライブ詳細を開く</Link> : "指定されたライブ予定が見つかりません。"}</p>}
        {selected ? (
          <p className="flex flex-wrap items-center gap-2 rounded-xl bg-subtle px-3 py-2.5 text-sm text-muted sm:col-span-2">
            <CalendarDays size={17} aria-hidden="true" />開催日
            {selected.decidedDate ? <JstDate value={selected.decidedDate.slice(0, 10)} /> : "日程調整で日時が確定すると反映されます。"}
          </p>
        ) : <label className="grid gap-1.5 text-sm font-semibold">開催日（日本時間）
          <input type="date" min="1000-01-01" max="9999-12-31" className="form-control min-w-0 font-normal" value={input.date ?? ""} onChange={(event) => change("date", event.target.value || null)} />
          {isCalendarDate(input.date) && <JstDate value={input.date} className="text-xs font-normal text-muted" />}
        </label>}
        <label className="grid gap-1.5 text-sm font-semibold">会場
          <input type="text" maxLength={120} className="form-control font-normal" value={input.venue} onChange={(event) => change("venue", event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">持ち時間（分）
          <input type="number" min={1} max={1440} step={1} className="form-control font-normal" value={input.slotMinutes ?? ""} onChange={(event) => change("slotMinutes", event.target.value ? event.target.valueAsNumber : null)} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">開場時刻
          <input type="time" className="form-control min-w-0 font-normal" value={input.openTime ?? ""} onChange={(event) => change("openTime", event.target.value || null)} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">開演時刻
          <input type="time" className="form-control min-w-0 font-normal" value={input.startTime ?? ""} onChange={(event) => change("startTime", event.target.value || null)} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">セットリスト
          <span className="text-xs font-normal text-muted">演奏順に1行ずつ入力してください。</span>
          <textarea rows={5} className="form-control resize-y font-normal" value={setlist} onChange={(event) => setSetlist(event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">対バン（1行に1組）
          <textarea rows={2} className="form-control resize-y font-normal" value={performers} onChange={(event) => setPerformers(event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">メモ
          <textarea rows={3} maxLength={2000} className="form-control resize-y font-normal" value={input.memo} onChange={(event) => change("memo", event.target.value)} />
        </label>
      </fieldset>
      <fieldset disabled={busy} className="grid gap-4 rounded-2xl border border-line bg-panel p-5 sm:grid-cols-2 sm:p-6">
        <legend className="px-2 font-bold">チケット・ノルマ</legend>
        <label className="grid gap-1.5 text-sm font-semibold">チケット単価（円）
          <input className="form-control font-normal" type="number" min={0} step={1} value={input.ticketPrice ?? ""} onChange={(event) => change("ticketPrice", event.target.value === "" ? null : event.target.valueAsNumber)} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">ノルマ金額（円）
          <input className="form-control font-normal" type="number" min={0} step={1} value={input.quotaAmount ?? ""} onChange={(event) => change("quotaAmount", event.target.value === "" ? null : event.target.valueAsNumber)} />
        </label>
        <p className="text-sm text-muted sm:col-span-2">無料またはノルマなしの場合は 0 円を入力できます。</p>
      </fieldset>
      <fieldset id="after-party" disabled={busy} className="grid scroll-mt-4 gap-4 rounded-2xl border border-line bg-panel p-5 sm:grid-cols-2 sm:p-6">
        <legend className="px-2 font-bold">打ち上げ</legend>
        <label className="grid gap-1.5 text-sm font-semibold">打ち上げの有無
          <select className="form-control font-normal" value={afterParty.enabled ? "yes" : "no"} onChange={(event) => setAfterParty({ ...afterParty, enabled: event.target.value === "yes" })}>
            <option value="no">なし</option><option value="yes">あり</option>
          </select>
        </label>
        {afterParty.enabled && (
          <>
            <label className="grid gap-1.5 text-sm font-semibold">メンバー料金（1人あたり・円）
              <input className="form-control font-normal" type="number" min={0} step={1} required value={afterParty.feePerPerson ?? ""} onChange={(event) => setAfterParty({ ...afterParty, feePerPerson: event.target.value ? event.target.valueAsNumber : null })} />
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">来場者料金（1人あたり・円）
              <input className="form-control font-normal" type="number" min={0} step={1} required value={afterParty.guestFeePerPerson ?? ""} onChange={(event) => setAfterParty({ ...afterParty, guestFeePerPerson: event.target.value ? event.target.valueAsNumber : null })} />
            </label>
            <fieldset className="grid gap-2 rounded-xl border border-line p-3 sm:col-span-2">
              <legend className="px-1 text-sm font-semibold">メンバーの参加</legend>
              {members.filter((member) => !member.disabled || afterParty.members[member.uid]).map((member) => {
                const answer = afterParty.members[member.uid];
                return (
                  <div key={member.uid} className="grid min-w-0 grid-cols-[minmax(0,1fr)_7rem] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1fr)_8rem_8rem]">
                    <label htmlFor={`after-party-${member.uid}`} className="text-sm font-semibold wrap-anywhere">{memberLabel(member)}</label>
                    <select id={`after-party-${member.uid}`} disabled={member.disabled} className="form-control font-normal" value={answer ? answer.isAttending ? "yes" : "no" : "unset"} onChange={(event) => {
                      const value = event.target.value;
                      changeMember(member.uid, value === "unset" ? undefined : { isAttending: value === "yes", isPaid: value === "yes" && Boolean(answer?.isPaid) });
                    }}>
                      <option value="unset">未回答</option><option value="yes">参加</option><option value="no">不参加</option>
                    </select>
                    {answer?.isAttending && <label className="col-start-2 inline-flex min-h-11 items-center gap-2 text-sm sm:col-start-3"><input type="checkbox" className="size-5 accent-primary" aria-label={`${member.displayName}の打ち上げ代支払済み`} checked={answer.isPaid} disabled={member.disabled} onChange={(event) => changeMember(member.uid, { ...answer, isPaid: event.target.checked })} />支払済み</label>}
                  </div>
                );
              })}
            </fieldset>
            <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">打ち上げメモ（メンバー用）
              <textarea className="form-control resize-y font-normal" rows={2} maxLength={2000} value={afterParty.memo} onChange={(event) => setAfterParty({ ...afterParty, memo: event.target.value })} />
            </label>
          </>
        )}
      </fieldset>
      {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Link href={backHref} className="button-secondary">キャンセル</Link>
        <button type="submit" className="button-primary" disabled={busy}>{busy ? "保存中…" : "保存"}</button>
      </div>
    </form>
  );
}
