-- MP-05-07, taming and pets online: a character's tamed pets are kept with the character (server/src/world/pets.ts PetRow:
-- id, type, hp, order, x, y, loyal), written with its position and read back when it enters the world. Additive: every
-- existing character starts with no pets; no row is read or changed.
alter table game.characters add column if not exists pets jsonb not null default '[]'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'game.characters'::regclass and conname = 'characters_pets_array') then
    alter table game.characters add constraint characters_pets_array check (jsonb_typeof(pets) = 'array' and jsonb_array_length(pets) <= 20);
  end if;
end $$;
