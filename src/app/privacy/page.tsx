import type { Metadata } from "next";
import { Legal } from "@/components/legal";
import { operator, privacy } from "@/lib/legal";

export const dynamic = "force-dynamic";
export const generateMetadata = (): Metadata => ({ title: "How we handle data", robots: { index: operator().inForce } });
export default function Page() {
  return <Legal title="How we handle data" clauses={privacy} stock="bg-paper-blue" />;
}
