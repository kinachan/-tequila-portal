"use client";

import { ArrowLeft, CalendarDays, ListMusic, Pencil, Ticket, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { request } from "@/lib/api";
import { SCHEDULE_STATUSES } from "@/types/schedule";
import { DeleteDialog } from "./delete-dialog";
import { AfterPartyRoster } from "./after-party-roster";
import { LiveFinance } from "./live-finance";
import { JstDate } from "./jst-date";
import { LiveLoadState } from "./live-load-state";
import { useLiveData } from "./use-live-data";

export function LiveDetails({ id }: { id: string }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const { data, error, retry, finance } = useLiveData(id);
  const live = data?.lives[0];
  const scheduleHref = live?.schedule ? `/schedules#${encodeURIComponent(live.schedule.id)}` : null;

  return (
    <>
      <nav aria-label="ライブの移動" className="mb-3 flex flex-wrap items-center gap-x-4">
        <Link href="/lives" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-green-ink hover:underline"><ArrowLeft size={16} aria-hidden="true" />ライブ一覧</Link>
        {scheduleHref && <Link href={scheduleHref} className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-green-ink hover:underline"><CalendarDays size={16} aria-hidden="true" />日程調整の予定を開く</Link>}
      </nav>
      {!live ? <LiveLoadState error={error} retry={retry} /> : (
        <>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-sm font-medium text-muted">
                <CalendarDays size={16} aria-hidden="true" />{live.displayDate ? <JstDate value={live.displayDate} /> : "開催日未定"}
                {live.schedule && <span className={`rounded-md px-2 py-1 text-xs font-semibold ${live.schedule.status === "confirmed" ? "bg-green-soft text-green-ink" : "bg-amber-soft text-amber-ink"}`}>{SCHEDULE_STATUSES[live.schedule.status]}</span>}
              </div>
              <h1 className="text-3xl font-bold tracking-tight wrap-anywhere sm:text-[2.5rem] sm:leading-tight">{live.title}</h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/lives/${encodeURIComponent(id)}/tickets`} className="button-primary"><Ticket size={16} aria-hidden="true" />チケット管理</Link>
              <Link href={`/lives/${encodeURIComponent(id)}/edit`} className="button-secondary"><Pencil size={16} aria-hidden="true" />ライブを編集</Link>
              <button type="button" className="button-secondary text-danger" aria-haspopup="dialog" onClick={() => setDeleting(true)}><Trash2 size={16} aria-hidden="true" />ライブを削除</button>
            </div>
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <section aria-labelledby="setlist-heading" className="overflow-hidden rounded-2xl border border-line bg-panel">
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-4 sm:px-6"><ListMusic size={19} aria-hidden="true" className="text-green-ink" /><h2 id="setlist-heading" className="text-lg font-bold">セットリスト</h2>{live.setlist.length > 0 && <span className="ml-auto text-sm text-muted">{live.setlist.length} 曲</span>}</div>
              {live.setlist.length === 0 && <p className="p-5 text-sm text-muted">セットリストは未登録です。</p>}
              <ol className="list-decimal divide-y divide-line pl-12 marker:font-semibold marker:text-green-ink sm:pl-14">
                {live.setlist.map((song, index) => <li key={index} className="px-2 py-3.5 pr-5 font-semibold wrap-anywhere">{song}</li>)}
              </ol>
            </section>
            <section aria-labelledby="live-info" className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
              <h2 id="live-info" className="mb-4 text-lg font-bold">開催情報</h2>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
                <dt className="text-muted">会場</dt><dd className="wrap-anywhere">{live.venue || "未定"}</dd>
                <dt className="text-muted">開場</dt><dd>{live.openTime || "未定"}</dd>
                <dt className="text-muted">開演</dt><dd>{live.startTime || "未定"}</dd>
                <dt className="text-muted">持ち時間</dt><dd>{live.slotMinutes ? `${live.slotMinutes} 分` : "未定"}</dd>
                <dt className="text-muted">対バン</dt><dd className="wrap-anywhere">{live.coPerformers.length ? <ul>{live.coPerformers.map((name, index) => <li key={index}>{name}</li>)}</ul> : "未登録"}</dd>
              </dl>
              {live.memo && <div className="mt-4 border-t border-line pt-4"><h3 className="mb-2 text-sm font-semibold">メモ</h3><p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-muted">{live.memo}</p></div>}
            </section>
          </div>
          {finance && <div className="mt-4"><LiveFinance live={live} finance={finance} /></div>}
          <div className="mt-4">
            <AfterPartyRoster settings={live.afterParty} members={data.members} editHref={`/lives/${encodeURIComponent(id)}/edit#after-party`} />
          </div>
          {deleting && <DeleteDialog
            title={`ライブ「${live.title}」を削除しますか？`}
            description="チケット予約・打ち上げ情報・受付リンクも削除します。紐づいた日程調整の予定は残ります。"
            onClose={() => setDeleting(false)}
            onDelete={async () => {
              await request(`/api/lives/${encodeURIComponent(id)}`, { method: "DELETE" });
              router.replace("/lives");
            }}
          />}
        </>
      )}
    </>
  );
}
