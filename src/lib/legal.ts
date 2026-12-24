import { APP } from "./brand";
import { aiTrains, paidAi } from "./llm";

/** The operator's own details. The pages say "draft" until all of them are set. */
export function operator() {
  const name = process.env.LEGAL_NAME, address = process.env.LEGAL_ADDRESS, email = process.env.CONTACT_EMAIL, since = process.env.TERMS_DATE;
  const day = since && /^\d{4}-\d{2}-\d{2}$/.test(since) ? new Date(`${since}T00:00:00Z`) : null;
  const ok = day && !Number.isNaN(day.getTime());
  return {
    name: name || "[legal name]", address: address || "[registered address]", email: email || "[contact email]",
    since: ok ? day.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "[date]",
    inForce: Boolean(name && address && email && ok),
  };
}
type Operator = ReturnType<typeof operator>;
export type Clause = [title: string, ...paragraphs: string[]];

/** Paddle does not accept a window shorter than 14 days, or conditions on it. */
export const REFUND_DAYS = 30;
const BUYER_TERMS = "https://www.paddle.com/legal/checkout-buyer-terms";

export const terms = (o: Operator): Clause[] => [
  ["Who you deal with", `${APP} is run by ${o.name}, ${o.address}. These terms are an agreement between you and ${o.name}. By creating an account or continuing to use ${APP} you accept them. If you use it for a company, you confirm that you may accept them on its behalf.`],
  [`What ${APP} does`, `${APP} is software for writing, reviewing, scheduling and measuring your own LinkedIn posts. It publishes only text that a person in your workspace has approved. It does not sell or trade reactions, and it does not write comments in your name. We do not promise reach, followers or sales.`, `${APP} is independent. LinkedIn does not own, run or endorse it.`],
  ["Your account", "You must be at least 18 and give a working email address. Keep your password to yourself. You are responsible for what the people you invite do in your workspace."],
  ["Your content", "Your posts, notes and numbers stay yours. You allow us to store and process them only as far as it takes to run the service for you. You confirm that you have the rights to what you put in, and that publishing it breaks no law and no rule of LinkedIn.", "When you share a draft with a circle, its members can read it. Treat other people's drafts as confidential."],
  ["AI", "AI features can produce text that is wrong, out of date or similar to what others receive. You are responsible for what you ask for, and for checking the result before you approve it. Do not rely on it as legal, medical, financial or other professional advice without a qualified person reviewing it. As far as the law allows, the text it writes for you is yours to use."],
  ["What is not allowed", `You may not use ${APP} for anything unlawful, or for spam, fraud, deception or impersonation. You may not use it for hate, harassment or publishing private details about others, for sexual content about a person without their consent, for deepfakes, or for malware. You may not infringe other people's rights, trade engagement, get around the AI's safeguards, probe or overload the service, or collect data from it automatically.`, `We may review content that is reported to us, and remove it when it breaks these terms. If something here infringes your rights, write to ${o.email} with a link or a description, the right you hold and how to reach you.`],
  ["Payment", `Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders. Paddle handles payment, tax, invoices, questions about orders, and returns. Its buyer terms also apply to your purchase: ${BUYER_TERMS}`, "Paid plans renew every month until you cancel. The price and any tax are shown before you pay. If we change the price, we tell you by email at least 30 days before it applies to you."],
  ["Cancelling", "You can cancel in Settings at any time. The plan stays on until the end of the month you paid for, then your workspace moves to the free plan. You can delete your account there too, after you cancel a running plan. Our refund policy covers getting money back."],
  ["Our software", `${APP}, its design and its code belong to ${o.name} or its licensors. You may use the service while your account is open. You may not copy or resell it.`],
  ["When things go wrong", "We work to keep the service running, but we cannot promise that it never stops or has no errors. LinkedIn and other services we depend on can change or fail. Check important posts yourself.", `As far as the law allows, ${o.name} is not liable for indirect loss or lost profit, and our total liability is limited to what you paid in the 12 months before the claim. Nothing here limits liability that cannot be limited by law, or takes away your rights as a consumer.`],
  ["Suspension", "We may suspend or close an account that seriously or repeatedly breaks these terms, is not paid for, or puts the service or other people at risk. Where we can, we tell you first and give you time to put it right and to download your data."],
  ["Changes and law", "If we change these terms in a way that matters to you, we email you at least 30 days before. If you do not agree, you can close your account before then.", `The law of the country where ${o.name} is registered applies. If you are a consumer, you keep the protection of the law where you live, and you can go to court there.`],
  ["Contact", `Write to ${o.email}.`],
];

