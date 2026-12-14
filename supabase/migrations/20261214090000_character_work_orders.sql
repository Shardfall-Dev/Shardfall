-- QA-013 (issue #492): a crafting work order's hour (docs/design/WORK_ORDERS.md, SBX-3), once an hour per craft and character,
-- as { craft: the hour taken (SF.WORK.slot) }. Written in the same transaction as the work_order item it gave (the character's
-- progress), so a restart within the hour does not offer the hour's order again, as the offline save's P.cx.wo already keeps it.
-- Additive: every existing character starts with no hour taken; no row is read or changed.
alter table game.characters add column if not exists work_orders jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'game.characters'::regclass and conname = 'characters_work_orders_object') then
    alter table game.characters add constraint characters_work_orders_object check (jsonb_typeof(work_orders) = 'object' and pg_column_size(work_orders) <= 1024);
  end if;
end $$;
