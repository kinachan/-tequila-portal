import { collection } from "./firebase/scope.ts";
import { randomUUID } from "node:crypto";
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

export function createMember(profile: MemberProfile) {
  const member = { uid: randomUUID(), ...profile };
  collection("users").set(member.uid, member);
  return member;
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
