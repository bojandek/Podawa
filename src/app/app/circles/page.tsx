import Link from "next/link";
import { createCircle, joinCircle } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Head } from "@/components/ui";
import { listCircles } from "@/lib/circles";
import { requireCtx } from "@/lib/session";

export default async function Circles() {
  const circles = await listCircles(await requireCtx());
  return (
    <>
      <Head title="Circles" sub="A few people who read each other's drafts before they go out. Nobody owes anybody a like, a comment or a favour." />
      {circles.length > 0 && <ul className="mb-10 divide-y rounded-xl border bg-card">{circles.map((c) => <li key={c.id}><Link href={`/app/circles/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-4 hover:bg-mint"><span className="min-w-52 grow"><span className="font-semibold">{c.name}</span>{c.about && <span className="hint block">{c.about}</span>}</span><span className="hint">{c.members} {c.members === 1 ? "member" : "members"}</span>{c.waiting > 0 && <span className="chip bg-pen">{c.waiting} to read</span>}</Link></li>)}</ul>}
      <div className="grid gap-8 md:grid-cols-2">
        <section><h2 className="mb-3 text-xl font-semibold">Start a circle</h2>
          <ActionForm action={createCircle} submit="Start it" busy="Starting" className="space-y-4">
            <label className="block"><span className="label">Name</span><input name="name" required maxLength={80} className="field" /></label>
            <label className="block"><span className="label">Who is it for?</span><input name="about" maxLength={300} className="field" placeholder="Founders selling to schools" /></label>
          </ActionForm></section>
        <section><h2 className="mb-3 text-xl font-semibold">Join with a code</h2>
          <ActionForm action={joinCircle} submit="Join" busy="Joining" button="btn btn-plain" className="space-y-4"><label className="block"><span className="label">Code</span><input name="code" required maxLength={20} autoCapitalize="characters" autoComplete="off" className="field uppercase" /></label></ActionForm></section>
      </div>
    </>
  );
}
