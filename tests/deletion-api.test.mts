import test from "node:test";
import assert from "node:assert/strict";
import { DELETE as deleteSchedule } from "../src/app/api/schedules/[id]/route.ts";
import { GET as listSchedules, POST as createSchedule } from "../src/app/api/schedules/route.ts";
import { PUT as vote } from "../src/app/api/schedules/[id]/responses/route.ts";
import { GET as listMembers } from "../src/app/api/members/route.ts";
import { GET as listNotifications } from "../src/app/api/schedule-notifications/route.ts";
import { GET as getLive, DELETE as deleteLive } from "../src/app/api/lives/[id]/route.ts";
import { POST as createLive } from "../src/app/api/lives/route.ts";
import { GET as listTickets, POST as createTicket } from "../src/app/api/lives/[id]/tickets/route.ts";
import { DELETE as deleteTicket } from "../src/app/api/lives/[id]/tickets/[ticketId]/route.ts";
import { PUT as updateReservationLink } from "../src/app/api/lives/[id]/tickets/link/route.ts";
import { GET as openReservation } from "../src/app/api/reservations/[token]/route.ts";
import { memberRequest } from "./member-request.mts";
import { mockFirestore } from "../src/lib/firebase/mock.ts";
import { seedFirestore } from "../src/lib/firebase/seed.ts";

const origin = "http://localhost";
const appointment = "2027-06-01T19:00";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const ticketCtx = (id: string, ticketId: string) => ({ params: Promise.resolve({ id, ticketId }) });
function request(method = "GET", body?: object, path = "/") {
  return memberRequest(origin + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
}

async function scheduleFor(title: string) {
  const response = await createSchedule(request("POST", {
    title, type: "live", status: "confirmed", candidates: [appointment], decidedDate: appointment,
  }));
  assert.equal(response.status, 201);
  return (await response.json()).schedule.id as string;
}

async function liveFor(title: string, scheduleId: string | null = null) {
  const response = await createLive(request("POST", { title, scheduleId }));
  assert.equal(response.status, 201);
  return (await response.json()).live.id as string;
}

async function ticketFor(liveId: string, reading: string) {
  const response = await createTicket(request("POST", { reading, quantity: 1 }), ctx(liveId));
  assert.equal(response.status, 201);
  return (await response.json()).ticket.id as string;
}

test("日程を物理削除すると回答と通知が消え、確定日を持つライブと予約は残る", async () => {
  const id = await scheduleFor("削除する日程");
  const liveId = await liveFor("保持するライブ", id);
  const ticketId = await ticketFor(liveId, "えみ");
  const { members } = await (await listMembers(request())).json();
  for (const { uid } of members) {
    const response = await vote(request("PUT", { memberId: uid, votes: { [appointment]: "○" } }), ctx(id));
    assert.equal(response.status, 200);
  }
  const inbox = async () => (await (await listNotifications(request("GET", undefined, "/api/schedule-notifications?memberId=" + members[0].uid))).json()).notifications;
  assert.ok((await inbox()).some((notice: { scheduleId: string }) => notice.scheduleId === id));

  assert.equal((await deleteSchedule(request("DELETE"), ctx(id))).status, 204);
  assert.equal((await deleteSchedule(request("DELETE"), ctx(id))).status, 404);
  assert.ok(!(await (await listSchedules(request())).json()).schedules.some((item: { id: string }) => item.id === id));
  assert.ok(!(await inbox()).some((notice: { scheduleId: string }) => notice.scheduleId === id));
  const { live } = await (await getLive(request(), ctx(liveId))).json();
  assert.equal(live.scheduleId, null);
  assert.equal(live.displayDate, "2027-06-01");
  assert.equal((await (await listTickets(request(), ctx(liveId))).json()).tickets[0].id, ticketId);
});

test("ライブを物理削除すると予約と公開受付リンクが消え、元の予定は残る", async () => {
  const id = await scheduleFor("保持する日程");
  const liveId = await liveFor("削除するライブ", id);
  const otherLiveId = await liveFor("保持する別のライブ");
  const ticketId = await ticketFor(liveId, "けい");
  const otherTicketId = await ticketFor(otherLiveId, "なお");
  const response = await updateReservationLink(request("PUT", { enabled: true }), ctx(liveId));
  assert.equal(response.status, 200);
  const token = ((await response.json()).path as string).split("/").at(-1)!;
  const open = () => openReservation(new Request(origin, { headers: { "Sec-Fetch-Site": "same-origin", "X-Tequila-Reservation": "1" } }), { params: Promise.resolve({ token }) });
  assert.equal((await open()).status, 200);

  assert.equal((await deleteLive(request("DELETE"), ctx(liveId))).status, 204);
  assert.equal((await getLive(request(), ctx(liveId))).status, 404);
  assert.equal((await open()).status, 410);
  const remaining = await mockFirestore(seedFirestore).runTransaction(async (tx) => ({
    tickets: (await tx.list("tickets")).map((ticket) => ticket.id),
    links: (await tx.list("reservationLinks")).map((link) => link.id),
  }));
  assert.ok(!remaining.links.includes(liveId));
  assert.ok(!remaining.tickets.includes(ticketId));
  assert.ok(remaining.tickets.includes(otherTicketId));
  const { schedules } = await (await listSchedules(request())).json();
  assert.equal(schedules.find((item: { id: string }) => item.id === id).liveId, null);
});

test("予約は所属するライブからのみ物理削除し、削除後は同じよみかたを使用できる", async () => {
  const liveId = await liveFor("予約を削除するライブ");
  const otherLiveId = await liveFor("別のライブ");
  const id = await ticketFor(liveId, "ゆい");

  assert.equal((await deleteTicket(request("DELETE"), ticketCtx(otherLiveId, id))).status, 404);
  assert.equal((await (await listTickets(request(), ctx(liveId))).json()).tickets.length, 1);
  assert.equal((await deleteTicket(request("DELETE"), ticketCtx(liveId, id))).status, 204);
  assert.equal((await deleteTicket(request("DELETE"), ticketCtx(liveId, id))).status, 404);
  assert.equal((await (await listTickets(request(), ctx(liveId))).json()).tickets.length, 0);
  assert.notEqual(await ticketFor(liveId, "ゆい"), id);
});
