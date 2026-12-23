import assert from "node:assert/strict";
import test from "node:test";
import { requireRegisteredMember } from "../auth-gate.mjs";
import { allowRegisteredSignIn, blockUnregisteredSignUp } from "../index.mjs";

function records(uid, allowlisted, profile) {
  return {
    doc: (path) => path,
    async getAll(...paths) {
      assert.deepEqual(paths, [`memberAllowlist/${uid}`, `users/${uid}`]);
      return [{ exists: allowlisted }, { exists: profile !== undefined, data: () => profile }];
    },
  };
}

test("Firebaseの新規登録時とログイン時にブロッキング関数を登録する", () => {
  assert.equal(blockUnregisteredSignUp.__endpoint.blockingTrigger.eventType, "providers/cloud.auth/eventTypes/user.beforeCreate");
  assert.equal(allowRegisteredSignIn.__endpoint.blockingTrigger.eventType, "providers/cloud.auth/eventTypes/user.beforeSignIn");
});

test("既存の初期ユーザーと、Firebase Authで追加した有効なメンバーを許可する", async () => {
  await requireRegisteredMember({ uid: "initial-member" }, records("initial-member", true, { email: "initial@example.test" }));
  await requireRegisteredMember({ uid: "added-member" }, records("added-member", true, { email: "added@example.test", disabled: false }));
});

test("未登録・許可リスト漏れ・無効化済み・不正形式のプロフィールを拒否する", async () => {
  const uid = "pending-member";
  for (const [allowlisted, profile] of [
    [false, undefined],
    [true, undefined],
    [false, { email: "member@example.test", disabled: false }],
    [true, { disabled: false }],
    [true, { email: "invalid", disabled: false }],
    [true, { email: "member@example.test", disabled: true }],
    [true, { email: "member@example.test", disabled: "false" }],
  ]) {
    await assert.rejects(requireRegisteredMember({ uid }, records(uid, allowlisted, profile)), { code: "permission-denied" });
  }
});

test("UIDのないイベントや対象外のテナントをFirestore照合前に拒否する", async () => {
  for (const user of [undefined, { uid: "path/invalid" }, { uid: "initial-member", tenantId: "other-tenant" }]) {
    await assert.rejects(requireRegisteredMember(user, undefined), { code: "permission-denied" });
  }
});

test("Firestoreを照合できないときはトークンを発行させず、内部エラーを公開しない", async ({ mock }) => {
  mock.method(console, "error", () => {});
  const db = {
    doc: (path) => path,
    async getAll() {
      throw new Error("internal access failure");
    },
  };
  await assert.rejects(requireRegisteredMember({ uid: "initial-member" }, db), {
    code: "unavailable", message: "メンバー登録を確認できませんでした。",
  });
});
