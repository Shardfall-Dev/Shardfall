-- Which of our ads brought a guest (server/src/ops/steps.ts, docs/server/NEWCOMER_STEPS.md, 2026-12-26).
--   · game.accounts.came_by — 'a' or 'b', from the ad's link, so that the first visit and the first minutes of play can be counted for
--     each ad. Only day totals are kept (game.step_counts, as the steps 'open:a', 'world:b' and so on). Null for everybody else, and
--     null again once the player reached five minutes, after six days, or when the account is deleted.
-- Additive: one nullable column; no existing row is changed.
alter table game.accounts add column if not exists came_by text check (came_by in ('a', 'b'));
create index if not exists accounts_came_by_idx on game.accounts (created_at) where came_by is not null;
