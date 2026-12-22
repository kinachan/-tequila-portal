import type { Metadata } from "next";
import { ReservationForm } from "@/components/reservation-form";

export const metadata: Metadata = { title: "ライブチケット取り置き", referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main className="mx-auto max-w-xl px-4 py-10 sm:px-8">
      <section className="rounded-2xl border border-line bg-panel p-6">
        <h1 className="mb-3 text-xl font-bold">ライブチケット取り置き</h1>
        <ReservationForm token={token} />
      </section>
    </main>
  );
}
