import { requireMemberPage } from "@/lib/firebase/page-access";
import type { Metadata } from "next";
import { LiveDetails } from "@/components/live-details";

export const metadata: Metadata = { title: "ライブ詳細" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireMemberPage();
  const { id } = await params;
  return <LiveDetails key={id} id={id} />;
}
