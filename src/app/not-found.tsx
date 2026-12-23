import Link from "next/link";
import { Slip } from "@/components/ui";

export default function NotFound() {
  return <Slip stock="var(--color-paper-gold)"><h1 className="text-4xl font-extrabold">Nothing here</h1><p className="mt-3 text-soft">The page moved, or the link is wrong.</p><Link className="btn btn-main mt-6" href="/app">Go to your desk</Link></Slip>;
}
