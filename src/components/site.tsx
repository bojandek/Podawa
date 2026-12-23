import Link from "next/link";
import { APP } from "@/lib/brand";
import { Logo } from "./ui";

const links = [["/tools", "Free tools"], ["/pricing", "Pricing"]] as const;
/** Every public page opens on a sheet of coloured paper. */
export function Site({ children, stock = "bg-paper-pink", top }: { children: React.ReactNode; stock?: string; top: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-lg focus:bg-card focus:p-3">Skip to content</a>
      <div className={stock}>
        <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-2 px-4 py-3 sm:gap-x-6 sm:px-6 sm:py-4">
          <Logo back="#fff" />
          <nav aria-label="Main" className="flex items-center sm:gap-2">
            {links.map(([h, t]) => <Link key={h} href={h} className="btn btn-quiet max-sm:hidden">{t}</Link>)}
            <Link href="/login" className="btn btn-quiet max-sm:px-2">Log in</Link>
            <Link href="/signup" className="btn btn-main max-sm:px-3">Start free</Link>
          </nav>
        </header>
      </div>
      <main id="main">
        <div className={stock}><div className="mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-14">{top}</div></div>
        {children}
      </main>
      <footer className="mt-24 bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-x-10 gap-y-8 px-4 py-12 sm:px-6">
          <div><Logo /><p className="mt-2 text-sm text-desk">{APP} is independent and not affiliated with LinkedIn.</p></div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            {[["/tools", "Free tools"], ["/pricing", "Pricing"], ["/terms", "Terms"], ["/refunds", "Refunds"], ["/privacy", "How we handle data"]].map(([h, t]) => <Link key={h} className="inline-flex min-h-11 items-center underline decoration-paper-pink decoration-2 underline-offset-4 hover:decoration-[3px]" href={h!}>{t}</Link>)}
          </nav>
        </div>
      </footer>
    </>
  );
}
