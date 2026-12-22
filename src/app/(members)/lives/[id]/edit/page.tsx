import { requireMemberPage } from "@/lib/firebase/page-access";
import type { Metadata } from "next";
import { LiveFormPage } from "@/components/live-form";

export const metadata: Metadata = { title: "ライブを編集" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireMemberPage();
  const { id } = await params;
  return <LiveFormPage key={id} id={id} />;
}
