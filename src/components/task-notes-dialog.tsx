"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { newRequestId, request } from "@/lib/api";
import type { Task } from "@/types/task";

const dateTime = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tokyo" });

export function TaskNotesDialog({ task, onClose, onUpdate }: { task: Task; onClose: () => void; onUpdate: (task: Task) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lastRequest = useRef<{ text: string; id: string } | null>(null);
  const [order, setOrder] = useState<"desc" | "asc">("desc");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const orderedNotes = [...(task.noteEntries ?? [])].sort((first, second) => first.createdAt.localeCompare(second.createdAt));
  if (order === "desc") orderedNotes.reverse();
  const original = task.notes ? <li className="rounded-lg border border-line p-3"><p className="mb-1 text-xs font-semibold text-muted">元のメモ</p><p className="text-sm wrap-anywhere whitespace-pre-wrap">{task.notes}</p></li> : null;

  async function append(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    if (lastRequest.current?.text !== value) lastRequest.current = { text: value, id: newRequestId() };
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const response = await request(`/api/tasks/${encodeURIComponent(task.id)}/notes`, {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": lastRequest.current.id }, body: JSON.stringify({ text: value }),
      });
      const { task: saved } = (await response.json()) as { task: Task };
      onUpdate(saved);
      setText("");
      setNotice("メモを追記しました。");
      lastRequest.current = null;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "メモを追記できませんでした。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="task-notes-heading" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }} className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg overflow-auto rounded-2xl border border-line bg-panel text-ink shadow-xl backdrop:bg-black/55">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
        <div className="min-w-0"><h2 id="task-notes-heading" className="text-lg font-bold">タスクのメモ</h2><p className="mt-1 text-sm wrap-anywhere text-muted">{task.title}</p></div>
        <button type="button" className="button-secondary size-11 shrink-0 px-0" disabled={busy} aria-label="閉じる" onClick={onClose}><X size={18} aria-hidden="true" /></button>
      </div>
      <div className="space-y-4 p-4 sm:p-6">
        <form onSubmit={(event) => void append(event)} className="space-y-2">
          <label className="grid gap-1.5 text-sm font-semibold">追記するメモ
            <textarea rows={3} maxLength={2000} className="form-control resize-y font-normal" disabled={busy} value={text} onChange={(event) => setText(event.target.value)} />
          </label>
          {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <p role="status" className="mr-auto text-sm text-green-ink">{notice}</p>
            <button type="submit" className="button-primary" disabled={busy || !text.trim()}>{busy ? "保存中…" : "メモを追記"}</button>
          </div>
        </form>
        <section aria-labelledby="task-note-history" className="space-y-2 border-t border-line pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="task-note-history" className="font-semibold">メモ履歴</h3>
            <select aria-label="メモの並び順" className="form-control w-auto" value={order} onChange={(event) => setOrder(event.target.value === "asc" ? "asc" : "desc")}>
              <option value="desc">新しい順</option><option value="asc">古い順</option>
            </select>
          </div>
          {!original && !orderedNotes.length && <p className="text-sm text-muted">メモはまだありません。</p>}
          <ol className="space-y-2">
            {order === "asc" && original}
            {orderedNotes.map((note) => <li key={note.id} className="rounded-lg border border-line p-3"><time className="mb-1 block text-xs text-muted" dateTime={note.createdAt}>{dateTime.format(new Date(note.createdAt))}</time><p className="text-sm wrap-anywhere whitespace-pre-wrap">{note.text}</p></li>)}
            {order === "desc" && original}
          </ol>
        </section>
      </div>
    </dialog>
  );
}
