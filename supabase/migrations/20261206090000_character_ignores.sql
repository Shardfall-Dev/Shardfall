-- MP-08a, ignoring another player's speech (docs/server/SOCIAL.md): each character's ignore list, [{ id, name }] (the ignored
-- character's id and its name when it was ignored), at most 100 entries (shared/protocol.js P.IGNORE_MAX). Written with the
-- character's position. Additive: every existing character starts with nobody ignored; no row is read or changed.
alter table game.characters add column if not exists ignores jsonb not null default '[]'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'game.characters'::regclass and conname = 'characters_ignores_array') then
    alter table game.characters add constraint characters_ignores_array check (jsonb_typeof(ignores) = 'array' and pg_column_size(ignores) <= 16384);
  end if;
end $$;
