import type { FirestoreTransaction } from "../../types/firebase.ts";

export function isEnabledProfile(profile: { disabled?: unknown } | undefined) {
  return Boolean(profile && (profile.disabled === undefined || profile.disabled === false));
}

export async function canAccessWorkspace(transaction: Pick<FirestoreTransaction, "get" | "hasEnabledMember">, uid: string) {
  return await transaction.get("memberAllowlist", uid) && await transaction.hasEnabledMember(uid);
}
