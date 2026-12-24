/** Ordered, append-only. Never edit an entry that has shipped; add a new one. */
export const migrations: { id: string; sql: string }[] = [
  {
    id: "0001_init",
    sql: `
create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create table login_attempts (
  key text not null,
  at timestamptz not null default now()
);
create index on login_attempts (key, at);

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan text not null default 'free' check (plan in ('free','solo','pro','agency')),
  approval_policy text not null default 'team' check (approval_policy in ('team','owner_or_client')),
  created_at timestamptz not null default now()
);
create table memberships (
  workspace_id uuid not null references workspaces on delete cascade,
  user_id uuid not null references users on delete cascade,
  role text not null check (role in ('owner','editor','client')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create table invites (
  token_hash text primary key,
  workspace_id uuid not null references workspaces on delete cascade,
  role text not null check (role in ('editor','client')),
  expires_at timestamptz not null,
  used_at timestamptz
);

create table authors (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces on delete cascade,
  name text not null,
  headline text not null default '',
  timezone text not null default 'Europe/Sarajevo',
  voice jsonb not null default '{}',
  linkedin_sub text,
  linkedin_token text,
  linkedin_expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index on authors (workspace_id);

create table posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces on delete cascade,
  author_id uuid not null references authors on delete cascade,
  body text not null default '',
  topic text not null default '',
  status text not null default 'draft'
    check (status in ('draft','in_review','approved','scheduled','publishing','needs_manual','published','failed')),
  source text not null default 'app' check (source in ('app','import')),
  ai_assisted boolean not null default false,
  version int not null default 1,
  approved_version int,
  approved_by uuid references users on delete set null,
  review_note text not null default '',
  scheduled_at timestamptz,
  claimed_at timestamptz,
  published_at timestamptz,
  url text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on posts (workspace_id, updated_at desc);
create index on posts (status, scheduled_at);
create unique index posts_url_per_workspace on posts (workspace_id, url) where url is not null;

create table metrics (
  post_id uuid primary key references posts on delete cascade,
  impressions int not null check (impressions >= 0),
  reactions int not null default 0 check (reactions >= 0),
  comments int not null default 0 check (comments >= 0),
  reposts int not null default 0 check (reposts >= 0),
  updated_at timestamptz not null default now()
);

create table ideas (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces on delete cascade,
  title text not null,
  topic text not null default '',
  created_at timestamptz not null default now()
);
create index on ideas (workspace_id);

create table ai_usage (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces on delete cascade,
  kind text not null,
  at timestamptz not null default now()
);
create index on ai_usage (workspace_id, at);

create table circles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  about text not null default '',
  invite_code text not null unique,
  created_by uuid not null references users on delete cascade,
  created_at timestamptz not null default now()
);
create table circle_members (
  circle_id uuid not null references circles on delete cascade,
  user_id uuid not null references users on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create table circle_drafts (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circles on delete cascade,
  post_id uuid not null references posts on delete cascade,
  shared_by uuid not null references users on delete cascade,
  author_name text not null,
  body text not null,
  question text not null default '',
  reading_url text,
  shared_at timestamptz not null default now()
);
create index on circle_drafts (circle_id, shared_at desc);
create index on circle_drafts (post_id);
create table feedback (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references circle_drafts on delete cascade,
  user_id uuid not null references users on delete cascade,
  would_read boolean not null,
  body text not null,
  created_at timestamptz not null default now(),
  unique (draft_id, user_id)
);
`,
  },
  // Which model answered, to see how often the backups step in.
  { id: "0002_ai_model", sql: "alter table ai_usage add column model text;" },
  {
    id: "0003_mail_and_billing",
    sql: `
alter table users add column email_verified_at timestamptz, add column notify boolean not null default true;
create table email_tokens (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  kind text not null check (kind in ('verify','reset')),
  email text not null,
  expires_at timestamptz not null
);
create index on email_tokens (user_id);
-- A row lives only until the message is accepted, because it can hold a reset link.
create table outbox (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  subject text not null,
  body text not null,
  link_label text not null,
  link text not null,
  attempts int not null default 0,
  next_at timestamptz not null default now()
);
create index on outbox (next_at);

alter table posts
  add column review_by uuid references users on delete set null,
  add column scheduled_by uuid references users on delete set null;

alter table workspaces
  add column paddle_customer_id text,
  add column paddle_subscription_id text unique,
  add column paddle_transaction_id text,
  add column billing_status text,
  add column billing_period_end timestamptz,
  add column billing_ends_at timestamptz,
  add column billing_updated_at timestamptz;
`,
  },
  { id: "0004_no_home_region", sql: "alter table authors alter column timezone set default 'UTC';" },
  {
    id: "0005_images_history_slots",
    sql: `
create table post_images (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts on delete cascade,
  mime text not null check (mime in ('image/jpeg','image/png')),
  width int not null,
  height int not null,
  bytes int not null,
  data bytea not null,
  alt text not null default '',
  created_at timestamptz not null default clock_timestamp()
);
create index on post_images (post_id, created_at);
-- Earlier texts of a post, with the state each one had reached.
create table post_history (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts on delete cascade,
  version int not null,
  body text not null,
  status text not null,
  written_at timestamptz not null,
  kept_at timestamptz not null default now()
);
create index on post_history (post_id, version desc);
-- Weekly posting times: [{"day":0,"time":"09:00"}], Monday is 0, in the author's own time zone.
alter table authors add column slots jsonb not null default '[]';
alter table users add column steps_hidden boolean not null default false;
`,
  },
];
