import { requireMemberPage } from "@/lib/firebase/page-access";
import type { Metadata } from "next";
import { TaskBoard } from "@/components/task-board";

export const metadata: Metadata = { title: "タスク管理" };

export default async function Home() {
  await requireMemberPage();
  return <TaskBoard />;
}
