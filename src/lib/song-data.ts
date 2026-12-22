import { collection } from './firebase/scope.ts';
import { randomUUID } from "node:crypto";
import { isObject } from "./api.ts";
import { activeMembers } from "./members.ts";
import { MAX_SONG_LINKS, SONG_LINK_KINDS, type SongInput, type SongLink, type SongLinkKind } from "../types/song.ts";

function songParts() {
  return Array.from(new Set([...activeMembers().map((member) => member.part), ...Array.from(collection('songs').values()).flatMap((song) => Object.keys(song.partNotes))]));
}

export function listSongs() {
  return { songs: Array.from(collection('songs').values()).reverse(), parts: songParts() };
}

function driveUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  const url = URL.parse(value.trim());
  if (url?.protocol !== "https:" || url.username || url.password || url.port) return null;
  if (url.hostname !== "drive.google.com" && url.hostname !== "docs.google.com") return null;
  return url.href;
}

export function validateSong(body: unknown): { data: SongInput } | { error: string } {
  if (!isObject(body)) return { error: "入力内容を確認してください。" };
  const { title, bpm = null, key = "", partNotes = {}, links = [] } = body;
  if (typeof title !== "string" || !title.trim() || title.trim().length > 120) return { error: "曲名を1〜120文字で入力してください。" };
  if (bpm !== null && (typeof bpm !== "number" || !Number.isFinite(bpm) || bpm <= 0)) return { error: "BPMには0より大きい数値を入力してください。" };
  if (typeof key !== "string" || key.trim().length > 40) return { error: "キーは40文字以内で入力してください。" };
  if (!isObject(partNotes)) return { error: "パート別メモを確認してください。" };
  const notes: Record<string, string> = {};
  const parts = songParts();
  for (const [part, note] of Object.entries(partNotes)) {
    if (!parts.includes(part) || typeof note !== "string" || note.length > 2000) return { error: "パート別メモは各パート2,000文字以内で入力してください。" };
    if (note.trim()) notes[part] = note.trim();
  }

  if (!Array.isArray(links) || links.length > MAX_SONG_LINKS) return { error: `共有リンクは${MAX_SONG_LINKS}件まで登録できます。` };
  const normalizedLinks: SongLink[] = [];
  for (const link of links) {
    if (!isObject(link) || typeof link.kind !== "string" || !Object.hasOwn(SONG_LINK_KINDS, link.kind) || typeof link.label !== "string" || link.label.trim().length > 120) return { error: "共有リンクの種別と表示名を確認してください。" };
    const url = driveUrl(link.url);
    if (!url) return { error: "Google Drive または Google ドキュメントの HTTPS 共有URLを入力してください。" };
    const kind = link.kind as SongLinkKind;
    normalizedLinks.push({ kind, label: link.label.trim() || SONG_LINK_KINDS[kind], url });
  }
  return { data: { title: title.trim(), bpm, key: key.trim(), partNotes: notes, links: normalizedLinks } };
}

export function saveSong(input: SongInput, id?: string) {
  if (id && !collection('songs').has(id)) return;
  const song = { ...input, id: id ?? randomUUID() };
  collection('songs').set(song.id, song);
  return song;
}

export function deleteSong(id: string) {
  return collection('songs').delete(id);
}
