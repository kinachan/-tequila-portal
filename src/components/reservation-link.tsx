"use client";

import { useEffect, useState } from "react";
import { request } from "@/lib/api";

export function ReservationLink({ endpoint }: { endpoint: string }) {
  const [path, setPath] = useState<string | null | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void request(endpoint, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.json() as Promise<{ path: string | null }>)
      .then((data) => { if (!controller.signal.aborted) setPath(data.path); })
      .catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "受付リンクを読み込めませんでした。"); });
    return () => controller.abort();
  }, [endpoint]);

  async function toggle() {
    setPending(true);
    setError("");
    try {
      const response = await request(endpoint, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: !path }),
      });
      setPath(((await response.json()) as { path: string | null }).path);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "受付状態を変更できませんでした。");
    } finally { setPending(false); }
  }

  return <section aria-labelledby="reservation-link-title" className="mb-4 rounded-xl border border-line bg-panel p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="reservation-link-title" className="font-bold">来場者向けオンライン受付</h2>
      <button type="button" className="button-secondary" disabled={pending || path === undefined} onClick={() => void toggle()}>{path ? "受付を停止" : "受付リンクを発行"}</button>
    </div>
    {path && <label className="mt-2 grid gap-1 text-sm">共有URL<input readOnly className="form-control" value={new URL(path, window.location.origin).href} onFocus={(event) => event.currentTarget.select()} /></label>}
    {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
  </section>;
}
