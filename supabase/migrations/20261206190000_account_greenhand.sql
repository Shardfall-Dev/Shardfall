-- The Greenhand standing (owner decision 2026-12-06, docs/design/GREENHAND.md, shared/greenhand.js): an account's first 5 hours of
-- play are protected (green name, creatures hold back, belongings kept at death, no harm from or to other players).
-- greenhand_s: seconds played as a Greenhand so far (counted by the world while a character of the account is in it and connected,
-- written with the character's position, never lowered); greenhand_end: null while it lasts, else why it ended.
-- Additive. A new account starts a Greenhand. Every account that already has a character (live or deleted) was playing before the
-- rule existed and starts as a veteran: no existing player is handed protection, and no character row or item is touched.
alter table game.accounts add column if not exists greenhand_s integer not null default 0;
alter table game.accounts add column if not exists greenhand_end text;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'game.accounts'::regclass and conname = 'accounts_greenhand_s_range') then
    alter table game.accounts add constraint accounts_greenhand_s_range check (greenhand_s between 0 and 18000);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'game.accounts'::regclass and conname = 'accounts_greenhand_end_known') then
    alter table game.accounts add constraint accounts_greenhand_end_known check (greenhand_end is null or greenhand_end in ('time', 'renounced', 'veteran'));
  end if;
end $$;
update game.accounts a set greenhand_end = 'veteran'
  where a.greenhand_end is null and exists (select 1 from game.characters c where c.account_id = a.id);
