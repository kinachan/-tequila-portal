import type { ReactNode } from "react";
import { Workspace } from "@/components/workspace";
import { FirebaseSession } from "@/components/firebase-session";
import { firebaseWebConfig } from "@/lib/firebase/session";
import { requireMemberPage } from "@/lib/firebase/page-access";

export default async function MemberLayout({ children }: { children: ReactNode }) {
  const identity = await requireMemberPage();
  if (identity.mode === "firebase") {
    const config = firebaseWebConfig();
    if (!config) {
      return <main className="mx-auto max-w-md p-6">Firebase の接続設定を確認してください。</main>;
    }
    return <FirebaseSession config={config} authorizedUid={identity.uid}>{children}</FirebaseSession>;
  }
  return <Workspace>{children}</Workspace>;
}
