import type { FirestoreTransaction } from "../../types/firebase.ts";

export { isEnabledProfile, normalizeMemberEmail } from "../../../functions/membership.mjs";

export async function canAccessWorkspace(transaction: Pick<FirestoreTransaction, "get" | "hasEnabledMember">, uid: string) {
  return await transaction.get("memberAllowlist", uid) && await transaction.hasEnabledMember(uid);
}
