-- Guest play (docs/server/GUESTS.md, owner 2026-12-25): one press puts a stranger in the online world, and the character is deleted
-- after 7 days unless the player adds an e-mail address.
--   · game.accounts.guest_until — set: a guest's account, gone after this moment (server/src/auth/guests.ts). Null: an ordinary one.
--     A guest's auth_subject is 'guest:' and random; adding an e-mail puts the Supabase user id there and clears guest_until.
--   · game.guest_starts — one row per guest made, with a keyed hash of the address, for the limits per connection. Kept 2 days.
--   · game.guest_claims — a guest asked for the confirmation e-mail: which Supabase user the guest's account goes to at its first
--     sign-in, on this device or another. tag tells whose sign-up settled the user's password (server/src/auth/signup.ts).
--   · game.account_addresses — from which addresses (keyed hashes, never the address) an account played in the last 30 days, so a
--     banned player does not come back as a guest a minute later.
-- Additive: one nullable column and three new tables; no existing row is changed.
alter table game.accounts add column if not exists guest_until timestamptz;
create index if not exists accounts_guest_idx on game.accounts (guest_until) where guest_until is not null;

create table game.guest_starts (
  id bigint generated always as identity primary key,
  addr text not null,
  wide text,                                 -- IPv6 only: the /48, which one customer may be given whole
  at timestamptz not null default now()
);
create index guest_starts_at_idx on game.guest_starts (at);

create table game.guest_claims (
  auth_subject text not null,
  account_id uuid not null references game.accounts (id) on delete cascade,
  tag text not null,
  created_at timestamptz not null default now(),
  primary key (auth_subject, account_id)
);
create index guest_claims_account_idx on game.guest_claims (account_id);

create table game.account_addresses (
  account_id uuid not null references game.accounts (id) on delete cascade,
  addr text not null,
  seen_at timestamptz not null default now(),
  primary key (account_id, addr)
);
create index account_addresses_addr_idx on game.account_addresses (addr, seen_at);
create index account_addresses_seen_idx on game.account_addresses (seen_at);

alter table game.guest_starts enable row level security;
alter table game.guest_claims enable row level security;
alter table game.account_addresses enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.guest_starts, game.guest_claims, game.account_addresses from %I', r);
    end if;
  end loop;
end $$;
