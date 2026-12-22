import { memberRequest } from "./member-request.mts";
import assert from "node:assert/strict";
import test from "node:test";
import { POST as addLive } from "../src/app/api/lives/route.ts";
import { GET as getLive, PUT as editLive } from "../src/app/api/lives/[id]/route.ts";
import { GET as getSchedules, POST as addSchedule } from "../src/app/api/schedules/route.ts";
import { PUT as editSchedule } from "../src/app/api/schedules/[id]/route.ts";
import type { Live, LiveInput } from "../src/types/live.ts";
import type { ScheduleInput, ScheduleWithLive } from "../src/types/schedule.ts";

function request(method: string, body: unknown) {
  return memberRequest("http://localhost/api/lives", { method, body: JSON.stringify(body) });
}

const event: ScheduleInput = { title: "冬のライブ", type: "live", status: "tentative", candidates: ["2027-01-02T19:00", "2027-01-03T17:00"], decidedDate: null, fields: [] };
const input: LiveInput = { title: "冬のライブ", date: null, venue: "ライブハウス", openTime: "16:30", startTime: "17:00", coPerformers: ["バンドB"], slotMinutes: 25, setlist: ["3番目の曲名", "1番目の曲名"], memo: "集合は16時", scheduleId: null };

test("日程調整からライブ詳細と演奏順を取得し、確定日の変更を反映する", async () => {
  const createdSchedule = await addSchedule(request("POST", event));
  assert.equal(createdSchedule.status, 201);
  const { schedule } = (await createdSchedule.json()) as { schedule: ScheduleWithLive };
  const scheduleParams = { params: Promise.resolve({ id: schedule.id }) };
  const created = await addLive(request("POST", { ...input, scheduleId: schedule.id }));
  assert.equal(created.status, 201);
  const { live } = (await created.json()) as { live: Live };
  const liveParams = { params: Promise.resolve({ id: live.id }) };
  assert.equal(live.displayDate, null);
  assert.equal(live.schedule?.id, schedule.id);
  assert.deepEqual(live.setlist, input.setlist);
  assert.equal((await addLive(request("POST", { ...input, scheduleId: schedule.id }))).status, 409);
  assert.equal((await editSchedule(request("PUT", { ...event, type: "party" }), scheduleParams)).status, 409);

  const scheduleList = (await (await getSchedules(memberRequest())).json()) as { schedules: ScheduleWithLive[] };
  assert.equal(scheduleList.schedules.find((item) => item.id === schedule.id)?.liveId, live.id);
  for (const decidedDate of event.candidates) {
    const updated = await editSchedule(request("PUT", { ...event, status: "confirmed", decidedDate }), scheduleParams);
    assert.equal(updated.status, 200);
    const details = (await (await getLive(memberRequest("http://localhost/api/lives"), liveParams)).json()) as { live: Live };
    assert.equal(details.live.displayDate, decidedDate.slice(0, 10));
    assert.equal(details.live.openTime, input.openTime);
    assert.deepEqual(details.live.setlist, input.setlist);
  }

  const detached = await editLive(request("PUT", { ...input, date: "2027-01-09" }), liveParams);
  assert.equal(detached.status, 200);
  assert.equal((await detached.json()).live.displayDate, "2027-01-09");
  assert.equal((await editSchedule(request("PUT", { ...event, type: "party" }), scheduleParams)).status, 200);
});

test("存在しない予定やライブ以外の予定と紐づけられない", async () => {
  for (const scheduleId of ["missing", "mock-rehearsal"]) {
    assert.equal((await addLive(request("POST", { ...input, scheduleId }))).status, 400);
  }
});
