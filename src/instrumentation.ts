export async function register() {
  // The web server publishes due posts and sends email by itself. Every post is claimed once, so several servers can do
  // this side by side. Set PUBLISHER=worker to leave it to `npm run worker` alone.
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.PUBLISHER === "worker") return;
  const g = globalThis as { __odzivLoop?: () => void };
  const { startLoop } = await import("./lib/publisher");
  g.__odzivLoop ??= startLoop();
  process.once("SIGTERM", g.__odzivLoop);
}
