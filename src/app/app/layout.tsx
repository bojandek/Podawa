import type { Metadata } from "next";
import { logout, switchWorkspace } from "@/app/actions";
import { Nav } from "@/components/nav";
import { Logo } from "@/components/ui";
import { listWorkspaces } from "@/lib/accounts";
import { requireCtx } from "@/lib/session";

export const metadata: Metadata = { title: "Your desk", robots: { index: false } };
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  const spaces = await listWorkspaces(ctx.user.id);
  return (
    <div className="grid min-h-dvh bg-desk max-lg:grid-rows-[auto_1fr] grid-cols-[minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="flex flex-wrap items-center justify-between gap-x-4 px-4 py-2 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:items-stretch lg:justify-start lg:gap-7 lg:py-6 lg:pl-5 lg:pr-0">
        <Logo href="/app" />
        <Nav />
        <div className="flex items-center gap-2 lg:mr-5 lg:mt-auto lg:block lg:space-y-2">
          {spaces.length > 1 ? (
            <form action={switchWorkspace} className="flex gap-2"><select name="workspace" aria-label="Workspace" defaultValue={ctx.workspace.id} className="field min-w-0 max-w-40">{spaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select><button className="btn btn-plain px-3">Go</button></form>
          ) : <p className="truncate text-sm font-semibold max-sm:hidden">{ctx.workspace.name}</p>}
          <form action={logout}><button className="btn btn-quiet lg:-ml-3">Log out</button></form>
        </div>
      </aside>
      <main className="min-w-0 bg-page px-4 pb-28 pt-6 sm:px-6 lg:px-12 lg:pb-16 lg:pt-10"><div className="mx-auto max-w-6xl">{children}</div></main>
    </div>
  );
}
