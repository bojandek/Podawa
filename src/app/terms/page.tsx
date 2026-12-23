import type { Metadata } from "next";
import { Legal } from "@/components/legal";
import { operator, terms } from "@/lib/legal";

export const dynamic = "force-dynamic";
export const generateMetadata = (): Metadata => ({ title: "Terms of use", robots: { index: operator().inForce } });
export default function Page() {
  return <Legal title="Terms of use" clauses={terms} stock="bg-paper-yellow" />;
}
