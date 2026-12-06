-- PvP law online (owner decision 2026-12-06, docs/design/PVP_LAW.md): each character's criminal flag and murder counts, as
-- { flag: seconds left, counts: [seconds since each count] } (shared/law.js cleanState). Counts age only while the character is in
-- the world (time played), as the classic counts did. Written with the character's position. Additive: every existing character
-- starts innocent with no counts; no row is read or changed.
alter table game.characters add column if not exists law jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'game.characters'::regclass and conname = 'characters_law_object') then
    alter table game.characters add constraint characters_law_object check (jsonb_typeof(law) = 'object' and pg_column_size(law) <= 4096);
  end if;
end $$;
