"use client";

import { Cloud, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { request } from "@/lib/api";
import { MAX_SONG_LINKS, SONG_LINK_KINDS, type DriveMockFile, type Song, type SongInput, type SongLink } from "@/types/song";

type Props = { song?: Song; parts: string[]; onClose: () => void; onSave: (input: SongInput) => Promise<void>; onDelete: (song: Song) => Promise<void> };
type LinkDraft = SongLink & { id: number };

export function SongEditor({ song, parts, onClose, onSave, onDelete }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const nextLinkId = useRef(song?.links.length ?? 0);
  const [title, setTitle] = useState(song?.title ?? "");
  const [bpm, setBpm] = useState(song?.bpm?.toString() ?? "");
  const [key, setKey] = useState(song?.key ?? "");
  const [notes, setNotes] = useState(song?.partNotes ?? {});
  const [links, setLinks] = useState<LinkDraft[]>(() => song?.links.map((link, id) => ({ ...link, id })) ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showFiles, setShowFiles] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveMockFile[] | null>(null);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveError, setDriveError] = useState("");

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    titleRef.current?.focus();
    return () => dialog?.close();
  }, []);

  async function run(action: () => Promise<void>) {
    setError("");
    setBusy(true);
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
    void run(() => onSave({ title, bpm: bpm ? Number(bpm) : null, key, partNotes: notes, links: links.map(({ kind, label, url }) => ({ kind, label, url })) }));
  }

  function addLink(link: SongLink) {
    const id = nextLinkId.current++;
    setLinks((current) => current.length < MAX_SONG_LINKS ? [...current, { ...link, id }] : current);
  }

  function updateLink(id: number, fields: Partial<SongLink>) {
    setLinks((current) => current.map((link) => link.id === id ? { ...link, ...fields } : link));
  }

  async function loadDrive() {
    setDriveLoading(true);
    setDriveError("");
    try {
      const response = await request("/api/drive", { cache: "no-store" });
      const { files } = (await response.json()) as { files: DriveMockFile[] };
      setDriveFiles(files);
    } catch (cause) {
      setDriveError(cause instanceof Error ? cause.message : "Drive のサンプルを読み込めませんでした。");
    } finally {
      setDriveLoading(false);
    }
  }

  function toggleFiles() {
    if (!showFiles && !driveFiles && !driveLoading) void loadDrive();
    setShowFiles(!showFiles);
  }

  return (
    <dialog ref={ref} aria-labelledby="song-editor-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }} className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-2xl overflow-auto rounded-2xl border border-line bg-panel text-ink shadow-xl backdrop:bg-black/55">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
        <h2 id="song-editor-title" className="text-lg font-bold">{song ? "楽曲を編集" : "楽曲を追加"}</h2>
        <button type="button" disabled={busy} onClick={onClose} aria-label="閉じる" className="button-secondary size-11 px-0"><X size={18} aria-hidden="true" /></button>
      </div>
      <form onSubmit={submit} className="space-y-4 p-4 sm:p-6">
        <fieldset disabled={busy || confirmDelete} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold sm:col-span-2">曲名
            <input ref={titleRef} required className="form-control font-normal" maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">BPM（任意）
            <input className="form-control font-normal" type="number" min="0" step="any" inputMode="decimal" value={bpm} onChange={(event) => setBpm(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">キー（任意）
            <input className="form-control font-normal" maxLength={40} placeholder="例：C# minor" value={key} onChange={(event) => setKey(event.target.value)} />
          </label>
          <fieldset className="grid min-w-0 gap-2 rounded-xl border border-line px-3 pt-2 pb-3 sm:col-span-2 sm:px-4">
            <legend className="px-1 text-sm font-bold">Google Drive 共有リンク</legend>
            {links.map((link, index) => (
              <div key={link.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_2.75rem] gap-2 rounded-lg bg-subtle/70 p-2 sm:grid-cols-[8rem_minmax(0,1fr)_2.75rem]">
                <select aria-label={`種別 ${index + 1}`} className="form-control" value={link.kind} onChange={(event) => updateLink(link.id, { kind: event.target.value as SongLink["kind"] })}>
                  {Object.entries(SONG_LINK_KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <input className="form-control col-start-1 row-start-2 min-w-0 sm:col-start-2 sm:row-start-1" aria-label={`表示名 ${index + 1}`} placeholder="表示名（任意）" maxLength={120} value={link.label} onChange={(event) => updateLink(link.id, { label: event.target.value })} />
                <input className="form-control col-span-full min-w-0" type="url" required aria-label={`共有URL ${index + 1}`} placeholder="https://drive.google.com/..." maxLength={2048} value={link.url} onChange={(event) => updateLink(link.id, { url: event.target.value })} />
                <button type="button" className="button-secondary col-start-2 row-start-1 size-11 px-0 sm:col-start-3" aria-label={`共有リンク ${index + 1} を外す`} onClick={() => setLinks(links.filter(({ id }) => id !== link.id))}><X size={16} aria-hidden="true" /></button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="button-secondary" disabled={links.length >= MAX_SONG_LINKS} onClick={() => addLink({ kind: "audio", label: "", url: "" })}><Plus size={16} aria-hidden="true" />共有URLを追加</button>
              <button type="button" className="button-secondary" aria-expanded={showFiles} onClick={toggleFiles}><Cloud size={16} aria-hidden="true" />Drive モックから選ぶ</button>
            </div>
            {showFiles && (
              <div className="space-y-2 rounded-lg border border-line p-2">
                {driveLoading && <p role="status" className="text-sm text-muted">読み込み中…</p>}
                {driveError && <div className="flex flex-wrap items-center gap-2"><p role="alert" className="text-sm text-danger">{driveError}</p><button type="button" className="button-secondary" onClick={() => void loadDrive()}>再試行</button></div>}
                {driveFiles && <p className="text-xs text-muted">サンプルファイルのURLは動作確認用です。</p>}
                {driveFiles?.map((file) => {
                  const added = links.some((link) => link.kind === file.kind && link.url === file.webViewLink);
                  return (
                    <button key={file.id} type="button" className="button-secondary w-full justify-between gap-2 text-left" disabled={added || links.length >= MAX_SONG_LINKS} onClick={() => addLink({ kind: file.kind, label: file.name, url: file.webViewLink })}>
                      <span className="py-2 wrap-anywhere">{file.name}</span><span className="shrink-0 text-xs text-muted">{added ? "追加済み" : SONG_LINK_KINDS[file.kind]}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>
          <fieldset className="grid min-w-0 gap-2 rounded-xl border border-line px-3 pt-2 pb-3 sm:col-span-2 sm:grid-cols-2 sm:px-4">
            <legend className="px-1 text-sm font-bold">パート別メモ</legend>
            {parts.map((part) => <label key={part} className="grid min-w-0 gap-1 text-sm font-semibold">{part} のメモ<textarea className="form-control resize-y font-normal" rows={2} maxLength={2000} value={notes[part] ?? ""} onChange={(event) => setNotes({ ...notes, [part]: event.target.value })} /></label>)}
          </fieldset>
        </fieldset>
        {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        {confirmDelete && song ? (
          <div className="space-y-2 rounded-xl border border-line p-3">
            <p className="text-sm font-semibold">楽曲「{song.title}」を削除しますか？</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="button-secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>戻る</button>
              <button type="button" className="button-secondary text-danger" disabled={busy} onClick={() => void run(() => onDelete(song))}>{busy ? "削除中…" : "削除する"}</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            {song && <button type="button" className="mr-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-danger hover:bg-danger-soft" disabled={busy} onClick={() => setConfirmDelete(true)}><Trash2 size={16} aria-hidden="true" />削除</button>}
            <button type="button" className="button-secondary" disabled={busy} onClick={onClose}>キャンセル</button>
            <button type="submit" className="button-primary" disabled={busy}>{busy ? "保存中…" : "保存"}</button>
          </div>
        )}
      </form>
    </dialog>
  );
}
