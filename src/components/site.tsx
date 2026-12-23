import Link from "next/link";
import { Logo } from "./ui";

const links = [["/tools", "Free tools"], ["/pricing", "Pricing"]] as const;
export function Site({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-lg focus:bg-card focus:p-3">Skip to content</a>
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-3 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          {links.map(([h, t]) => <Link key={h} href={h} className="btn btn-quiet max-sm:hidden">{t}</Link>)}
          <Link href="/login" className="btn btn-quiet">Log in</Link>
          <Link href="/signup" className="btn btn-main">Start free</Link>
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="mt-24 border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-6">
          <p className="hint">Odziv is independent and not affiliated with LinkedIn.</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <Link className="link" href="/tools">Free tools</Link><Link className="link" href="/pricing">Pricing</Link><Link className="link" href="/privacy">How we handle data</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
