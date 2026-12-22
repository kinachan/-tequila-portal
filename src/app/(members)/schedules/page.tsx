import { requireMemberPage } from "@/lib/firebase/page-access";
import type { Metadata } from "next";
import { ScheduleBoard } from "@/components/schedule-board";

export const metadata: Metadata = { title: "日程調整" };

export default async function SchedulesPage() {
  await requireMemberPage();
  return <ScheduleBoard />;
}