export const refunds = (o: Operator): Clause[] => [
  [`${REFUND_DAYS} days, no reason needed`, `If you are not happy with a payment for ${APP}, you can get it back in full within ${REFUND_DAYS} days of paying. This goes for first payments and for renewals.`],
  ["How to ask", `Paddle, our reseller and Merchant of Record, handles refunds. Go to https://paddle.net, find your order with the email you paid with, and ask for a refund. You can also write to ${o.email} and we pass it on.`],
  ["When the money arrives", "It goes back to the card or account you paid with. How long that takes depends on your bank."],
  ["Refund or cancel", "Cancelling in Settings stops the next payment and keeps your plan until the end of the month. A refund returns the last payment."],
  ["Your legal rights", "This policy comes on top of the rights the law gives you where you live. It does not replace them."],
];

export const privacy = (o: Operator): Clause[] => [
  ["Who is responsible", `${o.name}, ${o.address}, runs ${APP} and decides how your data is used. Write to ${o.email} with any question about it.`],
  ["What we store", "Your name and email, your drafts with their earlier versions and pictures, your voice notes, the numbers you enter or import, and notes from your circles. For each login attempt we keep the email for 15 minutes, to stop people guessing passwords."],
  ["Why we may", "We use this data to give you the service you signed up for. Keeping the service secure is our legitimate interest. We keep payment records where the law asks us to. We do not use your drafts for advertising, and we do not sell data."],
  ["LinkedIn", "If you connect LinkedIn we receive your name, your member ID and permission to post. We never see your password. The access token is stored encrypted, lasts up to 60 days, and is used only to publish posts you approved and scheduled. Hidden data in photos, such as where they were taken, is removed in your browser before upload."],
  ["AI", `When you press an AI button, the draft and your voice notes go through OpenRouter to an AI model that writes the answer: ${paidAi() ? "Claude from Anthropic, or a backup from OpenAI or Google when it is unavailable" : aiTrains() ? "Particle from Particle AI, Nemotron from Nvidia or Intellect from Prime Intellect" : "GLM from Z.ai, Flint from Recursive or Gemma from Google"}. ${aiTrains() ? "These free models may keep what they receive and use it for training, so do not use the AI buttons on anything confidential." : "We ask OpenRouter to use only hosts that do not collect that data."} Drafts are not sent anywhere until you press one. AI text can be wrong, so check facts before you approve it.`],
  ["Payments", "Paid plans are sold by Paddle, our reseller and Merchant of Record. Paddle takes your card, adds tax and sends the invoice, and is responsible for that data itself. We never see your card number. We keep which plan you have and when it renews."],
  ["Email", "We email you a link when you confirm your address or forget your password, and a reminder when a post needs you. The reminders carry the first line of that post. Resend delivers our email. You can turn reminders off in Settings."],
  ["Circles", "Members of a circle see the drafts you share there, your name, and the notes people leave. They do not see your other posts or your numbers."],
  ["Where data goes", "The app and its database run at our hosting company, Render. OpenRouter, Paddle, Resend and LinkedIn receive only what is described above. Some of them work in the United States. Where the law requires it, such transfers rest on the EU's standard contractual clauses or another approved safeguard. We also hand over data when a law or a court orders us to."],
  ["How long we keep it", "As long as you have an account. Deleting it removes your workspace, its drafts, numbers and LinkedIn connection right away. Database backups that still hold it expire within days."],
  ["How we protect it", "Connections are encrypted. Passwords are stored only as a hash, and LinkedIn tokens are encrypted in the database. If a breach puts you at risk, we tell you."],
  ["Your rights", `Wherever you live, you can see, correct, download and delete your data in Settings, without asking us. You can also object to a use or ask us to limit it: write to ${o.email} and we answer within a month. You can complain to the data protection authority where you live.`],
  ["Cookies", "Two that keep you logged in and in the right workspace, and one more for a few minutes while you connect LinkedIn. No advertising or tracking cookies."],
];
