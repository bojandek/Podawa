# Pinkdraft

Write better LinkedIn posts, get people to read the draft before it goes out, and publish on schedule through LinkedIn's official API.

## Run it

Needs Node 22.9 or newer.

```bash
npm install
npm run seed     # optional demo data: demo@pinkdraft.test / demo-password
npm run dev      # http://localhost:3000
```

No database to install: without `DATABASE_URL` the app keeps an embedded PostgreSQL in `.data/`. Run the seed before starting the server, because only one process can open those files.

Copy `.env.example` to `.env.local` to switch on:

| What | Settings |
| --- | --- |
| AI writing | `OPENROUTER_API_KEY`; free models only, until `AI_PAID=on`. Optional `AI_MODELS` (order of models) and `ANTHROPIC_API_KEY` (direct backup, paid) |
| Automatic publishing | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` |
| Email: password links, confirmation, reminders | `RESEND_API_KEY`, `MAIL_FROM` |
| Paid plans | `PADDLE_*`, steps in `.env.example` |
| Production | `APP_URL`, `APP_SECRET`, `DATABASE_URL` |

Without an email key, `npm run dev` prints emails in the terminal, and a production server hides the features that need them. Without LinkedIn keys, a due post shows up under Today with the text ready to copy.

## Put it online

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/bojandek/Podawa)

`render.yaml` creates one web server and one PostgreSQL database on [Render](https://render.com), makes `APP_SECRET`, and connects the two. It asks for the OpenRouter key once. Add the other settings from `.env.example` later under Environment.

After the first deploy, register these addresses, with your own domain once you have one:

| Where | Address |
| --- | --- |
| LinkedIn app, redirect URL | `{APP_URL}/api/linkedin/callback` |
| Paddle, default payment link | `{APP_URL}/checkout` |
| Paddle, webhook | `{APP_URL}/api/paddle/webhook` |

Any other host that runs Node all the time and has PostgreSQL works too: `npm ci && npm run build`, then `npm start` with `APP_URL`, `APP_SECRET` and `DATABASE_URL`. A host that puts the app to sleep is no good, because posts would not go out on time.

Tables are created at first start. The web server publishes due posts and sends email. Pictures live in the database, up to 50 MB for a free workspace and 500 MB for a paid one, so watch the disk as customers arrive. When traffic grows, run more copies, or set `PUBLISHER=worker` and run `npm run worker` as its own process: each post is claimed once. `/api/health` answers 200 while the server reaches its database.

## Checks

```bash
npm run typecheck
npm test
TEST_DATABASE_URL=postgres://… npm test   # same tests on real PostgreSQL; empties that database
```

## Rules the product keeps

- A person approves the exact text before it is scheduled. Any edit cancels the approval.
- Pictures and their descriptions are part of the version, so changing one cancels the approval too.
- If LinkedIn gives no clear answer, the post is never sent again automatically. A person checks first.
- The plan always follows what Paddle says about the subscription. Webhooks only trigger a fresh look, so late or repeated ones do no harm.
- No automated likes, comments, follows or visits, and no use of LinkedIn sessions or cookies.
- Circles have no points, quotas or tracking of who engaged. See the note in `src/lib/circles.ts` before changing them.
- Text that other people wrote on LinkedIn is not sent to the AI.

## Where things are

- `src/lib`: rules and data. `posts.ts` approval and scheduling, `images.ts` pictures, `diff.ts` the comparison in History, `publisher.ts` the queue, `linkedin.ts` the API, `coach.ts` the writing checks, `ai.ts` the prompts, `llm.ts` the models and their backups, `plans.ts` limits and prices, `billing.ts` paid plans, `mail.ts` the email queue, `notify.ts` who hears about what.
- `src/app`: pages and server actions. `src/components`: interface.

The layout follows the Swiss style, contrast and form guidance from [ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (MIT). No code from it is included.
