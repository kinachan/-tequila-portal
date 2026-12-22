"use client";

import { AudioLines, CalendarDays, ClipboardList, Mic2, Music2, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { request } from "@/lib/api";
import type { MemberDirectory as Directory } from "@/types/task";
import { LiveLoadState } from "./live-load-state";
import { NotificationInbox } from "./notification-inbox";
import { ThemeToggle } from "./theme-toggle";

const memberKey = "bankatsu-mock-member";
const memberChange = "bankatsu-member-change";
const ActiveMember = createContext("");
const MemberDirectory = createContext<{ directory: Directory | null; error: string; refresh: () => void }>({ directory: null, error: "", refresh: () => {} });
let localSelection = "";

function subscribe(callback: () => void) {
  window.addEventListener(memberChange, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(memberChange, callback);
    window.removeEventListener("storage", callback);
  };
}

function getSelection() {
  try { return localStorage.getItem(memberKey) ?? localSelection; }
  catch { return localSelection; }
}

function selectMember(uid: string) {
  localSelection = uid;
  try { localStorage.setItem(memberKey, uid); } catch { /* Use the in-memory selection. */ }
  window.dispatchEvent(new Event(memberChange));
}

export function useMemberId() {
  return useContext(ActiveMember);
}

export function useMemberDirectory() {
  return useContext(MemberDirectory);
}

const links = [
  { href: "/", name: "タスク管理", icon: ClipboardList },
  { href: "/schedules", name: "日程調整", icon: CalendarDays },
  { href: "/lives", name: "ライブ", icon: Mic2 },
  { href: "/songs", name: "楽曲管理", icon: Music2 },
  { href: "/members", name: "メンバー", icon: UsersRound },
];

export function Workspace({ children, identity, logout }: { children: ReactNode; identity?: string; logout?: () => void }) {
  const pathname = usePathname();
  const selection = useSyncExternalStore(subscribe, getSelection, () => "");
  const [directory, setDirectory] = useState<Directory | null>(null);
  const members = directory?.members;
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const active = members?.filter((member) => !member.disabled) ?? [];
  const memberId = identity
    ? active.find((member) => member.uid === identity)?.uid ?? ""
    : active.find((member) => member.uid === selection)?.uid ?? active[0]?.uid ?? "";

  useEffect(() => {
    const controller = new AbortController();
    void request("/api/members", { signal: controller.signal, cache: "no-store" })
      .then((response) => response.json() as Promise<Directory>)
      .then((result) => { if (!controller.signal.aborted) { setDirectory(result); setError(""); } })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (identity) setDirectory(null);
        setError(cause instanceof Error ? cause.message : "メンバーを読み込めませんでした。");
      });
    return () => controller.abort();
  }, [identity, pathname, revision]);

  const refresh = () => setRevision((value) => value + 1);
  if (identity && !memberId) return (
    <main className="mx-auto max-w-md space-y-4 px-4 py-14">
      <h1 className="text-2xl font-bold">テキーラ！専用アプリ</h1>
      {error || directory ? <LiveLoadState error={error || "有効なメンバーとして登録されていません。"} retry={refresh} /> :
        <p role="status">メンバー資格を確認中…</p>}
      <button type="button" className="button-secondary" onClick={logout}>ログアウト</button>
    </main>
  );

  return (
    <MemberDirectory.Provider value={{ directory, error, refresh }}>
    <ActiveMember.Provider value={memberId}>
      <header className="border-b border-line bg-panel">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 px-4 sm:gap-x-6 sm:px-8">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 rounded-lg text-[1.15rem] font-bold tracking-tight">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-on-primary"><AudioLines size={19} aria-hidden="true" /></span>
            テキーラ！専用アプリ
          </Link>
          <nav aria-label="メイン" className="order-last flex w-full flex-wrap gap-1 sm:gap-2 lg:order-none lg:w-auto">
            {links.map(({ href, name, icon: Icon }) => (
              <Link key={href} href={href} aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined} className="flex min-h-11 items-center gap-2 border-b-2 border-transparent px-2 text-sm font-semibold whitespace-nowrap text-muted hover:text-ink aria-[current=page]:border-primary aria-[current=page]:text-green-ink sm:px-2.5 lg:min-h-17">
                <Icon size={16} aria-hidden="true" className="hidden sm:block" />{name}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex min-h-15 items-center gap-1.5 sm:gap-3">
            {identity ? <button type="button" className="button-secondary" onClick={logout}>ログアウト</button> :
            <label className="flex items-center gap-2 text-xs font-medium text-muted">
              <span className="sr-only xl:not-sr-only">モックメンバー</span>
              <select className="min-h-11 max-w-24 rounded-xl border border-line bg-panel px-2 text-sm font-semibold text-ink" value={memberId} disabled={!active.length} onChange={(event) => selectMember(event.target.value)}>
                {active.length === 0 && <option value="">{members ? "有効なメンバーなし" : "メンバー未取得"}</option>}
                {active.map((member) => <option key={member.uid} value={member.uid}>{member.displayName}</option>)}
              </select>
            </label>}
            {memberId && <NotificationInbox key={memberId} memberId={memberId} />}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-8 pb-14 sm:px-8 sm:pt-12">{children}</main>
    </ActiveMember.Provider>
    </MemberDirectory.Provider>
  );
}
