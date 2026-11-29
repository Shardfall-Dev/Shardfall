-- Server Living World, step 1 (docs/server/LIVING_WORLD.md): the world's own state, so a realm lives on through a restart.
-- One row per world system per realm ('core', 'population', later 'market', 'townsfolk', ...). data is the system's
-- snapshot and version is the system's own format number. The row with key '_owner' is not a system: its version is the
-- realm's epoch (the process that booted the realm last owns it; an older process's saves are refused) and its saved_at is
-- the last moment a server process saved this realm, which is how the next boot knows how long the world was away.
-- '<key>.rejected' keeps the last row a system could not restore, for inspection.
create table game.world_state (
  realm_id text not null references game.realms (id) on delete cascade,
  key text not null check (key ~ '^[a-z_][a-z0-9_.-]{0,47}$'),
  version integer not null check (version >= 1),
  data jsonb not null,
  saved_at timestamptz not null default now(),
  primary key (realm_id, key)
);
alter table game.world_state enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.world_state from %I', r);
    end if;
  end loop;
end $$;
