-- Abeerdoom, the royal capital, is a starting town (CR.TOWNS in src/creation.js). The first constraint only listed the
-- five older towns, so creating an online character there failed. Additive: the old check is replaced by a wider one;
-- no row is read or changed, and every existing value still passes.
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'game.characters'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%starting_town%'
  loop
    execute format('alter table game.characters drop constraint %I', c);
  end loop;
  alter table game.characters add constraint characters_starting_town_check
    check (starting_town in ('abeerdoom', 'quay', 'vespar', 'mynoc', 'skara', 'moonglen'));
end $$;
