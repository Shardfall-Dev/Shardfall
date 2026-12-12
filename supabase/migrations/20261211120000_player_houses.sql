-- MP-08h-02, player housing (docs/design/HOUSING.md, docs/server/HOUSING.md): the houses placed in each realm, and (from MP-08h-04)
-- what lies inside them. A house row is written in the same transaction as the placing character's items (the deed leaves the
-- pack exactly when the house exists), under the realm's epoch (MP-02-01). Additive: no existing row or column is read or changed.
create table game.houses (
  id uuid primary key,
  realm_id text not null references game.realms (id),
  account_id uuid not null references game.accounts (id) on delete cascade,
  owner_id uuid not null references game.characters (id) on delete cascade,
  plan text not null check (plan ~ '^[a-z][a-z_]{0,31}$'),
  x integer not null check (x >= 0 and x < 100000),
  y integer not null check (y >= 0 and y < 100000),
  side text not null check (side in ('S', 'E', 'N', 'W')),
  name text not null check (char_length(name) between 1 and 32),
  lists jsonb not null default '{}'::jsonb check (jsonb_typeof(lists) = 'object' and pg_column_size(lists) <= 16384),   -- co-owners, friends, bans (MP-08h-03)
  upkeep jsonb not null default '{}'::jsonb check (jsonb_typeof(upkeep) = 'object' and pg_column_size(upkeep) <= 4096),  -- shared/housing.js fresh / pass (MP-08h-05)
  flags jsonb not null default '{}'::jsonb check (jsonb_typeof(flags) = 'object' and pg_column_size(flags) <= 4096),
  rev integer not null default 1 check (rev >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- one house per account (owner decision H-2, 2026-12-11), across every realm: the database refuses a second one even when two
-- server processes place at the same moment
create unique index houses_one_per_account on game.houses (account_id);
create index houses_realm_idx on game.houses (realm_id);

-- MP-08h-04 fills this: an item inside a house, loose, locked down or in a secure container
create table game.house_items (
  id uuid primary key,
  house_id uuid not null references game.houses (id) on delete cascade,
  item_def text not null check (item_def ~ '^[a-z][a-z0-9_]{0,47}$'),
  qty integer not null check (qty >= 1),
  props jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object'),
  state text not null default 'loose' check (state in ('loose', 'down', 'secure')),
  container uuid,
  access text check (access is null or access in ('owner', 'coowner', 'friend', 'anyone')),
  updated_at timestamptz not null default now()
);
create index house_items_house_idx on game.house_items (house_id);

alter table game.houses enable row level security;
alter table game.house_items enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.houses from %I', r);
      execute format('revoke all on game.house_items from %I', r);
    end if;
  end loop;
end $$;
