import { requireMemberPage } from "@/lib/firebase/page-access";
import type { Metadata } from "next";
import { LiveListPage } from "@/components/live-list";

export const metadata: Metadata = { title: "ライブスケジュール" };

export default async function Page() {
  await requireMemberPage();
  return <LiveListPage />;
}
