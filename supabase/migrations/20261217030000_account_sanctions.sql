-- PL-11-01, bans, suspensions and mutes (docs/server/SANCTIONS.md). A Game Master puts one on an ACCOUNT (every character of
-- it), always with a reason; lifting one keeps the row (lifted_at, lifted_by, lift_reason), so the history stays readable.
--   · ban      — permanent (until is null): no sign-in, every session ended, every socket closed.
--   · suspend  — the same until a time.
--   · mute     — overhead speech and notice-board posts refused until a time (the player can still play and page a GM).
-- Enforced by the server: Sessions.create (sign-in), Sessions.lookup (every request and the sockets' periodic check) and the
-- gateway's speech; every apply and lift is also an audit row for the GM and for the account (game.audit_events).
-- Additive: a new table; no existing row is read or changed.
create table game.account_sanctions (
  id bigint generated always as identity primary key,
  account_id uuid not null references game.accounts (id) on delete cascade,
  kind text not null check (kind in ('ban', 'suspend', 'mute')),
  reason text not null check (char_length(reason) between 8 and 500),
  until timestamptz,                         -- null only for a ban (permanent)
  created_by uuid not null,                  -- the GM account (no foreign key: a GM account may go, the record stays)
  created_at timestamptz not null default now(),
  lifted_at timestamptz,
  lifted_by uuid,
  lift_reason text check (lift_reason is null or char_length(lift_reason) <= 500),
  check ((kind = 'ban') = (until is null)),
  check ((lifted_at is null) = (lifted_by is null))
);
create index account_sanctions_live_idx on game.account_sanctions (account_id, kind) where lifted_at is null;
create index account_sanctions_recent_idx on game.account_sanctions (created_at desc);

alter table game.account_sanctions enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.account_sanctions from %I', r);
    end if;
  end loop;
end $$;
