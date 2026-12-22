import { memberRequest } from "./member-request.mts";
import assert from "node:assert/strict";
import test from "node:test";
import { GET, POST } from "../src/app/api/schedules/route.ts";
import { PUT as edit } from "../src/app/api/schedules/[id]/route.ts";
import { PUT as answer } from "../src/app/api/schedules/[id]/responses/route.ts";
import { GET as inbox, PUT as read } from "../src/app/api/schedule-notifications/route.ts";
import { GET as directory } from "../src/app/api/members/route.ts";
import type { TaskMember } from "../src/types/task.ts";
import type { Schedule, ScheduleInput, ScheduleNotification } from "../src/types/schedule.ts";

const dates = ["2028-02-28T19:00", "2028-02-29T13:00"];
const base: ScheduleInput = { title: "スタジオ候補", type: "studio", status: "tentative", candidates: dates, decidedDate: null, fields: [{ label: "場所", value: "駅前" }] };

function request(method: string, body: unknown) {
  return memberRequest("http://localhost/api/schedules", { method, body: JSON.stringify(body) });
}

async function notifications(memberId: string) {
  const response = await inbox(memberRequest(`http://localhost/api/schedule-notifications?memberId=${memberId}`));
  assert.equal(response.status, 200);
  return ((await response.json()) as { notifications: ScheduleNotification[] }).notifications;
}

test("3種類と2状態、任意項目、確定日時を検証する", async () => {
  for (const input of [
    { ...base, type: "meeting" }, { ...base, status: "done" }, { ...base, status: "confirmed" },
    { ...base, candidates: ["2027-02-29T13:00"] }, { ...base, candidates: [dates[0], dates[0]] },
    { ...base, fields: [{ label: " ", value: "会場" }] },
  ]) assert.equal((await POST(request("POST", input))).status, 400);
  for (const type of ["studio", "live", "party"] as const) {
    const response = await POST(request("POST", { ...base, type, status: "confirmed", decidedDate: dates[1] }));
    assert.equal(response.status, 201);
    const { schedule } = (await response.json()) as { schedule: Schedule };
    assert.equal(schedule.type, type);
    assert.equal(schedule.decidedDate, dates[1]);
    assert.deepEqual(schedule.fields, base.fields);
    const body = (await (await GET(memberRequest())).json()) as { schedules: Schedule[] };
    assert.ok(body.schedules.some(({ id }) => id === schedule.id));
  }
});

test("全員が全候補に回答した時だけ通知し、重複を防いでメンバー別に既読を管理する", async () => {
  const created = await POST(request("POST", base));
  assert.equal(created.status, 201);
  const { schedule: { id } } = (await created.json()) as { schedule: Schedule };
  const params = { params: Promise.resolve({ id }) };
  const { members: mockMembers } = await (await directory(memberRequest())).json() as { members: TaskMember[] };
  const first = mockMembers[0].uid;
  const reply = (memberId: string) => answer(request("PUT", { memberId, votes: { [dates[0]]: "○", [dates[1]]: "×" }, comment: "夜のみ可" }), params);
  assert.equal((await answer(request("PUT", { memberId: first, votes: { [dates[0]]: "○" } }), params)).status, 400);
  for (const member of mockMembers.slice(0, -1)) assert.equal((await reply(member.uid)).status, 200);
  assert.equal((await notifications(first)).some((item) => item.scheduleId === id), false);

  const last = mockMembers.at(-1)!.uid;
  const replies = await Promise.all([reply(last), reply(last)]);
  assert.ok(replies.every((response) => response.status === 200));
  const items = (await notifications(first)).filter((item) => item.scheduleId === id);
  assert.equal(items.length, 1);
  assert.equal(items[0].read, false);
  assert.equal((await read(request("PUT", { memberId: first, ids: [items[0].id] }))).status, 200);
  assert.equal((await notifications(first)).find((item) => item.id === items[0].id)?.read, true);
  assert.equal((await notifications(last)).find((item) => item.id === items[0].id)?.read, false);

  const updated = await edit(request("PUT", { ...base, candidates: [dates[0], "2028-03-01T19:00"] }), params);
  assert.equal(updated.status, 200);
  const { schedule } = (await updated.json()) as { schedule: Schedule };
  assert.deepEqual(schedule.responses[first].votes, { [dates[0]]: "○" });
  assert.equal((await notifications(first)).filter((item) => item.scheduleId === id).length, 1);
});
