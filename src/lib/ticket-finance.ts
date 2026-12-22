import type { Live } from "../types/live.ts";
import type { Ticket, TicketFinance } from "../types/ticket.ts";

const yen = new Intl.NumberFormat("ja-JP");

export function formatYen(value: number | string | null | undefined) {
  return value == null ? "未設定" : `${yen.format(typeof value === "string" ? BigInt(value) : value)} 円`;
}

export function ticketFinance(live: Pick<Live, "ticketPrice" | "quotaAmount">, tickets: Ticket[]): TicketFinance {
  if (live.ticketPrice == null) return { expected: null, paid: null, net: null };
  let booked = 0n;
  let paid = 0n;
  for (const ticket of tickets) {
    if (ticket.status === "cancelled") continue;
    booked += BigInt(ticket.quantity);
    if (ticket.status === "paid") paid += BigInt(ticket.quantity);
  }
  const price = BigInt(live.ticketPrice);
  const collected = paid * price;
  return { expected: String(booked * price), paid: String(collected), net: live.quotaAmount == null ? null : String(collected - BigInt(live.quotaAmount)) };
}
