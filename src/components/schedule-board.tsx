"use client";

import { Plus, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { request } from "@/lib/api";
import { type ScheduleWithLive, type ScheduleInput, type ScheduleResponse } from "@/types/schedule";
import { ScheduleCard } from "./schedule-card";
import { ScheduleEditor } from "./schedule-editor";
import { useMemberDirectory, useMemberId } from "./workspace";

export function ScheduleBoard() {
  const { directory } = useMemberDirectory();
  const members = directory ? [...directory.members, ...directory.formerMembers] : [];
  const memberId = useMemberId();
  const [schedules, setSchedules] = useState<ScheduleWithLive[] | null>(null);
  const [editor, setEditor] = useState<ScheduleWithLive | "new" | null>(null);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const refresh = () => { setError(""); setRevision((value) => value + 1); };
    window.addEventListener("bankatsu-schedule-refresh", refresh);
    return () => window.removeEventListener("bankatsu-schedule-refresh", refresh);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void request("/api/schedules", { cache: "no-store", signal: controller.signal })
      .then((response) => response.json() as Promise<{ schedules: ScheduleWithLive[] }>)
      .then(({ schedules }) => { if (!controller.signal.aborted) setSchedules(schedules); })
      .catch(() => { if (!controller.signal.aborted) setError("日程を読み込めませんでした。"); });
    return () => controller.abort();
  }, [revision]);

  const loaded = schedules !== null;
  useEffect(() => {
    if (loaded && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [loaded]);

  async function write(path: string, method: "POST" | "PUT", body: unknown, message: string) {
    const response = await request(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const { schedule } = (await response.json()) as { schedule: ScheduleWithLive };
    setSchedules((current) => {
      const items = current ?? [];
      return items.some((item) => item.id === schedule.id) ? items.map((item) => item.id === schedule.id ? schedule : item) : [schedule, ...items];
    });
    setNotice(message);
    window.dispatchEvent(new Event("bankatsu-schedule-updated"));
  }

  async function save(input: ScheduleInput) {
    const event = editor && editor !== "new" ? editor : null;
    await write(event ? `/api/schedules/${event.id}` : "/api/schedules", event ? "PUT" : "POST", input, event ? "予定を更新しました。" : "予定を追加しました。");
  }

  function vote(id: string, memberId: string, response: ScheduleResponse) {
    return write(`/api/schedules/${id}/responses`, "PUT", { memberId, ...response }, "回答を保存しました。");
  }

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-[2.5rem] sm:leading-tight">日程調整</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted sm:text-[0.95rem]">候補ごとに ○・△・× で回答します。全員の回答がそろうと通知が届きます。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="button-secondary size-11 px-0" aria-label="日程を再読み込み" onClick={() => { setError(""); setRevision((value) => value + 1); }}><RefreshCw size={17} aria-hidden="true" /></button>
          <button type="button" className="button-primary" disabled={!schedules} onClick={() => setEditor("new")}><Plus size={18} aria-hidden="true" />予定を追加</button>
        </div>
      </div>
      <p role="status" className="sr-only">{notice}</p>
      {error && <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      {!schedules && !error && <p className="rounded-2xl border border-line bg-panel p-6 text-sm text-muted">読み込み中…</p>}
      {schedules?.length === 0 && <p className="rounded-2xl border border-line bg-panel p-6 text-sm text-muted">予定がありません。</p>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {schedules?.map((schedule) => <ScheduleCard key={schedule.id} schedule={schedule} members={members} memberId={memberId} onEdit={() => setEditor(schedule)} onVote={(id, response) => vote(schedule.id, id, response)} />)}
      </div>
      {editor && <ScheduleEditor event={editor === "new" ? undefined : editor} onSave={save} onClose={() => setEditor(null)} />}
    </>
  );
}
