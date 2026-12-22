import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { POST as issueMockSession } from "../src/app/api/auth/mock/route.ts";
import { GET as listMembers } from "../src/app/api/members/route.ts";
import { POST as createLive } from "../src/app/api/lives/route.ts";
import { PUT as changeLink } from "../src/app/api/lives/[id]/tickets/link/route.ts";
import { GET as openForm, POST as reserve } from "../src/app/api/reservations/[token]/route.ts";
import { GET as listTickets } from "../src/app/api/lives/[id]/tickets/route.ts";
import { memberRequest } from "./member-request.mts";

const origin = "http://localhost";
const formHeaders = { "Sec-Fetch-Site": "same-origin", "X-Tequila-Reservation": "1" };

test("管理APIは署名付きJWTを検証し、モックJWT発行はローカルに限定する", async () => {
  assert.equal((await listMembers(new Request(origin))).status, 401);
  assert.equal((await listMembers(new Request(origin, { headers: { Authorization: "Bearer invalid" } }))).status, 401);
  const issue = (url: string, from: string) => issueMockSession(new Request(url, { method: "POST", headers: { Origin: from } }));
  assert.equal((await issue("https://example.com/api/auth/mock", "https://example.com")).status, 404);
  assert.equal((await issue(origin, "https://example.com")).status, 404);
  const response = await issue(origin, origin);
  assert.equal(response.status, 200);
  const { token } = await response.json();
  assert.equal((await listMembers(new Request(origin, { headers: { Authorization: `Bearer ${token}` } }))).status, 200);
  assert.equal((await listMembers(new Request(origin, { headers: { Authorization: `Bearer ${token}a` } }))).status, 401);
});

test("公開予約はCSRF・入力を検証し、同名の同時送信と停止済みリンクを拒否する", async () => {
  const postLive = await createLive(memberRequest(origin, { method: "POST", body: JSON.stringify({ title: "公開受付テスト" }) }));
  assert.equal(postLive.status, 201);
  const { live } = await postLive.json();
  const liveParams = { params: Promise.resolve({ id: live.id }) };
  const enable = (enabled: boolean) => changeLink(memberRequest(origin, { method: "PUT", body: JSON.stringify({ enabled }) }), liveParams);
  const issued = await enable(true);
  assert.equal(issued.status, 200);
  const { path } = await issued.json();
  const token = path.split("/").at(-1);
  const route = { params: Promise.resolve({ token }) };
  const url = `${origin}/api/reservations/${token}`;
  assert.equal((await openForm(new Request(url), route)).status, 403);
  assert.equal((await openForm(new Request(url, { headers: { ...formHeaders, Origin: "https://example.com" } }), route)).status, 403);
  assert.equal((await openForm(new Request(url, { headers: { ...formHeaders, "Sec-Fetch-Site": "same-site" } }), route)).status, 403);
  assert.equal((await openForm(new Request(url, { headers: { ...formHeaders, Host: "example.com", Origin: origin } }), route)).status, 403);
  const opened = await openForm(new Request(url, { headers: formHeaders }), route);
  assert.equal(opened.status, 200);
  const { csrfToken, live: publicLive } = await opened.json();
  assert.deepEqual(Object.keys(publicLive).sort(), ["displayDate", "title", "venue"]);
  const cookie = opened.headers.get("Set-Cookie")!;
  assert.match(cookie, /HttpOnly; SameSite=Strict/);
  const headers = { ...formHeaders, Origin: origin, Cookie: cookie.split(";")[0], "Content-Type": "application/json", "X-CSRF-Token": csrfToken };
  const input = { reading: "テスト ハナコ", quantity: 2 };
  const send = (data: object, options: HeadersInit = headers) => reserve(
    new Request(url, { method: "POST", headers: options, body: JSON.stringify(data) }), route,
  );
  assert.equal((await send(input, { ...headers, Origin: "https://example.com" })).status, 403);
  assert.equal((await send(input, { ...headers, Origin: "" })).status, 403);
  assert.equal((await send(input, { ...headers, "Sec-Fetch-Site": "cross-site" })).status, 403);
  assert.equal((await send(input, { ...headers, "X-Tequila-Reservation": "" })).status, 403);
  assert.equal((await send(input, { ...headers, Cookie: "" })).status, 403);
  assert.equal((await send(input, { ...headers, "X-CSRF-Token": "" })).status, 403);
  assert.equal((await send(input, { ...headers, "X-CSRF-Token": "a".repeat(43) })).status, 403);
  assert.equal((await send({ ...input, status: "paid" })).status, 400);
  assert.equal((await send({ ...input, quantity: 11 })).status, 400);
  const submissions = await Promise.all([send(input), send({ ...input, reading: "てすとはなこ" })]);
  assert.deepEqual(submissions.map((response) => response.status).sort(), [201, 409]);
  const { tickets } = await (await listTickets(memberRequest(), liveParams)).json();
  assert.equal(tickets.length, 1);
  assert.equal(tickets[0].status, "reserved");
  assert.equal((await enable(false)).status, 200);
  assert.equal((await openForm(new Request(url, { headers: formHeaders }), route)).status, 410);
  assert.equal((await send(input)).status, 410);
});

test("全管理APIの全メソッドがJWTの欠落と無効な署名を拒否する", async () => {
  const root = new URL("../src/app/api/", import.meta.url);
  const exceptions = new Set(["auth/mock/route.ts", "auth/session/route.ts", "reservations/[token]/route.ts"]);
  const methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    const path = file.replaceAll("\\", "/");
    if (!path.endsWith("/route.ts") || exceptions.has(path)) continue;
    const route = await import(new URL(path, root).href);
    const params = { params: Promise.resolve({ id: "example", ticketId: "example" }) };
    for (const method of methods) {
      if (typeof route[method] !== "function") continue;
      for (const headers of [{}, { Authorization: "Bearer invalid" }] as HeadersInit[]) {
        const response = await route[method](new Request(origin, { method, headers }), params);
        assert.equal(response.status, 401, `${method} ${path}`);
        assert.equal(response.headers.get("Cache-Control"), "no-store");
      }
    }
  }
});

test("全業務ページに画面単位のJWT検証がある", () => {
  const root = new URL("../src/app/", import.meta.url);
  const exceptions = new Set(["login/page.tsx", "reserve/[token]/page.tsx"]);
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    const path = file.replaceAll("\\", "/");
    if (!path.endsWith("page.tsx") || exceptions.has(path)) continue;
    assert.match(readFileSync(new URL(path, root), "utf8"), /await requireMemberPage\(\)/, path);
  }
});
