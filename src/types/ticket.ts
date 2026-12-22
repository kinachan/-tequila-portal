import type { Live } from "./live.ts";
import type { MemberReference } from "./task.ts";

export const TICKET_STATUSES = { reserved: "未精算", paid: "精算済み", cancelled: "キャンセル" } as const;
export type TicketStatus = keyof typeof TICKET_STATUSES;

export type TicketRequest = { reading: string; quantity: number };
export type AfterParty = {
  isAttending: boolean;
  count: number;
  fee: number | null;
  isPaid: boolean;
  memo?: string;
};

export type TicketInput = TicketRequest & {
  invitedBy: string | null;
  status: TicketStatus;
  isCollected: boolean;
  isAttended?: boolean;
  memo: string;
  afterParty?: AfterParty | null;
};

export type Ticket = TicketInput & { id: string };
export type TicketBook = { live: Pick<Live, "title" | "displayDate" | "afterParty" | "ticketPrice" | "quotaAmount">; tickets: Ticket[]; members: MemberReference[] };
export type TicketFinance = { expected: string | null; paid: string | null; net: string | null };
