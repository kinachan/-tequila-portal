"use client";

import { Upload, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isObject, newRequestId, request } from "@/lib/api";
import { parseTaskImport, TASK_IMPORT_LIMIT, TASK_IMPORT_MAX_BYTES } from "@/lib/task-import";
import { TASK_CATEGORIES, taskCategory, type MemberReference } from "@/types/task";

const sample = '{\n  "tasks": [\n    { "title": "会場に機材リストを送る", "category": "その他", "assigneeId": "all" },\n    { "title": "リハーサル音源を確認する", "category": "楽曲" }\n  ]\n}';

export function TaskImportDialog({ members, onClose, onImported }: { members: MemberReference[]; onClose: () => void; onImported: (count: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lastRequest = useRef<{ body: string; id: string } | null>(null);
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const parsed = source.trim() ? parseTaskImport(source) : null;
  const items = parsed && "data" in parsed ? parsed.data.tasks : null;

  async function readFile(file: File) {
    setError("");
    if (file.size > TASK_IMPORT_MAX_BYTES) {
      setError("JSONファイルは1 MiB以内にしてください。");
      return;
    }
    setReading(true);
    try { setSource(await file.text()); }
    catch { setError("JSONファイルを読み込めませんでした。"); }
    finally { setReading(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || reading || !parsed) return;
    if ("error" in parsed) { setError(parsed.error); return; }

    const body = source.trim();
    if (lastRequest.current?.body !== body) {
      lastRequest.current = { body, id: newRequestId() };
    }
    setBusy(true);
    setError("");
    try {
      const response = await request("/api/tasks/import", {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": lastRequest.current.id }, body,
      });
      const { count } = (await response.json()) as { count: number };
      onImported(count);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "タスクをインポートできませんでした。");
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="task-import-heading" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }} className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl overflow-auto rounded-2xl border border-line bg-panel text-ink shadow-xl backdrop:bg-black/55">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
        <h2 id="task-import-heading" className="text-lg font-bold">タスクをインポート</h2>
        <button type="button" className="button-secondary size-11 px-0" disabled={busy} aria-label="閉じる" onClick={onClose}><X size={18} aria-hidden="true" /></button>
      </div>
      <form onSubmit={(event) => void submit(event)} className="space-y-4 p-4 sm:p-6">
        <p className="text-sm leading-relaxed text-muted">JSONファイルを選ぶか、JSONを貼り付けてください。1回に最大{TASK_IMPORT_LIMIT}件追加できます。</p>
        <fieldset disabled={busy || reading} className="grid min-w-0 gap-3">
          <label className="grid gap-1.5 text-sm font-semibold">JSONファイル
            <input type="file" accept=".json,application/json" className="min-w-0 text-sm text-muted file:mr-2 file:min-h-11 file:cursor-pointer file:rounded-xl file:border file:border-line file:bg-subtle file:px-3 file:font-semibold file:text-ink" onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void readFile(file);
            }} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">タスクJSON
            <textarea rows={7} className="form-control resize-y font-mono font-normal" placeholder={sample} spellCheck={false} value={source} onChange={(event) => { setSource(event.target.value); setError(""); }} />
          </label>
          <details className="text-sm text-muted">
            <summary className="flex min-h-11 cursor-pointer items-center rounded-lg font-semibold">担当者IDを確認</summary>
            <ul className="flex flex-wrap gap-2">
              <li className="rounded-md bg-subtle px-2 py-1"><code>all</code>（全員）</li>
              {members.filter((member) => !member.disabled).map((member) => <li key={member.uid} className="rounded-md bg-subtle px-2 py-1 wrap-anywhere"><code>{member.uid}</code>（{member.displayName}）</li>)}
            </ul>
          </details>
        </fieldset>
        {reading && <p role="status" className="text-sm text-muted">ファイルを読み込み中…</p>}
        {items && <div className="rounded-xl bg-subtle p-3 text-sm">
          <p className="font-semibold">{items.length} 件を追加</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted">
            {items.slice(0, 5).map((item, index) => {
              const category = isObject(item) ? taskCategory(item.category === undefined ? "other" : item.category) : undefined;
              const title = isObject(item) && typeof item.title === "string" ? item.title.trim().slice(0, 120) : "";
              return <li key={index} className="wrap-anywhere">{title || "タスク名未入力"}{category && <span className="ml-2 text-xs">（{TASK_CATEGORIES[category]}）</span>}</li>;
            })}
          </ol>
          {items.length > 5 && <p className="mt-1 text-muted">ほか {items.length - 5} 件</p>}
        </div>}
        {error && <p role="alert" className="max-h-36 overflow-auto rounded-lg bg-danger-soft p-3 text-sm wrap-anywhere whitespace-pre-line text-danger">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="button-secondary" onClick={onClose} disabled={busy}>キャンセル</button>
          <button type="submit" className="button-primary" disabled={busy || reading || !parsed}><Upload size={16} aria-hidden="true" />{busy ? "登録中…" : "インポート"}</button>
        </div>
      </form>
    </dialog>
  );
}
