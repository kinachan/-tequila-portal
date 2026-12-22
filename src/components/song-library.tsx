"use client";

import { ExternalLink, FileText, Headphones, Music2, Pencil, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { request } from "@/lib/api";
import { SONG_LINK_KINDS, type Song, type SongInput, type SongList } from "@/types/song";
import { LiveLoadState } from "./live-load-state";
import { SongEditor } from "./song-editor";

const icons = { audio: Headphones, score: Music2, lyrics: FileText };

export function SongLibrary() {
  const [data, setData] = useState<SongList | null>(null);
  const [editor, setEditor] = useState<Song | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void request("/api/songs", { cache: "no-store", signal: controller.signal })
      .then((response) => response.json() as Promise<SongList>)
      .then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "楽曲を読み込めませんでした。"); });
    return () => controller.abort();
  }, [attempt]);

  const selected = editor === "new" ? undefined : editor ?? undefined;
  const search = query.trim().toLocaleLowerCase("ja-JP");
  const visible = data?.songs.filter((song) => song.title.toLocaleLowerCase("ja-JP").includes(search)) ?? [];

  async function save(input: SongInput) {
    const response = await request(selected ? `/api/songs/${encodeURIComponent(selected.id)}` : "/api/songs", {
      method: selected ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
    });
    const { song } = (await response.json()) as { song: Song };
    setData((current) => current && { ...current, songs: selected ? current.songs.map((item) => item.id === selected.id ? song : item) : [song, ...current.songs] });
    setQuery("");
    setNotice(selected ? "楽曲を保存しました。" : "楽曲を追加しました。");
  }

  async function remove(song: Song) {
    await request(`/api/songs/${encodeURIComponent(song.id)}`, { method: "DELETE" });
    setData((current) => current && { ...current, songs: current.songs.filter((item) => item.id !== song.id) });
    setNotice("楽曲を削除しました。");
  }

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-[2.5rem] sm:leading-tight">楽曲管理</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">曲ごとのパート別メモと、音源・譜面・歌詞の共有リンクを確認できます。</p>
        </div>
        <button type="button" className="button-primary" disabled={!data} onClick={() => { setNotice(""); setEditor("new"); }}><Plus size={18} aria-hidden="true" />楽曲を追加</button>
      </div>
      {!data ? <LiveLoadState error={error} retry={() => { setError(""); setAttempt((value) => value + 1); }} /> : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <label className="relative w-full sm:w-72">
              <span className="sr-only">曲名で絞り込み</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" size={17} aria-hidden="true" />
              <input type="search" className="form-control pl-9" placeholder="曲名で絞り込み" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <span className="text-sm tabular-nums text-muted">{visible.length} 曲</span>
          </div>
          {notice && <p role="status" className="mb-4 text-sm font-semibold text-green-ink">{notice}</p>}
          {!visible.length && <p className="rounded-2xl border border-line bg-panel p-5 text-sm text-muted">{data.songs.length ? "該当する楽曲がありません。" : "楽曲がまだ登録されていません。"}</p>}
          <ul className="grid items-start gap-4 lg:grid-cols-2">
            {visible.map((song) => <li key={song.id}><SongCard song={song} parts={data.parts} onEdit={() => { setNotice(""); setEditor(song); }} /></li>)}
          </ul>
        </>
      )}
      {editor && data && <SongEditor key={selected?.id ?? "new"} song={selected} parts={data.parts} onClose={() => setEditor(null)} onSave={save} onDelete={remove} />}
    </>
  );
}

function SongCard({ song, parts, onEdit }: { song: Song; parts: string[]; onEdit: () => void }) {
  const usedParts = parts.filter((part) => song.partNotes[part]);
  return (
    <article aria-labelledby={`song-${song.id}`} className="divide-y divide-line rounded-2xl border border-line bg-panel">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-green-soft text-green-ink"><Music2 size={19} aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 id={`song-${song.id}`} className="text-lg font-bold wrap-anywhere sm:text-xl">{song.title}</h2>
            <dl className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
              <div className="flex items-baseline gap-1.5"><dt>BPM</dt><dd className="font-semibold text-ink">{song.bpm ?? "未設定"}</dd></div>
              <div className="flex items-baseline gap-1.5"><dt>キー</dt><dd className="font-semibold wrap-anywhere text-ink">{song.key || "未設定"}</dd></div>
            </dl>
          </div>
        </div>
        <button type="button" className="button-secondary size-11 shrink-0 px-0" aria-label={`${song.title}を編集`} onClick={onEdit}><Pencil size={16} aria-hidden="true" /></button>
      </div>
      <section aria-label="共有リンク" className="p-4 sm:p-5">
        <h3 className="mb-2 text-sm font-semibold">共有リンク</h3>
        {!song.links.length && <p className="text-sm text-muted">共有リンクは未登録です。</p>}
        <ul className="flex flex-wrap gap-2">
          {song.links.map((link, index) => {
            const Icon = icons[link.kind];
            return <li key={index} className="min-w-0 max-w-full"><a href={link.url} target="_blank" rel="noopener noreferrer" className="button-secondary h-full max-w-full justify-start gap-1.5 px-2.5 text-green-ink"><Icon size={16} aria-hidden="true" className="shrink-0" /><span className="text-xs text-muted">{SONG_LINK_KINDS[link.kind]}</span><span className="py-2 wrap-anywhere">{link.label === SONG_LINK_KINDS[link.kind] ? <span className="sr-only">共有リンク</span> : link.label}</span><ExternalLink size={14} aria-hidden="true" className="shrink-0" /><span className="sr-only">（新しいタブ）</span></a></li>;
          })}
        </ul>
      </section>
      <section aria-label="パート別メモ" className="p-4 sm:p-5">
        <h3 className="mb-2 text-sm font-semibold">パート別メモ</h3>
        {!usedParts.length && <p className="text-sm text-muted">パート別メモは未登録です。</p>}
        <dl className="space-y-2">
          {usedParts.map((part) => <div key={part} className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-2 text-sm"><dt className="rounded-md bg-subtle py-0.5 text-center text-xs font-semibold text-muted">{part}</dt><dd className="leading-relaxed wrap-anywhere whitespace-pre-wrap">{song.partNotes[part]}</dd></div>)}
        </dl>
      </section>
    </article>
  );
}
