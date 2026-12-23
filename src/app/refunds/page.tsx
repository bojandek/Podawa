import type { Metadata } from "next";
import { Legal } from "@/components/legal";
import { operator, refunds } from "@/lib/legal";

export const dynamic = "force-dynamic";
export const generateMetadata = (): Metadata => ({ title: "Refund policy", robots: { index: operator().inForce } });
export default function Page() {
  return <Legal title="Refund policy" clauses={refunds} stock="bg-paper-green" />;
}
