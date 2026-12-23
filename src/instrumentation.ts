export async function register() {
  // With the embedded database only one process can hold the files, so publishing runs inside the web server.
  // With DATABASE_URL set, run `npm run worker` as its own process instead.
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.DATABASE_URL) return;
  const g = globalThis as { __odzivLoop?: () => void };
  const { startLoop } = await import("./lib/publisher");
  g.__odzivLoop ??= startLoop();
}
