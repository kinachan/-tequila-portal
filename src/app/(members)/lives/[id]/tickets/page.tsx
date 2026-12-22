import { requireMemberPage } from "@/lib/firebase/page-access";
import type { Metadata } from "next";
import { TicketManagement } from "@/components/ticket-management";

export const metadata: Metadata = { title: "チケット管理" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireMemberPage();
  const { id } = await params;
  return <TicketManagement key={id} liveId={id} />;
}
