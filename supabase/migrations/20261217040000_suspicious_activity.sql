-- PL-03-06, the suspicious-activity log for moderators (docs/server/SUSPICIOUS_ACTIVITY.md, server/src/gm/watch.ts).
-- The server counts a few signals (gold and item gains, skill gains, trades, movement intents, rate-limited actions, failed
-- sign-ins, accounts per address) in sliding windows and writes one row here when one passes its limit. It never acts on its
-- own: a moderator reviews the row in the GM panel, marks it reviewed with a note, and may mute or suspend the account
-- (game.account_sanctions, PL-11-01). Every read and review is also an audit row for the GM (game.audit_events).
-- Addresses are kept only as a keyed hash (subject 'a:…'), never in the clear.
-- Retention (gm/suspicions.ts purge, hourly): a reviewed row goes 180 days after it was reviewed, an unreviewed one after a year;
-- an account's rows go with the account.
-- Additive: a new table; no existing row is read or changed.
create table game.suspicious_activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  signal text not null check (signal in ('gold_gain', 'item_gain', 'skill_gain', 'trade_churn', 'input_flood', 'action_flood', 'signin_failed', 'gm_signin_failed', 'accounts_per_ip')),
  severity text not null check (severity in ('high', 'review')),
  account_id uuid references game.accounts (id) on delete cascade,   -- null for an address seen only at sign-in
  character_id uuid,                                                  -- no foreign key: a deleted character's record stays readable
  subject text not null check (char_length(subject) between 1 and 80),   -- the character, account or hashed address counted
  value numeric not null,
  "limit" numeric not null,
  minutes integer not null check (minutes between 1 and 10080),
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object' and pg_column_size(detail) <= 16384),
  reviewed_at timestamptz,
  reviewed_by uuid,                                                   -- the GM account
  review_note text check (review_note is null or char_length(review_note) <= 1000),
  check ((reviewed_at is null) = (reviewed_by is null))
);
create index suspicious_activity_open_idx on game.suspicious_activity (at desc) where reviewed_at is null;
create index suspicious_activity_recent_idx on game.suspicious_activity (at desc);
create index suspicious_activity_account_idx on game.suspicious_activity (account_id, at desc);

alter table game.suspicious_activity enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.suspicious_activity from %I', r);
    end if;
  end loop;
end $$;
