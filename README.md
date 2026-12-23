# Odziv

Write better LinkedIn posts, get people to read the draft before it goes out, and publish on schedule through LinkedIn's official API.

## Run it

Needs Node 22.9 or newer.

```bash
npm install
npm run seed     # optional demo data: demo@odziv.test / demo-password
npm run dev      # http://localhost:3000
```

No database to install: without `DATABASE_URL` the app keeps an embedded PostgreSQL in `.data/`. Run the seed before starting the server, because only one process can open those files.

Copy `.env.example` to `.env.local` to switch on:

| What | Settings |
| --- | --- |
| AI writing | `OPENROUTER_API_KEY`; optional `AI_MODELS` (order of models) and `ANTHROPIC_API_KEY` (direct backup) |
| Automatic publishing | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` |
| Email: password links, confirmation, reminders | `RESEND_API_KEY`, `MAIL_FROM` |
| Paid plans | `PADDLE_*`, steps in `.env.example` |
| Production | `APP_URL`, `APP_SECRET`, `DATABASE_URL` |

Without an email key, `npm run dev` prints emails in the terminal, and a production server hides the features that need them. Without LinkedIn keys, a due post shows up under Today with the text ready to copy.

## Production

```bash
npm run build && npm start   # web
npm run worker               # publishes due posts and sends waiting emails; needs DATABASE_URL and the same settings as the web server
```

Tables are created at first start. The worker can run in several copies: each post is claimed once. `/api/health` answers 200 while the web server reaches its database.

## Checks

```bash
npm run typecheck
npm test
TEST_DATABASE_URL=postgres://… npm test   # same tests on real PostgreSQL; empties that database
```

## Rules the product keeps

- A person approves the exact text before it is scheduled. Any edit cancels the approval.
- If LinkedIn gives no clear answer, the post is never sent again automatically. A person checks first.
- The plan always follows what Paddle says about the subscription. Webhooks only trigger a fresh look, so late or repeated ones do no harm.
- No automated likes, comments, follows or visits, and no use of LinkedIn sessions or cookies.
- Circles have no points, quotas or tracking of who engaged. See the note in `src/lib/circles.ts` before changing them.
- Text that other people wrote on LinkedIn is not sent to the AI.

## Where things are

- `src/lib`: rules and data. `posts.ts` approval and scheduling, `publisher.ts` the queue, `linkedin.ts` the API, `coach.ts` the writing checks, `ai.ts` the prompts, `llm.ts` the models and their backups, `plans.ts` limits and prices, `billing.ts` paid plans, `mail.ts` the email queue, `notify.ts` who hears about what.
- `src/app`: pages and server actions. `src/components`: interface.

The layout follows the Swiss style, contrast and form guidance from [ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (MIT). No code from it is included.
