import { memberRequest } from "./member-request.mts";
import assert from "node:assert/strict";
import test from "node:test";
import { GET as directory, POST as addMember } from "../src/app/api/members/route.ts";
import { DELETE as deleteMember, PATCH as editMember } from "../src/app/api/members/[id]/route.ts";
import { GET as tasks, POST as addTask } from "../src/app/api/tasks/route.ts";
import { PATCH as editTask } from "../src/app/api/tasks/[id]/route.ts";
import { PUT as checkTask } from "../src/app/api/tasks/[id]/checks/route.ts";
import { GET as schedules, POST as addSchedule } from "../src/app/api/schedules/route.ts";
import { PUT as vote } from "../src/app/api/schedules/[id]/responses/route.ts";
import { GET as notifications } from "../src/app/api/schedule-notifications/route.ts";
import { POST as addLive } from "../src/app/api/lives/route.ts";
import { GET as liveDetail, PATCH as markMemberPaid, PUT as editLive } from "../src/app/api/lives/[id]/route.ts";
import { canAccessWorkspace } from "../src/lib/firebase/membership.ts";
import { MockAuth, MockFirestore, mockFirestore } from "../src/lib/firebase/mock.ts";
import { seedFirestore } from "../src/lib/firebase/seed.ts";
import { registerMember } from "../src/lib/members.ts";
import type { TaskMember } from "../src/types/task.ts";

const url = "http://localhost";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const date = "2027-02-10T18:00";
const plan = { title: "名簿テスト", type: "studio", status: "tentative", candidates: [date], decidedDate: null, fields: [] };

function write(method: string, body: unknown) {
  return memberRequest(url, { method, body: JSON.stringify(body) });
}

test("登録したメールアドレスのAuth UIDでメンバーとログイン許可を保存し、再送で重複しない", async () => {
  const profile = { displayName: "登録テスト", part: "Vo", email: "  VO@example.test ", uid: "client-uid" };
  for (const email of [undefined, null, 123, "", "   ", "invalid-email", "a..b@example.test", "a@-example.test", "a@localhost", "a@ex ample.test", "a".repeat(65) + "@example.test"]) {
    assert.equal((await addMember(write("POST", { ...profile, email }))).status, 400);
  }

  const results = await Promise.all([addMember(write("POST", profile)), addMember(write("POST", profile))]);
  assert.deepEqual(results.map((response) => response.status).sort(), [200, 201]);
  const expected = await new MockAuth().findOrCreateUser("vo@example.test");
  assert.notEqual(expected.uid, profile.uid);
  for (const response of results) {
    assert.deepEqual((await response.json()).member, {
      uid: expected.uid, displayName: profile.displayName, part: profile.part, email: "vo@example.test", disabled: false,
    });
  }
  const db = mockFirestore(seedFirestore);
  assert.equal(await db.runTransaction((transaction) => canAccessWorkspace(transaction, expected.uid)), true);
  const { members } = await (await directory(memberRequest())).json();
  assert.equal(members.filter((entry: TaskMember) => entry.email === "vo@example.test").length, 1);
});

test("登録を実行したメンバーの権限をAuth作成前とFirestore保存前に確認する", async () => {
  const db = new MockFirestore();
  const callerUid = "caller";
  const identity = { mode: "firebase", uid: callerUid } as const;
  const profile = { displayName: "登録先", part: "Vo", email: "target@example.test" };
  let calls = 0;
  const account = { uid: "firebase-assigned-uid", disabled: false };
  class TestAuth extends MockAuth {
    async findOrCreateUser(email: string) {
      assert.equal(email, profile.email);
      calls++;
      if (calls === 1) await saveCaller(true);
      return account;
    }
  }
  const auth = new TestAuth();
  const register = () => registerMember(write("POST", profile), { auth, db, identity });
  const saveCaller = (disabled: boolean) => db.runTransaction(async (transaction) => {
    transaction.set("users", { id: callerUid, position: 0, value: { uid: callerUid, displayName: "申請者", part: "Gt", email: "caller@example.test", disabled } });
    transaction.allowMember(callerUid);
  });

  assert.equal((await register()).status, 403);
  assert.equal(calls, 0);
  await saveCaller(false);
  assert.equal((await register()).status, 403);
  assert.equal(calls, 1);
  assert.equal(await db.runTransaction((transaction) => transaction.get("memberAllowlist", account.uid)), false);
  assert.equal(await db.runTransaction((transaction) => transaction.hasEnabledMember(account.uid)), false);

  await saveCaller(false);
  const retried = await register();
  assert.equal(retried.status, 201);
  assert.equal((await retried.json()).member.uid, account.uid);
  assert.equal(await db.runTransaction((transaction) => canAccessWorkspace(transaction, account.uid)), true);
});

