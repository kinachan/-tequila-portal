import type { Metadata } from "next";
import { connection } from "next/server";
import { FirebaseSession } from "@/components/firebase-session";
import { MockLogin } from "@/components/mock-login";
import { firebaseMode } from "@/lib/firebase/config";
import { firebaseWebConfig } from "@/lib/firebase/session";

export const metadata: Metadata = { title: "ログイン" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await connection();
  let mode: ReturnType<typeof firebaseMode> | undefined;
  try {
    mode = firebaseMode();
  } catch {
    // Invalid deployment settings must not open a mock workspace.
  }
  if (mode === "mock") return <MockLogin />;
  if (mode === "firebase") {
    const config = firebaseWebConfig();
    if (config) {
      const unavailable = (await searchParams).status === "unavailable";
      return <FirebaseSession config={config} authorizedUid={null} unavailable={unavailable}>{null}</FirebaseSession>;
    }
  }
  return <main className="mx-auto max-w-md p-6">Firebase の接続設定を確認してください。</main>;
}
