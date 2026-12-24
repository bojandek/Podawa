/** Fills an empty database with fictional demo data. Log in with demo@pinkdraft.test / demo-password */
import * as A from "../src/lib/accounts";
import * as C from "../src/lib/circles";
import { getDb } from "../src/lib/db";
import * as P from "../src/lib/posts";

// The demo addresses are made up, so nothing may be sent to them.
delete process.env.RESEND_API_KEY;
const db = await getDb();
if ((await db.q("select 1 from users limit 1")).length) {
  console.error("The database already has users, so nothing was changed.");
  process.exit(1);
}
const enter = async (name: string, email: string) => {
  const id = await A.register({ name, email, password: "demo-password", timezone: "Europe/Sarajevo" });
  return (await A.resolveSession((await A.openSession(id)).token))!;
};
const me = await enter("Mira Demo", "demo@pinkdraft.test");
const friend = await enter("Tarik Demo", "friend@pinkdraft.test");
await db.q("update users set email_verified_at = now()");
await db.q("update workspaces set plan = 'pro' where id = $1", [me.workspace.id]);
me.workspace.plan = "pro";
const [author] = await A.listAuthors(me);
await A.updateAuthor(me, author!.id, {
  name: "Mira Demo", headline: "Operations for small manufacturers", timezone: "Europe/Sarajevo",
  voice: { audience: "Owners of 20 to 100 person factories", tone: "Direct, warm, no hype", topics: ["Onboarding", "Pricing", "Hiring"], avoid: ["synergy"], samples: "", language: "English" },
});

await A.saveSlots(me, author!.id, [{ day: 1, time: "09:00" }, { day: 3, time: "09:00" }, { day: 4, time: "16:30" }]);

const topics = [["Onboarding", 2600], ["Pricing", 1700], ["Hiring", 1100]] as const;
const lines = ["The checklist that replaced our first-week meeting", "We raised prices and lost two clients. It was the right call", "I stopped asking candidates about their weaknesses", "Our best trainer is the person who joined last month", "A client asked for a discount. I sent the cost sheet", "Two interviews are enough"];
await P.importMetrics(me, author!.id, Array.from({ length: 18 }, (_, i) => {
  const [topic, base] = topics[i % 3]!;
  const d = new Date(Date.now() - (i + 2) * 3 * 86_400_000);
  d.setUTCHours(i % 2 ? 7 : 15, 30, 0, 0);
  const impressions = Math.round(base * (0.75 + ((i * 7) % 6) / 10));
  return { url: `https://www.linkedin.com/posts/demo-${i}`, date: d, text: lines[i % 6]!, topic, impressions, reactions: Math.round(impressions * 0.021), comments: Math.round(impressions * 0.006), reposts: Math.round(impressions * 0.002) };
}));

const at = (days: number, h: number) => { const d = new Date(Date.now() + days * 86_400_000); d.setUTCHours(h, 0, 0, 0); return d; };
const ready = [
  ["Our new hire found a mistake we had walked past for 4 years.\n\nShe asked why the packing list was printed twice. Nobody knew.\n\nNow every new person keeps a list of things that make no sense in week one. We read it together on Friday.", "Onboarding", 1],
  ["I showed a client our real costs last week.\n\nThe discount question went away. What replaced it was a better one: which part of this do you need first?", "Pricing", 3],
] as const;
for (const [body, topic, d] of ready) { const id = await P.createPost(me, author!.id, body, topic); await P.approve(me, id, 1); await P.schedule(me, id, at(d, 8)); }

const draft = await P.createPost(me, author!.id, "Last spring we took onboarding from 9 days to 3.\n\nThe fix was one checklist. The new person fills it in, not the manager.\n\nIt sounds small. But it is a game-changer, because the gaps show up on day one and somebody has to close them while the new person is still watching and still remembers what confused them.\n\nWhat would be the first line on yours?", "Onboarding");
const circle = await C.createCircle(me, "Factory writers", "People who write about small manufacturing");
await C.joinCircle(friend, (await C.getCircle(me, circle)).invite_code);
await C.shareDraft(me, draft, circle, "Would you read past the first line?");
const [d] = await C.circleDrafts(friend, circle);
await C.giveFeedback(friend, d!.id, true, "Yes, because of the numbers. The third paragraph runs long though. I would end it at “day one”.");
const [fa] = await A.listAuthors(friend);
const theirs = await P.createPost(friend, fa!.id, "We measured how long people look for tools.\n\n22 minutes per shift. The shadow board cost less than one of those shifts.");
await C.shareDraft(friend, theirs, circle, "Is 22 minutes clear without more context?");
await P.addIdeas(me, [{ title: "The supplier who told us not to buy from them", topic: "Pricing" }, { title: "What I got wrong about night shifts", topic: "Hiring" }]);
console.log("Ready. Log in with demo@pinkdraft.test / demo-password");
await db.close();
