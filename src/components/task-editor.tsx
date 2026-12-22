"use client";

import { Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isCalendarDate } from "@/lib/task-dates";
import { ALL_MEMBERS, TASK_CATEGORIES, TASK_STATUSES, type Task, type TaskCategory, type TaskInput, memberLabel, type MemberReference } from "@/types/task";
import { taskStatus } from "./task-status";
import { JstDate } from "./jst-date";

const emptyTask: TaskInput = { title: "", assigneeId: null, dueDate: null, status: "todo", notes: "" };

type Props = {
  task?: Task;
  members: MemberReference[];
  onClose: () => void;
  onSave: (input: TaskInput) => Promise<void>;
  onDelete: () => Promise<void>;
};

export function TaskEditor({ task, members, onClose, onSave, onDelete }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<TaskInput>(task ?? emptyTask);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    titleRef.current?.focus();
    return () => dialog?.close();
  }, []);

  function change<K extends keyof TaskInput>(key: K, value: TaskInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "もう一度お試しください。");
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || confirmDelete) return;
    if (!form.title.trim()) {
      setError("タスク名を入力してください。");
      titleRef.current?.focus();
      return;
    }
    void run(() => onSave({ title: form.title, category: form.category ?? "other", assigneeId: form.assigneeId, dueDate: form.dueDate, status: form.status, notes: form.notes, audioUrl: form.audioUrl?.trim() || null }));
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="task-editor-heading"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg overflow-auto rounded-2xl border border-line bg-panel text-ink shadow-xl backdrop:bg-black/55"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 sm:px-6">
        <h2 id="task-editor-heading" className="text-lg font-bold">{task ? "タスクを編集" : "タスクを追加"}</h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="閉じる" className="button-secondary size-11 px-0">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <form onSubmit={submit} className="space-y-4 p-5 sm:p-6">
        <fieldset disabled={busy || confirmDelete} className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">
            タスク名
            <input ref={titleRef} required maxLength={120} className="form-control font-normal" value={form.title} onChange={(event) => change("title", event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">
            カテゴリ
            <select className="form-control font-normal" value={form.category ?? "other"} onChange={(event) => change("category", event.target.value as TaskCategory)}>
              {Object.entries(TASK_CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            担当者
            <select className="form-control font-normal" value={form.assigneeId ?? ""} onChange={(event) => {
              const assigneeId = event.target.value || null;
              setForm((current) => ({ ...current, assigneeId, status: current.assigneeId === ALL_MEMBERS ? "todo" : current.status }));
            }}>
              <option value="">未割当</option>
              <option value={ALL_MEMBERS}>全員</option>
              {members.filter((member) => !member.disabled || member.uid === task?.assigneeId).map((member) => <option key={member.uid} value={member.uid} disabled={member.disabled && member.uid !== form.assigneeId}>{memberLabel(member)}{member.part && ` (${member.part})`}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            期限（日本時間）
            <input type="date" min="1000-01-01" max="9999-12-31" className="form-control min-w-0 font-normal" value={form.dueDate ?? ""} onChange={(event) => change("dueDate", event.target.value || null)} />
            {isCalendarDate(form.dueDate) && <JstDate value={form.dueDate} className="text-xs font-normal text-muted" />}
          </label>
          {form.assigneeId === ALL_MEMBERS ? <p className="text-sm text-muted sm:col-span-2">全員がチェックすると、タスク一覧から外れます。</p> : <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">
            ステータス
            <select className="form-control font-normal" value={form.status} onChange={(event) => change("status", event.target.value as TaskInput["status"])}>
              {TASK_STATUSES.map((status) => <option key={status} value={status}>{taskStatus[status].label}</option>)}
            </select>
          </label>}
          <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">
            音源URL（任意）
            <input type="url" maxLength={2048} placeholder="https://..." className="form-control font-normal" value={form.audioUrl ?? ""} onChange={(event) => change("audioUrl", event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">
            {task ? "元のメモ" : "メモ"}
            <textarea maxLength={2000} rows={3} className="form-control resize-y font-normal" value={form.notes} onChange={(event) => change("notes", event.target.value)} />
          </label>
        </fieldset>
        {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        {confirmDelete ? (
          <div className="space-y-3 rounded-xl border border-line p-3">
            <p className="text-sm font-semibold">このタスクを削除しますか？</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="button-secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>戻る</button>
              <button type="button" className="button-secondary text-danger" disabled={busy} onClick={() => void run(onDelete)}>{busy ? "削除中…" : "削除する"}</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {task && <button type="button" className="mr-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-danger hover:bg-danger-soft" disabled={busy} onClick={() => setConfirmDelete(true)}><Trash2 size={16} aria-hidden="true" />削除</button>}
            <button type="button" className="button-secondary" onClick={onClose} disabled={busy}>キャンセル</button>
            <button type="submit" className="button-primary" disabled={busy}>{busy ? "保存中…" : task ? "保存" : "追加する"}</button>
          </div>
        )}
      </form>
    </dialog>
  );
}
