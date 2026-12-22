"use client";

import { useState } from "react";

export function MockLogin() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function login() {
    setPending(true);
    setError(false);
    try {
      const response = await fetch("/api/auth/mock", { method: "POST", mode: "same-origin" });
      if (!response.ok) throw new Error("Mock sign-in failed");
      window.location.replace("/");
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return <main className="mx-auto max-w-md space-y-4 px-4 py-14">
    <h1 className="text-2xl font-bold">テキーラ！専用アプリ</h1>
    {error && <p role="alert" className="text-sm text-danger">ローカルのモック環境に接続できませんでした。</p>}
    <button type="button" className="button-primary" disabled={pending} onClick={() => void login()}>モックでログイン</button>
  </main>;
}
