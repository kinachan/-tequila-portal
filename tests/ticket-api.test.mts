import { memberRequest } from "./member-request.mts";
import assert from "node:assert/strict";
import test from "node:test";
import { POST as createLive } from "../src/app/api/lives/route.ts";
import { GET as readLive, PATCH as setMemberPaid, PUT as updateLive } from "../src/app/api/lives/[id]/route.ts";
import { GET as listTickets, POST as register } from "../src/app/api/lives/[id]/tickets/route.ts";
import { GET as reservationLink } from "../src/app/api/lives/[id]/tickets/link/route.ts";
import { PATCH as edit } from "../src/app/api/lives/[id]/tickets/[ticketId]/route.ts";
import { GET as retiredRead, POST as retiredPost } from "../src/app/api/reservations/[token]/route.ts";
import type { LiveAfterParty } from "../src/types/live.ts";
import type { TicketBook } from "../src/types/ticket.ts";

const url = "http://localhost";
const read = memberRequest(url);
const liveContext = (id: string) => ({ params: Promise.resolve({ id }) });
const ticketContext = (id: string, ticketId: string) => ({ params: Promise.resolve({ id, ticketId }) });
const party: LiveAfterParty = {
  enabled: true, feePerPerson: 1500, memo: "駅前に集合",
  members: { aki: { isAttending: true, isPaid: true }, ren: { isAttending: false, isPaid: false } },
};

