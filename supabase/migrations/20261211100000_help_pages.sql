-- MP-08d, the help menu (docs/server/HELP.md): a player pages a Game Master (stuck, report a player, a bug, anything else) and
-- the server keeps the page in this queue with what it saw at that moment: where the character stood and the overhead lines
-- that player's own page had been shown in the last minutes (context.heard; never anything the player could not see).
-- A GM with the 'help' permission claims a page, goes to it and closes it with a note; every step is also an audit row.
-- One open page per character (help_pages_one_open). A self-help journey to a town ("I am stuck") is a closed row of its own
-- (self_help), which is also how its once-every-6-hours limit survives a restart.
-- Retention (server/src/gm/pages.ts purge, hourly): the heard lines of a closed page are erased 30 days after it closed and the
-- whole row 180 days after; an account's own pages go with the account when it is deleted.
-- Additive: a new table; no existing row is read or changed.
create table game.help_pages (
  id bigint generated always as identity primary key,
  realm_id text not null,
  account_id uuid not null,                 -- who paged (no foreign key: deleting the account deletes these rows by hand)
  character_id uuid not null,
  character_name text not null check (char_length(character_name) between 1 and 40),
  category text not null check (category in ('stuck', 'harass', 'bug', 'other')),
  text text not null default '' check (char_length(text) <= 400),
  about_id uuid,                            -- the character reported, when there is one
  about_name text check (about_name is null or char_length(about_name) <= 40),
  x real, y real, sect smallint,
  context jsonb not null default '{}'::jsonb check (jsonb_typeof(context) = 'object' and pg_column_size(context) <= 32768),
  self_help boolean not null default false,
  status text not null default 'open' check (status in ('open', 'claimed', 'closed', 'cancelled')),
  created_at timestamptz not null default now(),
  claimed_by uuid, claimed_at timestamptz,  -- the GM account that took it
  closed_by uuid, closed_at timestamptz,
  note text check (note is null or char_length(note) <= 1000),
  reply text check (reply is null or char_length(reply) <= 240)
);
create unique index help_pages_one_open on game.help_pages (character_id) where status in ('open', 'claimed');
create index help_pages_queue_idx on game.help_pages (status, created_at);
create index help_pages_account_idx on game.help_pages (account_id, created_at desc);
create index help_pages_about_idx on game.help_pages (about_id, created_at desc) where about_id is not null;

alter table game.help_pages enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.help_pages from %I', r);
    end if;
  end loop;
end $$;
