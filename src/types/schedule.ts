export const SCHEDULE_TYPES = { studio: "スタジオ", live: "ライブ", party: "飲み会" } as const;
export const SCHEDULE_STATUSES = { tentative: "仮押さえ", confirmed: "確定" } as const;
export const SCHEDULE_VOTES = ["○", "△", "×"] as const;
export const MAX_CANDIDATES = 10;
export const MAX_SCHEDULE_FIELDS = 10;

export type ScheduleType = keyof typeof SCHEDULE_TYPES;
export type ScheduleStatus = keyof typeof SCHEDULE_STATUSES;
export type ScheduleVote = (typeof SCHEDULE_VOTES)[number];
export type ScheduleField = { label: string; value: string };

export type ScheduleInput = {
  title: string;
  type: ScheduleType;
  status: ScheduleStatus;
  candidates: string[];
  decidedDate: string | null;
  fields: ScheduleField[];
};

export type ScheduleResponse = { votes: Record<string, ScheduleVote>; comment: string };
export type Schedule = ScheduleInput & { id: string; responses: Record<string, ScheduleResponse> };
export type ScheduleWithLive = Schedule & { liveId: string | null };
export type ScheduleNotification = { id: string; scheduleId: string; title: string; createdAt: string; read: boolean };

export function hasAnswered(candidates: string[], response: ScheduleResponse | undefined) {
  return response !== undefined && candidates.every((candidate) => Boolean(response.votes[candidate]));
}
