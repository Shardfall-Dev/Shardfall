-- Where newcomers stop, and what breaks in their browsers (server/src/ops/steps.ts, docs/server/NEWCOMER_STEPS.md, 2026-12-25).
--   · game.step_counts    — how often each step between opening the page and half an hour of play was taken, per day. Numbers only:
--     no account, address or anything else about a person. The row 'told' marks a day whose summary has been posted.
--   · game.browser_errors — errors players' browsers reported, one row per kind and day with a count. The text is cleaned of
--     addresses, links' queries and long codes before it is written, and no account or address is kept with it. Gone after 30 days.
-- Additive: two new tables; nothing that exists is changed.
create table game.step_counts (
  day date not null,
  step text not null,
  n integer not null default 0,
  primary key (day, step)
);

create table game.browser_errors (
  day date not null,
  kind text not null,
  build text not null,
  browser text not null,
  place text not null,
  message text not null,
  stack text not null,
  n integer not null default 0,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (day, kind)
);

alter table game.step_counts enable row level security;
alter table game.browser_errors enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.step_counts, game.browser_errors from %I', r);
    end if;
  end loop;
end $$;
