-- What everyone who played the beta keeps at launch (owner 2026-12-25, docs/server/BETA_KEEPSAKE.md): their characters' names, a
-- beta cape and a title. The launch realm is a fresh database, so the list travels between the two:
--   · on the beta realm, game.accounts says who earned it: first_played_at (the first time a character of the account was in the
--     world) and beta_email_key (a one-way code made from the confirmed e-mail address; the address itself is never written here).
--   · on the launch realm, game.beta_keepers holds the imported list, game.beta_names the names kept for each of them. A keeper is
--     tied to an account when somebody signs in there with the same confirmed address.
--   · game.characters.honour — what a character is honoured for ('beta'); it shows as a title and does nothing else.
-- Additive: nullable columns and two new tables; first_played_at is filled in for those who have played already.
alter table game.accounts add column if not exists first_played_at timestamptz;
alter table game.accounts add column if not exists beta_email_key text check (beta_email_key is null or beta_email_key ~ '^[0-9a-f]{64}$');
alter table game.characters add column if not exists honour text check (honour is null or honour in ('beta'));

update game.accounts a set first_played_at = p.at
  from (select account_id, min(created_at) as at from game.characters where last_played_at is not null group by account_id) p
  where p.account_id = a.id and a.status <> 'deleted' and a.first_played_at is null;
-- played, and every character deleted and purged since: only a character in the world uses up the Greenhand's time
update game.accounts set first_played_at = created_at where first_played_at is null and status <> 'deleted' and greenhand_s > 0;

create table game.beta_keepers (
  email_key text primary key check (email_key ~ '^[0-9a-f]{64}$'),
  first_played_at timestamptz not null,
  imported_at timestamptz not null default now(),
  account_id uuid unique references game.accounts (id) on delete set null,   -- null: has not come to this realm yet
  claimed_at timestamptz
);
create table game.beta_names (
  name_key text primary key,
  name text not null,
  email_key text not null references game.beta_keepers (email_key) on delete cascade
);
create index beta_names_keeper_idx on game.beta_names (email_key);

alter table game.beta_keepers enable row level security;
alter table game.beta_names enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.beta_keepers, game.beta_names from %I', r);
    end if;
  end loop;
end $$;
