"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatScheduleDateTime, isJstDateTime } from "@/lib/task-dates";
import { JstDate } from "./jst-date";
import {
  MAX_CANDIDATES, MAX_SCHEDULE_FIELDS, SCHEDULE_STATUSES, SCHEDULE_TYPES,
  type Schedule, type ScheduleInput,
} from "@/types/schedule";

type Props = { event?: Schedule; onClose: () => void; onSave: (input: ScheduleInput) => Promise<void> };

export function ScheduleEditor({ event, onClose, onSave }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const counter = useRef(0);
  const [input, setInput] = useState<ScheduleInput>(event ?? { title: "", type: "studio", status: "tentative", candidates: [], decidedDate: null, fields: [] });
  const [dates, setDates] = useState(() => (event?.candidates ?? [""]).map((value, id) => ({ id, value })));
  const [fields, setFields] = useState(() => (event?.fields ?? []).map((field, id) => ({ ...field, id })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    title.current?.focus();
    return () => dialog?.close();
  }, []);

  function change<K extends keyof ScheduleInput>(key: K, value: ScheduleInput[K]) {
    setInput((previous) => ({ ...previous, [key]: value }));
  }

  async function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const { title, type, status, decidedDate } = input;
      await onSave({ title, type, status, decidedDate, candidates: dates.map(({ value }) => value), fields: fields.map(({ label, value }) => ({ label, value })) });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "予定を保存できませんでした。");
      setBusy(false);
    }
  }

  const options = [...new Set(dates.map(({ value }) => value).filter(isJstDateTime))];

  return (
    <dialog ref={ref} aria-labelledby="schedule-editor-heading" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }} className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl overflow-auto rounded-2xl border border-line bg-panel text-ink shadow-xl backdrop:bg-black/55">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 sm:px-6">
        <h2 id="schedule-editor-heading" className="text-lg font-bold">{event ? "予定を編集" : "予定を追加"}</h2>
        <button type="button" className="button-secondary size-11 px-0" aria-label="閉じる" onClick={onClose} disabled={busy}><X size={18} aria-hidden="true" /></button>
      </div>
      <form onSubmit={(event) => void submit(event)} className="space-y-4 p-5 sm:p-6">
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">予定名
            <input ref={title} className="form-control font-normal" required maxLength={120} value={input.title} onChange={(event) => change("title", event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">種類
            <select className="form-control font-normal" value={input.type} onChange={(event) => change("type", event.target.value as ScheduleInput["type"])}>
              {Object.entries(SCHEDULE_TYPES).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">予約状況
            <select className="form-control font-normal" value={input.status} onChange={(event) => change("status", event.target.value as ScheduleInput["status"])}>
              {Object.entries(SCHEDULE_STATUSES).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
            </select>
          </label>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="mb-2 text-sm font-semibold">候補日時（日本時間）</legend>
            {dates.map(({ id, value }, index) => (
              <div key={id}>
                <div className="flex gap-2">
                  <input type="datetime-local" aria-label={`候補日時 ${index + 1}`} className="form-control min-w-0" min="1000-01-01T00:00" max="9999-12-31T23:59" required value={value} onChange={(event) => setDates(dates.map((item) => item.id === id ? { id, value: event.target.value } : item))} />
                  <button type="button" className="button-secondary size-11 shrink-0 px-0" aria-label={`候補日時 ${index + 1} を外す`} disabled={dates.length === 1} onClick={() => setDates(dates.filter((item) => item.id !== id))}><X size={16} aria-hidden="true" /></button>
                </div>
                {isJstDateTime(value) && <JstDate value={value} className="mt-1 block text-xs text-muted" />}
              </div>
            ))}
            <button type="button" className="button-secondary" disabled={dates.length >= MAX_CANDIDATES} onClick={() => { const id = --counter.current; setDates([...dates, { id, value: "" }]); }}><Plus size={16} aria-hidden="true" />候補を追加</button>
          </fieldset>
          {input.status === "confirmed" && <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">確定日時
            <select className="form-control font-normal" required value={options.includes(input.decidedDate ?? "") ? input.decidedDate ?? "" : ""} onChange={(event) => change("decidedDate", event.target.value || null)}>
              <option value="">候補から選択</option>
              {options.map((date) => <option key={date} value={date}>{formatScheduleDateTime(date)}</option>)}
            </select>
          </label>}
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="mb-2 text-sm font-semibold">任意項目</legend>
            {fields.map(({ id, label, value }, index) => (
              <div key={id} className="grid grid-cols-[minmax(0,1fr)_2.75rem] gap-2 rounded-xl border border-line p-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_2.75rem] sm:border-0 sm:p-0">
                <input type="text" required maxLength={40} aria-label={`項目名 ${index + 1}`} placeholder="場所・集合時間など" className="form-control min-w-0" value={label} onChange={(event) => setFields(fields.map((field) => field.id === id ? { ...field, label: event.target.value } : field))} />
                <input type="text" maxLength={500} aria-label={`内容 ${index + 1}`} placeholder="内容" className="form-control col-start-1 row-start-2 min-w-0 sm:col-start-2 sm:row-start-1" value={value} onChange={(event) => setFields(fields.map((field) => field.id === id ? { ...field, value: event.target.value } : field))} />
                <button type="button" className="button-secondary col-start-2 row-start-1 size-11 px-0 sm:col-start-3" aria-label={`任意項目 ${index + 1} を外す`} onClick={() => setFields(fields.filter((item) => item.id !== id))}><X size={16} aria-hidden="true" /></button>
              </div>
            ))}
            <button type="button" className="button-secondary" disabled={fields.length >= MAX_SCHEDULE_FIELDS} onClick={() => { const id = --counter.current; setFields([...fields, { id, label: "", value: "" }]); }}><Plus size={16} aria-hidden="true" />項目を追加</button>
          </fieldset>
        </fieldset>
        {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="button-secondary" onClick={onClose} disabled={busy}>キャンセル</button>
          <button type="submit" className="button-primary" disabled={busy}>{busy ? "保存中…" : "保存"}</button>
        </div>
      </form>
    </dialog>
  );
}
