import { formatYen } from "@/lib/ticket-finance";
import type { Live } from "@/types/live";
import type { TicketFinance } from "@/types/ticket";

export function LiveFinance({ live, finance }: { live: Pick<Live, "ticketPrice" | "quotaAmount">; finance: TicketFinance }) {
  const entries = [
    ["チケット単価", formatYen(live.ticketPrice)],
    ["ノルマ金額", formatYen(live.quotaAmount)],
    ["予約売上見込", formatYen(finance.expected)],
    ["精算済み売上", formatYen(finance.paid)],
  ];
  return (
    <section aria-labelledby="live-finance-heading" className="rounded-2xl border border-line bg-panel p-4 sm:p-5">
      <h2 id="live-finance-heading" className="mb-3 text-lg font-bold">チケット収支</h2>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {entries.map(([label, value]) => <div key={label} className="min-w-0 rounded-lg bg-subtle px-3 py-2"><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 font-semibold tabular-nums wrap-anywhere">{value}</dd></div>)}
        <div className={`col-span-full rounded-lg px-3 py-2 ${finance.net?.startsWith("-") ? "bg-danger-soft text-danger" : "bg-green-soft text-green-ink"}`}>
          <dt>差引収益（精算済み売上 − ノルマ）</dt><dd className="mt-1 text-lg font-bold tabular-nums wrap-anywhere">{formatYen(finance.net)}</dd>
        </div>
      </dl>
    </section>
  );
}
