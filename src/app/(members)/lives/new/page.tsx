import { requireMemberPage } from "@/lib/firebase/page-access";
import type { Metadata } from "next";
import { LiveFormPage } from "@/components/live-form";

export const metadata: Metadata = { title: "ライブを追加" };

export default async function Page({ searchParams }: { searchParams: Promise<{ schedule?: string | string[] }> }) {
  await requireMemberPage();
  const { schedule } = await searchParams;
  const scheduleId = typeof schedule === "string" ? schedule : undefined;
  return <LiveFormPage key={scheduleId} scheduleId={scheduleId} />;
}
