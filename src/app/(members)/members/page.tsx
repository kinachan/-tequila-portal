import { requireMemberPage } from "@/lib/firebase/page-access";
import type { Metadata } from "next";
import { MemberManagement } from "@/components/member-management";

export const metadata: Metadata = { title: "メンバー管理" };

export default async function Page() {
  await requireMemberPage();
  return <MemberManagement />;
}
