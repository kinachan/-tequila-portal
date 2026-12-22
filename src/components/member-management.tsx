"use client";

import { Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { request } from "@/lib/api";
import { memberDeletionAvailableAt } from "@/lib/member-retention";
import type { MemberProfile, TaskMember } from "@/types/task";
import { LiveLoadState } from "./live-load-state";
import { useMemberDirectory } from "./workspace";

const deletionDate = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tokyo" });

export function MemberManagement() {
  const { directory, error: loadError, refresh } = useMemberDirectory();
  const members = directory?.members;
  const [editor, setEditor] = useState<TaskMember | "new" | null>(null);
  const [deleting, setDeleting] = useState<TaskMember | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let next = Infinity;
    for (const member of members ?? []) {
      const availableAt = member.disabled ? memberDeletionAvailableAt(member.disabledAt) : null;
      if (availableAt !== null && availableAt > now) next = Math.min(next, availableAt);
    }
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(0, next - Date.now())));
    return () => window.clearTimeout(timer);
  }, [members, now]);

  async function write(input: Partial<TaskMember>, id?: string) {
    setPending(true);
    setError("");
    setNotice("");
    try {
      await request(id ? `/api/members/${encodeURIComponent(id)}` : "/api/members", {
        method: id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
      });
      setEditor(null);
      setNotice(input.disabled === undefined ? (id ? "メンバー情報を保存しました。" : "メンバーを登録しました。") : input.disabled ? "メンバーを無効化しました。" : "メンバーを再有効化しました。");
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "メンバー情報を更新できませんでした。");
    } finally { setPending(false); }
  }

  function open(member: TaskMember | "new") {
    setError("");
    setNotice("");
    setEditor(member);
    setDeleting(null);
  }

  async function remove(member: TaskMember) {
    setPending(true);
    setError("");
    setNotice("");
    try {
      await request(`/api/members/${encodeURIComponent(member.uid)}`, { method: "DELETE" });
      setDeleting(null);
      setNotice("メンバーを削除しました。");
      refresh();
    } catch (cause) {
      setDeleting(null);
      setError(cause instanceof Error ? cause.message : "メンバーを削除できませんでした。");
    } finally { setPending(false); }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">メンバー管理</h1><p className="mt-2 text-sm text-muted">無効化から6か月経ったメンバーは削除できます。</p></div>
        <button type="button" className="button-primary" disabled={!members || pending} onClick={() => open("new")}><Plus size={18} aria-hidden="true" />メンバーを追加</button>
      </div>
      {!members ? <LiveLoadState error={loadError} retry={refresh} /> : (
        <>
          {notice && <p role="status" className="mb-3 text-sm font-medium text-green-ink">{notice}</p>}
          {(error || loadError) && <p role="alert" className="mb-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">{error || loadError}</p>}
          {editor === "new" && <div className="mb-4 rounded-xl border border-line bg-panel p-4"><h2 className="mb-3 font-bold">メンバーを追加</h2><ProfileForm busy={pending} close={() => setEditor(null)} save={(profile) => void write(profile)} /></div>}
          <section aria-labelledby="members-heading" className="rounded-2xl border border-line bg-panel">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4 sm:px-5">
              <h2 id="members-heading" className="font-bold">メンバー一覧</h2>
              <p className="text-sm text-muted">有効 {members.filter((member) => !member.disabled).length} 人 ／ 全 {members.length} 人</p>
            </div>
            <ul className="divide-y divide-line">
              {members.map((member) => {
                const availableAt = member.disabled ? memberDeletionAvailableAt(member.disabledAt) : null;
                const canDelete = availableAt !== null && availableAt <= now;
                return <li key={member.uid} className="p-4 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-subtle text-green-ink"><UserRound size={18} aria-hidden="true" /></span>
                    <div><p className="font-semibold wrap-anywhere">{member.displayName}</p><p className="text-sm wrap-anywhere text-muted">{member.part}</p>{member.email && <p className="text-sm wrap-anywhere text-muted">{member.email}</p>}</div>
                    <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-medium ${member.disabled ? "bg-subtle text-muted" : "bg-green-soft text-green-ink"}`}>{member.disabled ? "無効" : "有効"}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="button-secondary size-11 px-0" aria-label={`${member.displayName}を編集`} aria-expanded={typeof editor === "object" && editor?.uid === member.uid} disabled={pending} onClick={() => open(member)}><Pencil size={16} aria-hidden="true" /></button>
                    <button type="button" className="button-secondary" aria-label={`${member.displayName}を${member.disabled ? "再有効化" : "無効化"}`} disabled={pending} onClick={() => void write({ disabled: !member.disabled }, member.uid)}>{member.disabled ? "再有効化" : "無効化"}</button>
                    <button type="button" className="button-secondary size-11 px-0 text-danger" aria-label={`${member.displayName}を削除`} aria-haspopup="dialog" disabled={pending || !canDelete} onClick={() => { setEditor(null); setDeleting(member); }}><Trash2 size={16} aria-hidden="true" /></button>
                  </div>
                </div>
                {typeof editor === "object" && editor?.uid === member.uid && <div className="mt-3 rounded-xl border border-line p-3"><ProfileForm key={member.uid} member={editor} busy={pending} close={() => setEditor(null)} save={(profile) => void write(profile, member.uid)} /></div>}
                {availableAt !== null && !canDelete && <p className="mt-2 text-sm text-muted">削除可能日時 {deletionDate.format(availableAt)}（日本時間）</p>}
              </li>;
              })}
            </ul>
          </section>
        </>
      )}
      {deleting && <DeleteMemberDialog member={deleting} busy={pending} close={() => setDeleting(null)} confirm={() => void remove(deleting)} />}
    </>
  );
}

function DeleteMemberDialog({ member, busy, close, confirm }: { member: TaskMember; busy: boolean; close: () => void; confirm: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="member-delete-title" aria-describedby="member-delete-description" onCancel={(event) => { event.preventDefault(); if (!busy) close(); }} className="m-auto w-[calc(100%-1.5rem)] max-w-md rounded-2xl border border-line bg-panel p-5 text-ink shadow-xl backdrop:bg-black/55">
      <h2 id="member-delete-title" className="text-lg font-bold wrap-anywhere">{member.displayName}を削除しますか？</h2>
      <p id="member-delete-description" className="mt-2 text-sm text-muted">プロフィールの削除は取り消せません。過去の記録と表示名は残ります。</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" className="button-secondary" disabled={busy} onClick={close}>キャンセル</button>
        <button type="button" className="button-secondary text-danger" disabled={busy} onClick={confirm}>{busy ? "削除中…" : "削除する"}</button>
      </div>
    </dialog>
  );
}

function ProfileForm({ member, busy, close, save }: { member?: TaskMember; busy: boolean; close: () => void; save: (profile: MemberProfile & { email?: string }) => void }) {
  const [displayName, setDisplayName] = useState(member?.displayName ?? "");
  const [part, setPart] = useState(member?.part ?? "");
  const [email, setEmail] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy) save(member ? { displayName, part } : { displayName, part, email: email.trim() });
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">表示名<input className="form-control font-normal" required maxLength={60} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
        <label className="grid gap-1 text-sm font-semibold">パート<input className="form-control font-normal" required maxLength={24} placeholder="例 Vo、Gt、Dr" value={part} onChange={(event) => setPart(event.target.value)} /></label>
        {!member && <label className="grid gap-1 text-sm font-semibold sm:col-span-2">
          メールアドレス
          <input className="form-control font-normal" type="email" autoComplete="off" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
          <span className="font-normal text-muted">本人がGoogleログインに使うメールアドレスを入力してください。</span>
        </label>}
      </fieldset>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="button-secondary" disabled={busy} onClick={close}>キャンセル</button>
        <button type="submit" className="button-primary" disabled={busy}>{busy ? "保存中…" : "保存"}</button>
      </div>
    </form>
  );
}
