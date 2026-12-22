import { requireMemberPage } from "@/lib/firebase/page-access";
import type { Metadata } from "next";
import { SongLibrary } from "@/components/song-library";

export const metadata: Metadata = { title: "楽曲管理" };

export default async function Page() {
  await requireMemberPage();
  return <SongLibrary />;
}
