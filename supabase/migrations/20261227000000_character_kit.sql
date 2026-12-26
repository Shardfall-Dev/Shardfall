-- Gear sets and the restock list (docs/design/GEAR_SETS.md): what a character saved, as { sets: [{ n: name, it: { slot: [kind, item
-- id] } } | null], stock: [[kind, amount]] } (shared/loadout.js keeps it small and well formed). Only a list: it owns no item and
-- moves nothing; every press is checked against what the character holds. Written with the position save, like the hotbar.
-- Additive: every existing character starts with an empty one; no row is read or changed.
alter table game.characters add column if not exists kit jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'game.characters'::regclass and conname = 'characters_kit_object') then
    alter table game.characters add constraint characters_kit_object check (jsonb_typeof(kit) = 'object' and pg_column_size(kit) <= 65536);
  end if;
end $$;
