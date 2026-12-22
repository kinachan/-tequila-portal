import { HttpsError } from "firebase-functions/v2/https";
import { isEnabledProfile } from "./membership.mjs";

function denied() {
  return new HttpsError("permission-denied", "このアカウントは有効なメンバーとして登録されていません。");
}

/**
 * @param {{ uid?: string, tenantId?: string } | undefined} user Firebase blocking event data
 * @param {import("firebase-admin/firestore").Firestore} db
 */
export async function requireRegisteredMember(user, db) {
  const uid = user?.uid;
  if (typeof uid !== "string" || !uid || uid.includes("/") || user?.tenantId) throw denied();

  const [allowlist, profile] = await db.getAll(
    db.doc(`memberAllowlist/${uid}`),
    db.doc(`users/${uid}`),
  ).catch((cause) => {
    console.error("Auth membership lookup failed", cause instanceof Error ? cause.name : "Unknown error");
    throw new HttpsError("unavailable", "メンバー登録を確認できませんでした。");
  });
  if (!allowlist.exists || !profile.exists || !isEnabledProfile(profile.data())) throw denied();
}