test("名簿の編集と無効化が各機能に反映され、既存の担当・回答・出欠を保持する", async () => {
  const created = await addMember(write("POST", { displayName: "  新メンバー  ", part: "Sax", email: " sax@example.test " }));
  assert.equal(created.status, 201);
  const { member } = (await created.json()) as { member: TaskMember };
  assert.equal(member.displayName, "新メンバー");
  for (const email of [null, "", "malformed", "other@example.test"]) {
    assert.equal((await editMember(write("PATCH", { email }), ctx(member.uid))).status, 400);
  }
  const edited = await editMember(write("PATCH", { displayName: "サックス担当", part: "Alto Sax" }), ctx(member.uid));
  assert.equal(edited.status, 200);
  assert.deepEqual((await edited.json()).member, { ...member, displayName: "サックス担当", part: "Alto Sax", disabled: false });
  assert.equal((await addMember(write("POST", { displayName: "   ", part: "Dr" }))).status, 400);

  const taskResponse = await addTask(write("POST", { title: "音源確認", assigneeId: member.uid }));
  assert.equal(taskResponse.status, 201);
  const { task } = await taskResponse.json();
  const { schedule } = await (await addSchedule(write("POST", plan))).json();
  const answer = { memberId: member.uid, votes: { [date]: "○" }, comment: "参加できます" };
  assert.equal((await vote(write("PUT", answer), ctx(schedule.id))).status, 200);
  const afterParty = { enabled: true, feePerPerson: 2500, guestFeePerPerson: 4000, members: { [member.uid]: { isAttending: true, isPaid: true } }, memo: "" };
  const liveResponse = await addLive(write("POST", { title: "記録のあるライブ", afterParty }));
  assert.equal(liveResponse.status, 201);
  const { live } = await liveResponse.json();

  assert.equal((await editMember(write("PATCH", { disabled: true }), ctx(member.uid))).status, 200);
  assert.equal((await deleteMember(memberRequest(url, { method: "DELETE" }), ctx(member.uid))).status, 409);
  assert.equal((await (await directory(memberRequest())).json()).members.find((item: TaskMember) => item.uid === member.uid).disabled, true);
  assert.equal((await addTask(write("POST", { title: "新規割当の確認", assigneeId: member.uid }))).status, 400);
  const renamedTask = await editTask(write("PATCH", { title: "既存タスクを編集" }), ctx(task.id));
  assert.equal(renamedTask.status, 200);
  assert.equal((await renamedTask.json()).task.assigneeId, member.uid);
  assert.equal((await vote(write("PUT", answer), ctx(schedule.id))).status, 400);
  const record = (await (await schedules(memberRequest())).json()).schedules.find((item: { id: string }) => item.id === schedule.id);
  assert.deepEqual(record.responses[member.uid], { votes: answer.votes, comment: answer.comment });
  assert.equal((await markMemberPaid(write("PATCH", { memberId: member.uid, isPaid: false }), ctx(live.id))).status, 409);
  assert.equal((await addLive(write("POST", { title: "無効な名簿の追加", afterParty }))).status, 409);
  assert.equal((await editLive(write("PUT", { title: live.title, afterParty: { ...afterParty, members: {} } }), ctx(live.id))).status, 200);
  const history = await (await liveDetail(memberRequest(url), ctx(live.id))).json();
  assert.deepEqual(history.live.afterParty.members[member.uid], afterParty.members[member.uid]);
  assert.equal(history.members.find((item: TaskMember) => item.uid === member.uid).disabled, true);
  assert.equal((await editMember(write("PATCH", { disabled: false }), ctx(member.uid))).status, 200);
  assert.equal((await addTask(write("POST", { title: "再有効化後の割当", assigneeId: member.uid }))).status, 201);
});

test("履歴がない場合も有効なメンバーの削除を拒否する", async () => {
  const created = await addMember(write("POST", { displayName: "誤登録", part: "Dr", email: "dr@example.test" }));
  assert.equal(created.status, 201);
  const { member } = await created.json();
  const remove = () => deleteMember(memberRequest(url, { method: "DELETE" }), ctx(member.uid));
  assert.equal((await remove()).status, 409);
  const { members } = await (await directory(memberRequest())).json();
  assert.equal(members.some((item: TaskMember) => item.uid === member.uid), true);
  assert.equal((await addTask(write("POST", { title: "新規割当", assigneeId: member.uid }))).status, 201);
});

test("全員チェック・回答の完了判定は有効なメンバーだけで行う", async () => {
  const { member: departing } = await (await addMember(write("POST", { displayName: "脱退予定", part: "Ba", email: "ba@example.test" }))).json();
  const members = ((await (await directory(memberRequest())).json()).members as TaskMember[]).filter((item) => !item.disabled && item.uid !== departing.uid);
  const { task } = await (await addTask(write("POST", { title: "全員確認", assigneeId: "all" }))).json();
  const { schedule } = await (await addSchedule(write("POST", plan))).json();
  for (const { uid } of members) {
    assert.equal((await checkTask(write("PUT", { memberId: uid, checked: true }), ctx(task.id))).status, 200);
    assert.equal((await vote(write("PUT", { memberId: uid, votes: { [date]: "○" } }), ctx(schedule.id))).status, 200);
  }
  const listed = async () => (await (await tasks(memberRequest())).json()).tasks.some((item: { id: string }) => item.id === task.id);
  const inbox = async () => (await (await notifications(memberRequest(`${url}/?memberId=${members[0].uid}`))).json()).notifications.filter((item: { scheduleId: string }) => item.scheduleId === schedule.id).length;
  assert.equal(await listed(), true);
  assert.equal(await inbox(), 0);
  assert.equal((await editMember(write("PATCH", { disabled: true }), ctx(departing.uid))).status, 200);
  assert.equal(await listed(), false);
  assert.equal(await inbox(), 1);
  assert.equal((await checkTask(write("PUT", { memberId: departing.uid, checked: true }), ctx(task.id))).status, 400);
});
