"use client";

import { ArrowUpRight, CalendarDays, MapPin, Plus } from "lucide-react";
import Link from "next/link";
import { SCHEDULE_STATUSES } from "@/types/schedule";
import { JstDate } from "./jst-date";
import { LiveLoadState } from "./live-load-state";
import { useLiveData } from "./use-live-data";

export function LiveListPage() {
  const { data, error, retry } = useLiveData();
  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-[2.5rem] sm:leading-tight">ライブスケジュール</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">会場・開演時刻・セットリストを確認できます。</p>
        </div>
        <Link href="/lives/new" className="button-primary"><Plus size={18} aria-hidden="true" />ライブを追加</Link>
      </div>
      {!data && <LiveLoadState error={error} retry={retry} />}
      {data?.lives.length === 0 && <p className="rounded-2xl border border-line bg-panel p-5 text-sm text-muted">ライブが登録されていません。</p>}
      <ul className="grid gap-4 lg:grid-cols-2">
        {data?.lives.map((live) => (
          <li key={live.id}>
            <Link href={`/lives/${encodeURIComponent(live.id)}`} className="group block h-full rounded-2xl border border-line bg-panel p-5 hover:border-primary sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-muted">
                    <CalendarDays size={16} aria-hidden="true" />
                    {live.displayDate ? <JstDate value={live.displayDate} /> : "開催日未定"}
                    {live.schedule && <span className={`rounded-md px-2 py-1 text-xs font-semibold ${live.schedule.status === "confirmed" ? "bg-green-soft text-green-ink" : "bg-amber-soft text-amber-ink"}`}>{SCHEDULE_STATUSES[live.schedule.status]}</span>}
                  </div>
                  <h2 className="text-lg font-bold wrap-anywhere sm:text-xl">{live.title}</h2>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                    {live.venue && <span className="inline-flex items-center gap-1.5 wrap-anywhere"><MapPin size={15} className="shrink-0" aria-hidden="true" />{live.venue}</span>}
                    {live.startTime && <span>開演 {live.startTime}</span>}
                  </div>
                </div>
                <ArrowUpRight size={20} className="shrink-0 text-muted group-hover:text-green-ink" aria-hidden="true" />
              </div>
              <div className="mt-4 border-t border-line pt-3 text-sm text-muted">セットリスト {live.setlist.length ? `${live.setlist.length} 曲` : "未登録"}</div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
