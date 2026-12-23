import { todayInJst } from '../task-dates.ts';
import { ALL_MEMBERS, type Task, type TaskMember } from '../../types/task.ts';
import type { Schedule } from '../../types/schedule.ts';
import type { Song } from '../../types/song.ts';
import type { CollectionName, Collections } from '../../types/firebase.ts';

const members: TaskMember[] = [
  { uid: "aki", displayName: "アキ", part: "Vo", email: "aki@example.test" },
  { uid: "ren", displayName: "レン", part: "Gt", email: "ren@example.test" },
  { uid: "yui", displayName: "ユイ", part: "Ba", email: "yui@example.test" },
  { uid: "kai", displayName: "カイ", part: "Dr", email: "kai@example.test" },
  { uid: "haru", displayName: "ハル", part: "Key", email: "haru@example.test" },
];

function seededTasks() {
  const today = Date.parse(`${todayInJst()}T00:00:00Z`);
  const daysFromToday = (days: number) => new Date(today + days * 86_400_000).toISOString().slice(0, 10);
  const initialTasks: [string, Task][] = [
    ["setlist", { id: "setlist", title: "次回ライブのセットリストを決める", category: "music", assigneeId: "aki", dueDate: daysFromToday(2), status: "doing", notes: "曲順と MC のタイミングを確認する。" }],
    ["studio", { id: "studio", title: "スタジオの空き枠を確認する", category: "schedule", assigneeId: "ren", dueDate: daysFromToday(4), status: "todo", notes: "土日の午後を中心に候補を探す。" }],
    ["gear", { id: "gear", title: "当日の持ち込み機材をまとめる", assigneeId: ALL_MEMBERS, dueDate: daysFromToday(7), status: "todo", notes: "各自の持ち込み機材を確認する。", checkedBy: [] }],
    ["poster", { id: "poster", title: "ライブ告知用の画像を確認する", category: "planning", assigneeId: "yui", dueDate: daysFromToday(9), status: "done", notes: "会場名と開演時刻を確認済み。" }],
    ["audio", { id: "audio", title: "リハーサルの音源を共有する", category: "music", assigneeId: "haru", dueDate: null, status: "doing", notes: "パート別に確認できるよう整理する。" }],
  ];
  return new Map(initialTasks.reverse());
}

function seededSchedules() {
  const today = Date.parse(`${todayInJst()}T00:00:00Z`);
  const date = (days: number) => new Date(today + days * 86_400_000).toISOString().slice(0, 10);
  const rehearsalDates = [`${date(6)}T18:00`, `${date(7)}T14:00`];
  const liveDate = `${date(21)}T17:30`;
  const samples: Schedule[] = [
    { id: "mock-rehearsal", title: "次回のバンド練習", type: "studio", status: "tentative", candidates: rehearsalDates, decidedDate: null,
      fields: [{ label: "場所", value: "駅前スタジオ" }], responses: { aki: { votes: { [rehearsalDates[0]]: "○", [rehearsalDates[1]]: "△" }, comment: "" } } },
    { id: "mock-live", title: "週末のライブ", type: "live", status: "confirmed", candidates: [liveDate], decidedDate: liveDate,
      fields: [{ label: "集合場所", value: "会場入口" }], responses: {} },
  ];
  return new Map(samples.map((event) => [event.id, event]));
}

const sampleLive: Collections['lives'] = {
  id: "weekend-live", title: "週末のライブ", date: null, venue: "駅前ライブハウス", openTime: "17:00", startTime: "17:30",
  coPerformers: ["Blue Circuit"], slotMinutes: 25, setlist: ["夜明け前", "帰り道", "ラストシーン"],
  memo: "終演後はステージ脇で機材をまとめる。", scheduleId: "mock-live",
};

const sample: Song = {
  id: "dawn", title: "夜明け前", bpm: 118, key: "D minor",
  partNotes: { Vo: "Aメロは抑えめ。サビの入りでコーラスを合わせる。", Gt: "間奏の最後で音量を落とす。", Dr: "2番の頭はハイハットでカウント。" },
  links: [],
};

function documents<N extends CollectionName>(records: Iterable<[string, Collections[N]]>) {
  return new Map(Array.from(records, ([id, value], position) => [id, { id, value, position }]));
}

export function seedFirestore() {
  return {
    users: documents<'users'>(members.map((member) => [member.uid, member])),
    tasks: documents<'tasks'>(seededTasks()),
    schedules: documents<'schedules'>(seededSchedules()),
    lives: documents<'lives'>([[sampleLive.id, sampleLive]]),
    songs: documents<'songs'>([[sample.id, sample]]),
  };
}
