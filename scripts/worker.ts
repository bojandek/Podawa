import { startLoop } from "../src/lib/publisher";
import { getDb } from "../src/lib/db";

if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL. With the embedded database the web server publishes by itself.");
  process.exit(1);
}
const stop = startLoop();
console.log("[publisher] running");
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, async () => { stop(); await (await getDb()).close(); process.exit(0); });
