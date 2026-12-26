-- Deeds (docs/design/DEEDS.md): what a character has done, how far along the rest is, and the title it wears for one, as
-- { m: counts, d: deed → when, w: title } (src/deeds.js SF.DEEDS keeps it small and bounded). Written with the character's progress.
-- Additive: every existing character starts with none recorded; no row is read or changed.
alter table game.characters add column if not exists deeds jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'game.characters'::regclass and conname = 'characters_deeds_object') then
    alter table game.characters add constraint characters_deeds_object check (jsonb_typeof(deeds) = 'object' and pg_column_size(deeds) <= 8192);
  end if;
end $$;
