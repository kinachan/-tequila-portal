export const TASK_STATUSES = ["todo", "doing", "done"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];
export const ALL_MEMBERS = "all";
export const TASK_CATEGORIES = { music: "楽曲", planning: "企画", schedule: "スケジュール", other: "その他" } as const;
export type TaskCategory = keyof typeof TASK_CATEGORIES;

export function taskCategory(value: unknown) {
  return (Object.keys(TASK_CATEGORIES) as TaskCategory[]).find((category) => category === value || TASK_CATEGORIES[category] === value);
}

export type TaskInput = {
  title: string;
  assigneeId: string | null;
  dueDate: string | null;
  status: TaskStatus;
  notes: string;
  category?: TaskCategory;
  audioUrl?: string | null;
};

export type TaskNote = { id: string; text: string; createdAt: string };
export type Task = TaskInput & { id: string; checkedBy?: string[]; archived?: true; noteEntries?: TaskNote[] };

export type TaskMember = {
  uid: string;
  displayName: string;
  part: string;
  email: string;
  disabled?: boolean;
  disabledAt?: string;
};

export type MemberProfile = Pick<TaskMember, "displayName" | "part" | "email">;

export type MemberNameRecord = Pick<TaskMember, "uid" | "displayName">;
export type MemberReference = MemberNameRecord & { part?: string; disabled?: boolean; archived?: true };
export type MemberDirectory = { members: TaskMember[]; formerMembers: MemberReference[] };

export function memberLabel(member: MemberReference) {
  return member.displayName + (member.archived ? "（削除済み）" : member.disabled ? "（無効）" : "");
}

export type TaskList = { tasks: Task[]; members: MemberReference[] };
