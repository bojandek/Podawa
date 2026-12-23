import Link from "next/link";
export default function NotFound() {
  return <main className="mx-auto max-w-md px-4 py-24"><h1 className="text-4xl font-extrabold">Nothing here</h1><p className="mt-3 text-soft">The page moved, or the link is wrong.</p><Link className="btn btn-main mt-6" href="/app">Go to your desk</Link></main>;
}
