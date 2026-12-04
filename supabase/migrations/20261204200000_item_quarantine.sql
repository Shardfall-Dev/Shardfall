-- MP-02-05 Item integrity on load (docs/server/ITEM_INTEGRITY.md, risk R-13).
-- A stored item that no longer fits the rules (the shared adapter's checkStoredItem) is moved out of game.items into this
-- table when its character is loaded for play, in one statement, so it is never played and never saved again. Each move is
-- one row (an item quarantined twice is two rows); nothing here is read by the game. A GM reads it at GET /api/gm/quarantine
-- and decides by hand (restore, replace or let it go): there is no automatic way back.
-- Additive: a new table; no existing row is read or changed by the migration itself.
create table game.item_quarantine (
  id bigint generated always as identity primary key,
  item_id uuid not null,                    -- the id the row had in game.items
  character_id uuid references game.characters (id) on delete set null,
  realm_id text not null,
  container text not null,
  slot text,
  position smallint not null default 0,
  item_def text not null,
  qty integer not null,
  props jsonb not null default '{}'::jsonb,
  reason text not null check (length(reason) between 1 and 64),
  item_created_at timestamptz,
  quarantined_at timestamptz not null default now()
);
create index item_quarantine_character_idx on game.item_quarantine (character_id, quarantined_at);
create index item_quarantine_at_idx on game.item_quarantine (quarantined_at desc);

alter table game.item_quarantine enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.item_quarantine from %I', r);
    end if;
  end loop;
end $$;
