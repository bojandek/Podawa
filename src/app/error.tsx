"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-md px-4 py-24"><h1 className="text-4xl font-extrabold">That did not load</h1><p className="mt-3 text-soft">Your drafts are safe. Try once more.</p><button className="btn btn-main mt-6" onClick={reset}>Try again</button></main>;
}
