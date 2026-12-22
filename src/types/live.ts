import type { ScheduleStatus } from "./schedule.ts";
import type { MemberReference } from "./task.ts";

export type MemberAttendance = { isAttending: boolean; isPaid: boolean };
export type LiveAfterParty = {
  enabled: boolean;
  feePerPerson: number | null;
  guestFeePerPerson?: number | null;
  members: Record<string, MemberAttendance>;
  memo: string;
};

export type LiveInput = {
  title: string;
  date: string | null;
  venue: string;
  openTime: string | null;
  startTime: string | null;
  coPerformers: string[];
  slotMinutes: number | null;
  setlist: string[];
  memo: string;
  scheduleId: string | null;
  afterParty?: LiveAfterParty;
  ticketPrice?: number | null;
  quotaAmount?: number | null;
};

export type LiveSchedule = {
  id: string;
  title: string;
  status: ScheduleStatus;
  decidedDate: string | null;
  liveId: string | null;
};

export type Live = LiveInput & { id: string; schedule: LiveSchedule | null; displayDate: string | null };
export type LiveList = { lives: Live[]; schedules: LiveSchedule[]; members: MemberReference[] };
