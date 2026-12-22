import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { firebaseMode } from "./config.ts";
import { MockAuth, mockSessionCookie } from "./mock.ts";
import { memberSessionUid, sessionCookieName } from "./session.ts";

const pageIdentity = cache(async () => {
  const store = await cookies();
  try {
    if (firebaseMode() === "mock") {
      const token = store.get(mockSessionCookie)?.value;
      return token && await new MockAuth().verify(token) ? { mode: "mock" as const } : null;
    }
    const uid = await memberSessionUid(store.get(sessionCookieName)?.value);
    return uid ? { mode: "firebase" as const, uid } : null;
  } catch (cause) {
    console.error("Member page verification failed", cause instanceof Error ? cause.name : "Unknown error");
    return { mode: "unavailable" as const };
  }
});

export async function requireMemberPage() {
  const identity = await pageIdentity();
  if (!identity) redirect("/login");
  if (identity.mode === "unavailable") redirect("/login?status=unavailable");
  return identity;
}
