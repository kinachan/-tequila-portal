import assert from "node:assert/strict";
import test from "node:test";
import { canAccessWorkspace, isEnabledProfile } from "../src/lib/firebase/membership.ts";
import { sessionRequestOrigin } from "../src/lib/firebase/session.ts";

test("許可リストと有効なプロフィールの両方があるUIDだけ管理画面を利用できる", async () => {
  const email = "member@example.test";
  for (const [allowlisted, profile, expected] of [
    [false, { email, disabled: false }, false],
    [true, undefined, false],
    [true, { disabled: false }, false],
    [true, { email: "invalid", disabled: false }, false],
    [true, { email, disabled: true }, false],
    [true, { email, disabled: "false" }, false],
    [true, { email, disabled: false }, true],
    [true, { email }, true],
  ] as const) {
    const uid = "test-member";
    const access = await canAccessWorkspace({
      get: async (name, id) => { assert.equal(name, "memberAllowlist"); assert.equal(id, uid); return allowlisted; },
      hasEnabledMember: async (id) => { assert.equal(id, uid); return isEnabledProfile(profile); },
    }, uid);
    assert.equal(access, expected);
  }
});

test("ログインセッションの変更は同じオリジンからのリクエストだけを許可する", () => {
  const url = "http://localhost:3000/api/auth/session";
  const makeRequest = (headers: HeadersInit) => new Request(url, { method: "POST", headers });
  assert.equal(sessionRequestOrigin(makeRequest({})), null);
  assert.equal(sessionRequestOrigin(makeRequest({ Origin: "https://example.com" })), null);
  assert.equal(sessionRequestOrigin(makeRequest({ Origin: "http://localhost:3000", "Sec-Fetch-Site": "cross-site" })), null);
  assert.equal(sessionRequestOrigin(makeRequest({ Origin: "http://localhost:3000", "Sec-Fetch-Site": "same-origin" }))?.origin, "http://localhost:3000");
});
