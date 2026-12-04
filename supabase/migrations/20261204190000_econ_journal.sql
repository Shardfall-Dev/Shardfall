-- MP-02-04 (docs/server/MP_BACKLOG.md, risk R-06): the economy journal, docs/server/ECONOMY_LEDGER.md.
-- Append-only: one row per economic transaction (a purchase, a sale, a lesson, a drop, a take, a death, loot, decay, a new
-- character's starter purse, a purge, an item command), written in the same database transaction as the change it records,
-- so a row exists exactly when its change was saved. gold is the change to the realm's money supply (+ a source, − a sink,
-- 0 a move between holders); moves is the gold each holder gained or lost (a character id, or 'ground'). The sum of gold
-- over a realm is its supply; the sum of moves per holder is that holder's gold.
-- Additive only: no existing row or column is read or changed. Old characters' gold is counted once, by the realm's
-- 'opening' row, written at the first boot after this migration.
create table game.econ_journal (
  tx_id uuid primary key,
  seq bigint generated always as identity,
  realm_id text not null references game.realms (id),
  at timestamptz not null,                       -- when it happened in the world
  written_at timestamptz not null default now(), -- when it was committed
  op text not null check (op ~ '^[a-z][a-z0-9_.]{0,39}$'),
  actor uuid,                                     -- the character that did it (no foreign key: the journal outlives a purge)
  request_id text check (request_id is null or length(request_id) between 16 and 64),
  category text check (category is null or category ~ '^[a-z][a-z0-9_]{0,31}$'),
  gold bigint not null default 0,
  moves jsonb not null default '{}'::jsonb check (jsonb_typeof(moves) = 'object'),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object')
);
create index econ_journal_realm_seq_idx on game.econ_journal (realm_id, seq);
create index econ_journal_actor_idx on game.econ_journal (actor, at desc) where actor is not null;
create index econ_journal_category_idx on game.econ_journal (realm_id, category) where category is not null;

-- append-only: a recorded transaction is never changed or removed (a later retention migration may replace this trigger)
create function game.econ_journal_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'game.econ_journal is append-only';
end $$;
create trigger econ_journal_append_only before update or delete on game.econ_journal
  for each row execute function game.econ_journal_append_only();
create trigger econ_journal_no_truncate before truncate on game.econ_journal
  for each statement execute function game.econ_journal_append_only();

-- sources and sinks by category, per realm
create view game.econ_totals as
  select realm_id, category, case when gold > 0 then 'source' else 'sink' end as kind,
         sum(gold) as gold, count(*) as transactions, min(at) as first_at, max(at) as last_at
    from game.econ_journal where category is not null group by realm_id, category, case when gold > 0 then 'source' else 'sink' end;

alter table game.econ_journal enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.econ_journal from %I', r);
      execute format('revoke all on game.econ_totals from %I', r);
    end if;
  end loop;
end $$;
