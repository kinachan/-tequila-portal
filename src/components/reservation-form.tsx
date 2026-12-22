"use client";

import { useEffect, useState, type FormEvent } from "react";
import { request } from "@/lib/api";
import { formatYen } from "@/lib/ticket-finance";
import type { Live } from "@/types/live";
import type { TicketRequest } from "@/types/ticket";
import { JstDate } from "./jst-date";

type FormData = { live: Pick<Live, "title" | "displayDate" | "venue" | "ticketPrice">; csrfToken: string };

export function ReservationForm({ token }: { token: string }) {
  const endpoint = `/api/reservations/${encodeURIComponent(token)}`;
  const [details, setDetails] = useState<FormData | null>(null);
  const [completed, setCompleted] = useState<TicketRequest | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void request(endpoint, { mode: "same-origin", cache: "no-store", signal: controller.signal, headers: { "X-Tequila-Reservation": "1" } })
      .then((response) => response.json() as Promise<FormData>)
      .then((data) => { if (!controller.signal.aborted) setDetails(data); })
      .catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "受付情報を取得できませんでした。"); });
    return () => controller.abort();
  }, [endpoint]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!details || pending) return;
    const data = new window.FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const response = await request(endpoint, {
        method: "POST",
        mode: "same-origin",
        referrerPolicy: "strict-origin",
        headers: { "Content-Type": "application/json", "X-Tequila-Reservation": "1", "X-CSRF-Token": details.csrfToken },
        body: JSON.stringify({ reading: data.get("reading"), quantity: Number(data.get("quantity")) }),
      });
      setCompleted(((await response.json()) as { reservation: TicketRequest }).reservation);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "予約を受け付けられませんでした。");
    } finally { setPending(false); }
  }

  return (
    <>
      {error && <p role="alert" className="mb-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {!details && !error && <p role="status" className="text-sm text-muted">受付情報を取得中…</p>}
      {details && <>
        <h2 className="mb-1 text-lg font-semibold">{details.live.title}</h2>
        <p className="mb-4 text-sm text-muted">
          {details.live.displayDate && <JstDate value={details.live.displayDate} />}{details.live.venue && ` ${details.live.venue}`}
          {details.live.ticketPrice != null && ` ／ 1枚 ${formatYen(details.live.ticketPrice)}`}
        </p>
        {completed ? <p role="status" className="rounded-lg bg-green-soft p-3 text-green-ink">{completed.reading} 様、{completed.quantity}枚の取り置きを受け付けました。</p> :
          <form className="grid gap-3" onSubmit={submit}>
            <label className="grid gap-1 text-sm font-semibold">よみかた<input className="form-control" name="reading" maxLength={120} required /></label>
            <label className="grid gap-1 text-sm font-semibold">枚数<input className="form-control" name="quantity" type="number" defaultValue={1} min={1} max={10} required /></label>
            <button type="submit" className="button-primary" disabled={pending}>{pending ? "送信中…" : "取り置きを申し込む"}</button>
          </form>}
      </>}
    </>
  );
}
