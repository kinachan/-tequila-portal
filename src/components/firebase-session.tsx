"use client";

import { getApps, initializeApp, type FirebaseOptions } from "@firebase/app";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "@firebase/auth";
import { useEffect, useState, type ReactNode } from "react";
import { setTokenProvider } from "@/lib/api";
import { googleLoginErrorMessage, isEmbeddedLoginBrowser } from "@/lib/firebase/login-browser";
import { Workspace } from "./workspace";

export function FirebaseSession({ config, authorizedUid, unavailable = false, children }: { config: FirebaseOptions; authorizedUid: string | null; unavailable?: boolean; children: ReactNode }) {
  const [auth] = useState(() => {
    const name = "tequila";
    return getAuth(getApps().find((app) => app.name === name) ?? initializeApp(config, name));
  });
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState(unavailable ? "Firebase に接続できませんでした。しばらくしてから再度お試しください。" : "");
  const [pending, setPending] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const embeddedBrowser = user !== undefined && isEmbeddedLoginBrowser(window.navigator.userAgent);
  const loginUrl = embeddedBrowser ? new URL("/login", window.location.origin).href : "";

  useEffect(() => {
    const reset = setTokenProvider(async () => {
      if (!auth.currentUser) throw new Error("ログインしてください。");
      return auth.currentUser.getIdToken();
    });
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => { unsubscribe(); reset(); };
  }, [auth]);

  async function copyLoginUrl() {
    try {
      await navigator.clipboard.writeText(loginUrl);
      setCopyStatus("ログインURLをコピーしました。");
    } catch {
      setCopyStatus("URLを長押ししてコピーしてください。");
    }
  }

  async function login() {
    if (embeddedBrowser) return;
    setPending(true);
    setError("");
    try {
      const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
      const response = await fetch("/api/auth/session", {
        method: "POST",
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string } | null;
        setError(body?.error ?? "ログインを確認できませんでした。");
        await signOut(auth);
        return;
      }
      if (authorizedUid) window.location.reload();
      else window.location.replace("/");
    } catch (cause) {
      await signOut(auth).catch(() => {});
      setError(googleLoginErrorMessage(cause));
    } finally { setPending(false); }
  }

  async function logout() {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const response = await fetch("/api/auth/session", {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!response.ok && response.status !== 401 && response.status !== 503) throw new Error("Logout failed");
      await signOut(auth);
      window.location.replace("/login");
    } catch {
      setError("ログアウトできませんでした。もう一度お試しください。");
    }
  }

  if (user && user.uid === authorizedUid) return <>
    {error && <p role="alert" className="mx-auto max-w-6xl px-4 py-2 text-sm text-danger">{error}</p>}
    <Workspace key={user.uid} identity={user.uid} logout={() => void logout()}>{children}</Workspace>
  </>;
  return (
    <main className="mx-auto max-w-md px-4 py-14">
      <h1 className="mb-4 text-2xl font-bold">テキーラ！専用アプリ</h1>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {user === undefined ? (
        <p role="status">ログイン状態を確認中…</p>
      ) : embeddedBrowser ? (
        <div className="space-y-3">
          <p>共有メニューの「ブラウザーで開く」を選ぶか、ログインURLをコピーしてSafariまたはChromeで開いてください。</p>
          <input aria-label="ログインURL" className="form-control w-full" type="url" readOnly value={loginUrl} onFocus={(event) => event.currentTarget.select()} />
          <button type="button" className="button-secondary" onClick={() => void copyLoginUrl()}>ログインURLをコピー</button>
          {copyStatus && <p role="status" className="text-sm text-muted">{copyStatus}</p>}
        </div>
      ) : (
        <button type="button" className="button-primary" disabled={pending} onClick={() => void login()}>Google でログイン</button>
      )}
    </main>
  );
}
