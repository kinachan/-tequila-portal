import { collection, type AuthenticatedRequest } from "./firebase/scope.ts";
import { canAccessWorkspace, isEnabledProfile } from "./firebase/membership.ts";
import { isObject } from "./api.ts";
import { memberDeletionAvailableAt } from "./member-retention.ts";
import type { Collections } from "../types/firebase.ts";
import type { MemberProfile, MemberReference } from "../types/task.ts";

export function listMembers() {
  return Array.from(collection("users").values());
}

export function listFormerMembers(): MemberReference[] {
  const users = collection("users");
  return Array.from(collection("memberHistory").values())
    .filter(({ uid }) => !users.has(uid))
    .map((name) => ({ ...name, disabled: true, archived: true }));
}

export function membersForHistory(): MemberReference[] {
  return [...listMembers(), ...listFormerMembers()];
}

export function isKnownMember(value: unknown): value is string {
  return typeof value === "string" && (collection("users").has(value) || collection("memberHistory").has(value));
}

export function activeMembers() {
  return listMembers().filter((member) => !member.disabled);
}

export function isActiveMember(value: unknown): value is string {
  return listMembers().some((member) => member.uid === value && !member.disabled);
}

export function validateMember(input: unknown): { profile: MemberProfile; disabled?: boolean } | { error: string } {
  if (!isObject(input)) return { error: "メンバー情報を確認してください。" };
  const { displayName, part, disabled } = input;
  if (typeof displayName !== "string" || !displayName.trim() || displayName.trim().length > 60) return { error: "表示名を1〜60文字で入力してください。" };
  if (typeof part !== "string" || !part.trim() || part.trim().length > 24 || Object.hasOwn(Object.prototype, part.trim())) return { error: "有効なパートを1〜24文字で入力してください。" };
  if (disabled !== undefined && typeof disabled !== "boolean") return { error: "有効状態を確認してください。" };
  return { profile: { displayName: displayName.trim(), part: part.trim() }, disabled };
}

function accessDenied() {
  return Response.json({ error: "このアプリの利用が許可されていません。" }, { status: 403 });
}

export async function registerMember(request: Request, { auth, db, identity }: AuthenticatedRequest) {
  const canRegister = (transaction: Parameters<typeof canAccessWorkspace>[0]) =>
    identity.mode === "mock" ? Promise.resolve(true) : canAccessWorkspace(transaction, identity.uid);
  if (identity.mode === "firebase" && !await db.runTransaction(canRegister)) return accessDenied();

  const body: unknown = await request.json().catch(() => null);
  const result = validateMember(body);
  if ("error" in result) return Response.json(result, { status: 400 });
  const email = isObject(body) && typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u.test(email)) {
    return Response.json({ error: "Googleログインに使うメールアドレスを入力してください。" }, { status: 400 });
  }

  // Firebase Auth must run outside the retryable Firestore transaction.
  const account = await auth.findOrCreateUser(email, result.profile.displayName);
  if (!account || account.disabled) {
    return Response.json({ error: "このFirebaseアカウントは登録できません。認証方法と有効状態を確認してください。" }, { status: 409 });
  }

  return db.runTransaction(async (transaction) => {
    if (!await canRegister(transaction)) return accessDenied();
    const { uid } = account;
    const [members, archived, allowed] = await Promise.all([
      transaction.list("users"),
      transaction.get("memberHistory", uid),
      transaction.get("memberAllowlist", uid),
    ]);
    const existing = members.find((record) => record.id === uid);
    const current = existing?.value as Collections["users"] | undefined;
    if (archived || (current && (!isEnabledProfile(current) || (current.email && current.email.toLowerCase() !== email)))) {
      return Response.json({ error: "このアカウントは既存または削除済みのメンバー情報に紐づいています。" }, { status: 409 });
    }
    const member = { ...(current ?? { uid, ...result.profile, disabled: false }), email };
    if (!current || current.email !== email) {
      delete member.purgeAfter;
      const position = existing?.position ?? members.reduce((last, record) => Math.max(last, record.position), -1) + 1;
      transaction.set("users", { id: uid, position, value: member });
    }
    if (!allowed) transaction.allowMember(uid);
    return Response.json({ member }, { status: current ? 200 : 201 });
  });
}

export function updateMember(member: Collections["users"], profile: MemberProfile, disabled = Boolean(member.disabled)) {
  const updated = { ...member, ...profile, disabled };
  delete updated.purgeAfter;
  if (disabled) {
    const originalDate = member.disabled ? member.disabledAt : undefined;
    updated.disabledAt = originalDate && memberDeletionAvailableAt(originalDate) !== null ? originalDate : new Date().toISOString();
  } else {
    delete updated.disabledAt;
    collection("memberHistory").delete(updated.uid);
  }
  collection("users").set(updated.uid, updated);
  return updated;
}

export function migrateMemberRetention() {
  for (const member of collection("users").values()) {
    if ("purgeAfter" in member || (member.disabled && memberDeletionAvailableAt(member.disabledAt) === null)) {
      updateMember(member, { displayName: member.displayName, part: member.part });
    }
  }
}
