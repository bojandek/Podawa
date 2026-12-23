import Link from "next/link";
import { statusLabel, type Status } from "@/lib/types";

const tone: Record<Status, string> = {
  draft: "bg-page text-soft border", in_review: "bg-amber-wash text-amber", approved: "bg-mint text-leaf", scheduled: "bg-leaf text-white",
  publishing: "bg-leaf text-white", needs_manual: "bg-pen text-ink", published: "bg-ink text-white", failed: "bg-red-wash text-red",
};
export const StatusChip = ({ status }: { status: Status }) => <span className={`chip ${tone[status]}`}>{statusLabel[status]}</span>;

export function Head({ title, children, sub }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>{sub && <p className="mt-2 max-w-prose text-soft">{sub}</p>}</div>
      {children}
    </header>
  );
}
export function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-[#93a39a] p-6 sm:p-8"><h2 className="text-xl font-semibold">{title}</h2><div className="mt-2 max-w-prose space-y-4 text-soft">{children}</div></div>;
}
export const Logo = ({ href = "/" }: { href?: string }) => (
  <Link href={href} className="inline-flex min-h-11 items-center font-display text-2xl font-extrabold tracking-tight"><span className="pen px-0.5">odziv</span></Link>
);
export const firstLine = (body: string) => body.split("\n").find((l) => l.trim())?.trim() || "Untitled draft";