function write(method: string, body: unknown) {
  return memberRequest(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function makeLive(title: string, afterParty?: LiveAfterParty) {
  const response = await createLive(write("POST", { title, date: "2027-03-14", afterParty }));
  assert.equal(response.status, 201);
  return (await response.json()).live.id as string;
}

async function ticketBook(id: string) {
  const response = await listTickets(read, liveContext(id));
  assert.equal(response.status, 200);
  return (await response.json()) as TicketBook;
}

function add(id: string, reading: string, quantity = 1) {
  return register(write("POST", { reading, quantity }), liveContext(id));
}

test("メンバーが取り置きと内部メモを直接登録し、以前の受付リンクからは申し込めない", async () => {
  const id = await makeLive("メンバー受付テスト公演");
  const existing = await reservationLink(read, liveContext(id));
  assert.equal(existing.status, 200);
  assert.deepEqual(await existing.json(), { path: null });
  const old = { params: Promise.resolve({ token: "legacy-link" }) };
  const browserHeaders = { Origin: url, "Sec-Fetch-Site": "same-origin", "X-Tequila-Reservation": "1" };
  assert.equal((await retiredRead(new Request(url, { headers: browserHeaders }), old)).status, 410);
  assert.equal((await retiredPost(new Request(url, { method: "POST", headers: browserHeaders }), old)).status, 410);

  const response = await register(write("POST", { reading: "タナカ　ハナコ", quantity: 2, invitedBy: "aki", memo: "受付でアキに連絡" }), liveContext(id));
  assert.equal(response.status, 201);
  const { tickets } = await ticketBook(id);
  assert.equal(tickets.length, 1);
  assert.deepEqual(tickets[0], { id: tickets[0].id, reading: "たなかはなこ", quantity: 2, invitedBy: "aki", memo: "受付でアキに連絡", isCollected: false, status: "reserved" });
  assert.equal((await add(id, "田中 花子")).status, 400);
  assert.equal((await add(id, "たなかじろう", 0)).status, 400);
});

test("同じ公演の同じよみかたは同時登録・表記違いでも重複せず、別公演なら登録できる", async () => {
  const first = await makeLive("昼公演");
  const second = await makeLive("夜公演");
  const replies = await Promise.all(["やまだ たろう", "ﾔﾏﾀﾞ・ﾀﾛｳ", "ヤマダタロウ"].map((reading) => add(first, reading, 2)));
  assert.deepEqual(replies.map((response) => response.status).sort(), [201, 409, 409]);
  assert.equal((await add(second, "ヤマダタロウ")).status, 201);
  assert.deepEqual((await ticketBook(first)).tickets.map(({ reading }) => reading), ["やまだたろう"]);
});

test("予約を更新しても同じ公演内で重複せず、キャンセル済みの予約は一覧に保持される", async () => {
  const id = await makeLive("予約編集テスト公演");
  for (const reading of ["きむらはなこ", "いとうじろう"]) assert.equal((await add(id, reading)).status, 201);
  const original = (await ticketBook(id)).tickets.find(({ reading }) => reading === "きむらはなこ")!;
  const ctx = ticketContext(id, original.id);
  assert.equal((await edit(write("PATCH", { reading: "イトウ　ジロウ" }), ctx)).status, 409);
  const updated = await edit(write("PATCH", { status: "paid", isCollected: true, quantity: 3 }), ctx);
  assert.equal(updated.status, 200);
  assert.deepEqual((await updated.json()).ticket, { ...original, status: "paid", isCollected: true, quantity: 3 });
  assert.equal((await edit(write("PATCH", { status: "cancelled" }), ctx)).status, 200);
  assert.equal((await add(id, original.reading)).status, 409);
  const kept = (await ticketBook(id)).tickets;
  assert.equal(kept.length, 2);
  assert.equal(kept.find((item) => item.id === original.id)?.status, "cancelled");
});

test("公演の打ち上げ有無、必須料金、メンバーの出欠と支払いを保存する", async () => {
  for (const invalid of [
    { ...party, feePerPerson: null }, { ...party, feePerPerson: -1 }, { ...party, feePerPerson: 2.5 },
    { ...party, members: { unknown: { isAttending: true, isPaid: false } } },
  ]) assert.equal((await createLive(write("POST", { title: "入力検証", afterParty: invalid }))).status, 400);
  const id = await makeLive("メンバー参加テスト公演", { ...party, feePerPerson: 0 });
  const saved = await ticketBook(id);
  assert.deepEqual(saved.live.afterParty, { ...party, feePerPerson: 0 });
  const unchanged = await updateLive(write("PUT", { title: "開催情報を編集" }), liveContext(id));
  assert.equal(unchanged.status, 200);
  assert.deepEqual((await unchanged.json()).live.afterParty, saved.live.afterParty);
});

test("予約の打ち上げ情報と内部メモはチケットの精算と独立し、打ち上げなしでは登録できない", async () => {
  const id = await makeLive("打ち上げ管理テスト公演", party);
  const afterParty = { isAttending: true, count: 3, fee: 4500, isPaid: true, memo: "遅れて参加" };
  const first = await register(write("POST", { reading: "やまだあき", quantity: 2, afterParty }), liveContext(id));
  assert.equal(first.status, 201);
  assert.equal((await add(id, "いとうはる", 2)).status, 201);
  const { ticket } = await first.json();
  const params = ticketContext(id, ticket.id);
  assert.equal(ticket.status, "reserved");
  assert.deepEqual(ticket.afterParty, afterParty);
  assert.equal((await edit(write("PATCH", { status: "paid", quantity: 1 }), params)).status, 200);
  assert.deepEqual((await ticketBook(id)).tickets.find(({ id }) => id === ticket.id)?.afterParty, afterParty);
  assert.equal((await ticketBook(id)).tickets.find(({ reading }) => reading === "いとうはる")?.afterParty, undefined);

  for (const invalid of [{ ...afterParty, count: 0 }, { ...afterParty, count: 2.5 }, { ...afterParty, fee: null }, { ...afterParty, fee: -5 }, { ...afterParty, fee: 2.5 }, { ...afterParty, isPaid: "yes" }]) {
    assert.equal((await edit(write("PATCH", { quantity: 6, afterParty: invalid }), params)).status, 400);
  }
  const unchanged = (await ticketBook(id)).tickets.find(({ id }) => id === ticket.id);
  assert.equal(unchanged?.quantity, 1);
  assert.deepEqual(unchanged?.afterParty, afterParty);
  const free = await edit(write("PATCH", { afterParty: { ...afterParty, fee: 0 } }), params);
  assert.equal(free.status, 200);
  assert.equal((await free.json()).ticket.afterParty.fee, 0);

  assert.equal((await updateLive(write("PUT", { title: "打ち上げなしへ変更", afterParty: { ...party, enabled: false } }), liveContext(id))).status, 200);
  assert.equal((await edit(write("PATCH", { afterParty }), params)).status, 409);
  assert.equal((await register(write("POST", { reading: "さとうはな", quantity: 1, afterParty }), liveContext(id))).status, 409);
  assert.equal((await edit(write("PATCH", { memo: "打ち上げなしでも予約メモは編集可" }), params)).status, 200);
  assert.equal((await ticketBook(id)).tickets.find(({ id }) => id === ticket.id)?.afterParty?.fee, 0);
  assert.equal((await updateLive(write("PUT", { title: "打ち上げ再開", afterParty: party }), liveContext(id))).status, 200);
  const absent = await edit(write("PATCH", { afterParty: { ...afterParty, isAttending: false } }), params);
  assert.equal(absent.status, 200);
  assert.deepEqual((await absent.json()).ticket.afterParty, { isAttending: false, count: 0, fee: null, isPaid: false, memo: "遅れて参加" });
  const cleared = await edit(write("PATCH", { afterParty: null }), params);
  assert.equal(cleared.status, 200);
  assert.equal((await ticketBook(id)).tickets.find(({ id }) => id === ticket.id)?.afterParty, null);
});

test("チケット価格とノルマから収支を集計し、来場と打ち上げの支払いは独立して切り替える", async () => {
  const created = await createLive(write("POST", { title: "収支確認", ticketPrice: 3000, quotaAmount: 8000, afterParty: { ...party, feePerPerson: 2500, guestFeePerPerson: 4000 } }));
  assert.equal(created.status, 201);
  const { id } = (await created.json()).live;
  const afterParty = { isAttending: true, count: 1, fee: 4000, isPaid: false, memo: "1人だけ参加" };
  const reserved = await register(write("POST", { reading: "さとうゆい", quantity: 2, status: "paid", afterParty }), liveContext(id));
  const { ticket } = await reserved.json();
  assert.equal(reserved.status, 201);
  assert.equal((await add(id, "いとうまい")).status, 201);
  assert.equal((await register(write("POST", { reading: "きむらあき", quantity: 3, status: "cancelled" }), liveContext(id))).status, 201);
  const context = ticketContext(id, ticket.id);
  assert.equal((await edit(write("PATCH", { isAttended: true }), context)).status, 200);
  assert.equal((await edit(write("PATCH", { afterPartyPaid: true }), context)).status, 200);
  const book = await ticketBook(id);
  assert.equal(book.live.afterParty?.feePerPerson, 2500);
  assert.equal(book.live.afterParty?.guestFeePerPerson, 4000);
  assert.deepEqual(book.tickets.find((item) => item.id === ticket.id), { ...ticket, isAttended: true, afterParty: { ...afterParty, isPaid: true } });
  assert.equal((await edit(write("PATCH", { afterPartyPaid: false }), context)).status, 200);
  assert.equal((await edit(write("PATCH", { isAttended: false }), context)).status, 200);
  const updated = (await ticketBook(id)).tickets.find((item) => item.id === ticket.id);
  assert.equal(updated?.isAttended, false);
  assert.deepEqual(updated?.afterParty, afterParty);
  assert.equal(updated?.status, "paid");

  const detail = await readLive(read, liveContext(id));
  assert.deepEqual((await detail.json()).finance, { expected: "9000", paid: "6000", net: "-2000" });
  assert.equal((await setMemberPaid(write("PATCH", { memberId: "aki", isPaid: false }), liveContext(id))).status, 200);
  assert.equal((await setMemberPaid(write("PATCH", { memberId: "ren", isPaid: true }), liveContext(id))).status, 409);
  assert.equal((await ticketBook(id)).live.afterParty?.members.aki.isPaid, false);

  for (const invalid of [{ ticketPrice: -1 }, { quotaAmount: 3.5 }, { afterParty: { ...party, guestFeePerPerson: null } }]) {
    assert.equal((await updateLive(write("PUT", { title: "収支確認", ...invalid }), liveContext(id))).status, 400);
  }
});
