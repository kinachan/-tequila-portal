"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/api";
import type { ScheduleNotification } from "@/types/schedule";

const dates = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tokyo" });

export function NotificationInbox({ memberId }: { memberId: string }) {
  const [items, setItems] = useState<ScheduleNotification[]>([]);
  const [error, setError] = useState("");
  const menu = useRef<HTMLDetailsElement>(null);
  const unread = items.filter((item) => !item.read);

  useEffect(() => {
    let controller: AbortController | undefined;
    const refresh = () => {
      controller?.abort();
      const next = new AbortController();
      controller = next;
      void request(`/api/schedule-notifications?memberId=${encodeURIComponent(memberId)}`, { signal: next.signal, cache: "no-store" })
        .then((response) => response.json() as Promise<{ notifications: ScheduleNotification[] }>)
        .then(({ notifications }) => { if (!next.signal.aborted) { setItems(notifications); setError(""); } })
        .catch(() => { if (!next.signal.aborted) setError("通知を取得できませんでした。"); });
    };
    refresh();
    const timer = window.setInterval(refresh, 10_000);
    window.addEventListener("bankatsu-schedule-updated", refresh);
    return () => {
      controller?.abort();
      clearInterval(timer);
      window.removeEventListener("bankatsu-schedule-updated", refresh);
    };
  }, [memberId]);

  async function markRead() {
    try {
      const response = await request("/api/schedule-notifications", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, ids: unread.map((item) => item.id) }),
      });
      const { notifications } = (await response.json()) as { notifications: ScheduleNotification[] };
      setItems(notifications);
      setError("");
    } catch { setError("通知を既読にできませんでした。"); }
  }

  return (
    <details ref={menu} className="relative">
      <summary className="button-secondary relative size-11 cursor-pointer list-none px-0 [&::-webkit-details-marker]:hidden">
        <Bell size={18} aria-hidden="true" />
        <span className="sr-only">通知{unread.length > 0 ? `、未読${unread.length}件` : ""}</span>
        {unread.length > 0 && <span aria-hidden="true" className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" />}
      </summary>
      <div className="absolute top-full -right-12 z-20 mt-2 max-h-[70vh] w-[min(19rem,calc(100vw-2rem))] overflow-auto rounded-2xl border border-line bg-panel p-3 shadow-lg sm:right-0">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="font-bold">通知</h2>
          {unread.length > 0 && <button type="button" onClick={() => void markRead()} className="min-h-11 rounded-lg px-2 text-xs font-semibold text-green-ink hover:bg-subtle">すべて既読にする</button>}
        </div>
        {error && <p role="alert" className="p-2 text-sm text-danger">{error}</p>}
        {items.length === 0 && !error && <p className="p-2 text-sm text-muted">通知はありません。</p>}
        <ul className="mt-1 space-y-1">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/schedules#${item.scheduleId}`} onClick={() => {
                if (menu.current) menu.current.open = false;
                window.dispatchEvent(new Event("bankatsu-schedule-refresh"));
              }} className={`block rounded-lg p-2.5 text-sm wrap-anywhere hover:bg-subtle ${item.read ? "" : "bg-green-soft"}`}>
                <span className="block font-semibold">{item.title}</span>
                全員の回答がそろいました。
                <time dateTime={item.createdAt} className="mt-1 block text-xs text-muted">{dates.format(new Date(item.createdAt))}</time>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
