export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-6">
      <div className="h-10 w-56 rounded-lg bg-line" />
      <div className="space-y-px overflow-hidden rounded-xl border bg-line">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 bg-card" />)}</div>
    </div>
  );
}
