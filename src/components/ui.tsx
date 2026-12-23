import Link from "next/link";
import { APP } from "@/lib/brand";
import { statusLabel, type Status } from "@/lib/types";

/** The paper each state is printed on. The order follows the revision colours of film scripts. */
export const paper: Record<Status, string> = {
  draft: "bg-paper-white", in_review: "bg-paper-blue", approved: "bg-paper-pink", scheduled: "bg-paper-yellow",
  publishing: "bg-paper-yellow", needs_manual: "bg-paper-gold", published: "bg-paper-green", failed: "bg-red text-white",
};
export const StatusChip = ({ status }: { status: Status }) => <span className={`chip ${paper[status]} ${status === "draft" ? "ring-1 ring-inset ring-edge" : ""}`}>{statusLabel[status]}</span>;

export function Head({ title, children, sub }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-extrabold sm:text-[2.75rem]">{title}</h1>{sub && <p className="mt-2 max-w-prose text-soft">{sub}</p>}</div>
      {children}
    </header>
  );
}
export function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="sheet p-6 pr-10 sm:p-9 sm:pr-12"><h2 className="text-2xl font-bold">{title}</h2><div className="mt-3 max-w-prose space-y-5 text-soft">{children}</div></div>;
}
/** Two sheets. The front one speaks, the one behind it answers. */
export const Mark = ({ size = 30, back = "var(--color-paper-pink)" }: { size?: number; back?: string }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden><path d="M11 2h19v25l-6-5H11z" fill={back} /><path d="M2 8h19v17H8l-6 5z" fill="currentColor" /></svg>
);
export const Logo = ({ href = "/", back }: { href?: string; back?: string }) => (
  <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 font-display text-[1.3rem] sm:gap-2 sm:text-[1.6rem] font-extrabold leading-none tracking-[-0.03em]"><Mark size={26} back={back} />{APP}</Link>
);
/** Sign-up, log-in and the other single-purpose pages. */
export function Slip({ children, stock = "var(--color-paper-pink)" }: { children: React.ReactNode; stock?: string }) {
  return (
    <main className="min-h-dvh px-4 py-6 sm:py-12" style={{ background: stock }}>
      <div className="mx-auto max-w-lg">
        <Logo back="#fff" />
        <div className="sheet mt-6 px-5 pb-9 pt-10 sm:px-10 sm:pb-12 sm:pt-12">{children}</div>
      </div>
    </main>
  );
}
export const firstLine = (body: string) => body.split("\n").find((l) => l.trim())?.trim() || "Untitled draft";
