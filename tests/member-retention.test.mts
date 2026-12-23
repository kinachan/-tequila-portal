import assert from "node:assert/strict";
import test from "node:test";
import { GET as directory, POST as addMember } from "../src/app/api/members/route.ts";
import { DELETE as deleteMember, PATCH as updateMember } from "../src/app/api/members/[id]/route.ts";
import { GET as listTasks, POST as addTask } from "../src/app/api/tasks/route.ts";
import { GET as listSchedules, POST as addSchedule } from "../src/app/api/schedules/route.ts";
import { PUT as vote } from "../src/app/api/schedules/[id]/responses/route.ts";
import { POST as addLive } from "../src/app/api/lives/route.ts";
import { PUT as editLive } from "../src/app/api/lives/[id]/route.ts";
import { GET as listTickets, POST as addTicket } from "../src/app/api/lives/[id]/tickets/route.ts";
import { MockAuth, mockFirestore } from "../src/lib/firebase/mock.ts";
import { seedFirestore } from "../src/lib/firebase/seed.ts";
import type { MemberDirectory, TaskList, TaskMember } from "../src/types/task.ts";

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

async function request(method = "GET", body?: object) {
  return new Request("http://localhost", {
    method,
    headers: { Authorization: `Bearer ${await new MockAuth().issueToken()}` },
    body: body && JSON.stringify(body),
  });
}

async function members(): Promise<MemberDirectory> {
  const response = await directory(await request());
  assert.equal(response.status, 200);
  return response.json();
}

async function createMember(displayName: string, email: string): Promise<TaskMember> {
  const response = await addMember(await request("POST", { displayName, part: "Gt", email }));
  assert.equal(response.status, 201);
  return (await response.json()).member;
}

test("半年経過後の明示的な削除だけを受け付け、担当・回答・出欠・支払・紹介者の履歴を残す", async ({ mock }) => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-08-31T12:15:00+09:00") });
  const { uid, displayName } = await createMember("過去のメンバー", "retention@example.test");
  const task = await addTask(await request("POST", { title: "担当履歴", assigneeId: uid }));
  assert.equal(task.status, 201);
  const candidate = "2026-10-01T18:00";
  const scheduled = await addSchedule(await request("POST", { title: "回答履歴", type: "studio", status: "tentative", candidates: [candidate] }));
  assert.equal(scheduled.status, 201);
  const { schedule } = await scheduled.json();
  const answer = { votes: { [candidate]: "○" }, comment: "出席" };
  assert.equal((await vote(await request("PUT", { memberId: uid, ...answer }), ctx(schedule.id))).status, 200);
  const attendance = { isAttending: true, isPaid: true };
  const afterParty = { enabled: true, feePerPerson: 2000, members: { [uid]: attendance } };
  const booked = await addLive(await request("POST", { title: "出演履歴", afterParty }));
  assert.equal(booked.status, 201);
  const { live } = await booked.json();
  assert.equal((await addTicket(await request("POST", { reading: "たなか", quantity: 1, invitedBy: uid }), ctx(live.id))).status, 201);

  const disabled = await updateMember(await request("PATCH", { disabled: true, disabledAt: "2000-01-01T00:00:00.000Z" }), ctx(uid));
  assert.equal(disabled.status, 200);
  const { member } = await disabled.json();
  assert.equal(member.disabledAt, "2026-08-31T03:15:00.000Z");
  assert.equal(member.purgeAfter, undefined);

  const remove = async () => deleteMember(await request("DELETE"), ctx(uid));
  mock.timers.setTime(Date.parse("2027-02-28T12:14:59+09:00"));
  assert.ok((await members()).members.some((item) => item.uid === uid));
  assert.equal((await remove()).status, 409);
  mock.timers.setTime(Date.parse("2027-02-28T12:15:00+09:00"));
  assert.ok((await members()).members.some((item) => item.uid === uid));
  assert.equal((await deleteMember(new Request("http://localhost", { method: "DELETE" }), ctx(uid))).status, 401);
  const deletions = await Promise.all([remove(), remove()]);
  assert.deepEqual(deletions.map((response) => response.status).sort(), [204, 404]);
  const { members: current, formerMembers } = await members();
  assert.ok(!current.some((item) => item.uid === uid));
  assert.deepEqual(formerMembers.find((item) => item.uid === uid), { uid, displayName, disabled: true, archived: true });
  assert.equal((await updateMember(await request("PATCH", { disabled: false }), ctx(uid))).status, 404);

  const response: TaskList = await (await listTasks(await request())).json();
  assert.ok(response.tasks.some((item) => item.assigneeId === uid));
  assert.equal(response.members.find((item) => item.uid === uid)?.displayName, displayName);
  assert.equal((await addTask(await request("POST", { title: "削除済みメンバーへの新規割当", assigneeId: uid }))).status, 400);
  const plans = (await (await listSchedules(await request())).json()).schedules;
  assert.deepEqual(plans.find((item: { id: string }) => item.id === schedule.id).responses[uid], answer);
  const tickets = await (await listTickets(await request(), ctx(live.id))).json();
  assert.equal(tickets.tickets[0].invitedBy, uid);
  assert.equal(tickets.members.find((item: { uid: string }) => item.uid === uid).displayName, displayName);
  assert.deepEqual(tickets.live.afterParty.members[uid], attendance);
  const modified = await editLive(await request("PUT", { title: live.title, afterParty: { ...afterParty, members: {} } }), ctx(live.id));
  assert.equal(modified.status, 200);
  assert.deepEqual((await modified.json()).live.afterParty.members[uid], attendance);
});

test("再有効化で期限を解除し、既存プロフィールの旧TTLフィールドを除去する", async ({ mock }) => {
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-03-01T00:00:00Z") });
  const { uid } = await createMember("再有効化するメンバー", "reactivation@example.test");
  const patch = async (disabled: boolean) => updateMember(await request("PATCH", { disabled }), ctx(uid));
  assert.equal((await patch(true)).status, 200);
  const restored = await patch(false);
  assert.equal(restored.status, 200);
  assert.equal((await restored.json()).member.disabledAt, undefined);

  const legacy = { uid: "legacy-disabled", displayName: "移行前のメンバー", part: "Dr", email: "legacy@example.test", disabled: true, purgeAfter: "2026-02-01T00:00:00.000Z" };
  await mockFirestore(seedFirestore).runTransaction(async (tx) => tx.set("users", { id: legacy.uid, value: legacy, position: 99 }));
  const { members: initial } = await members();
  const migrated = initial.find((item) => item.uid === legacy.uid);
  assert.equal(migrated?.disabledAt, "2026-03-01T00:00:00.000Z");
  assert.ok(migrated && !Object.hasOwn(migrated, "purgeAfter"));
  assert.equal((await deleteMember(await request("DELETE"), ctx(legacy.uid))).status, 409);
  mock.timers.setTime(Date.parse("2026-10-01T00:00:00Z"));
  assert.equal((await deleteMember(await request("DELETE"), ctx(uid))).status, 409);
  assert.ok((await members()).members.some((item) => item.uid === legacy.uid));
  assert.equal((await deleteMember(await request("DELETE"), ctx(legacy.uid))).status, 204);
  const { members: current, formerMembers } = await members();
  assert.ok(current.some((item) => item.uid === uid && !item.disabled));
  assert.ok(!current.some((item) => item.uid === legacy.uid));
  assert.ok(formerMembers.some((item) => item.uid === legacy.uid && item.displayName === legacy.displayName));
  assert.ok(!formerMembers.some((item) => item.uid === uid));
});
