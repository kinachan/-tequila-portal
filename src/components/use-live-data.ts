"use client";

import { useEffect, useState } from "react";
import { request } from "@/lib/api";
import type { Live, LiveList } from "@/types/live";
import type { TicketFinance } from "@/types/ticket";

export function useLiveData(id?: string) {
  const [state, setState] = useState<{ data: LiveList | null; error: string; finance?: TicketFinance }>({ data: null, error: "" });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void request(id ? `/api/lives/${encodeURIComponent(id)}` : "/api/lives", { cache: "no-store", signal: controller.signal })
      .then((response) => response.json() as Promise<LiveList | (Omit<LiveList, "lives"> & { live: Live; finance: TicketFinance })>)
      .then((result) => {
        if (controller.signal.aborted) return;
        const data = "live" in result ? { lives: [result.live], schedules: result.schedules, members: result.members } : result;
        setState({ data, error: "", finance: "live" in result ? result.finance : undefined });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setState({ data: null, error: cause instanceof Error ? cause.message : "ライブ情報を読み込めませんでした。" });
      });
    return () => controller.abort();
  }, [id, revision]);

  function retry() {
    setState({ data: null, error: "" });
    setRevision((current) => current + 1);
  }

  return { ...state, retry };
}
