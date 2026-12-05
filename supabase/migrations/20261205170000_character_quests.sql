-- MP-05-10, the optional quests online (docs/server/QUESTS.md): each character's quest state, by quest id (the offline game's
-- Q().guild entries: s 'active' | 'done', the count of each step, the pieces made for a step). Written in the same transaction as
-- the character's items when a quest is accepted or claimed (so a reward is paid once), and with its progress otherwise. Additive:
-- every existing character starts with no quests; no row is read or changed.
alter table game.characters add column if not exists quests jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'game.characters'::regclass and conname = 'characters_quests_object') then
    alter table game.characters add constraint characters_quests_object check (jsonb_typeof(quests) = 'object' and pg_column_size(quests) <= 16384);
  end if;
end $$;
