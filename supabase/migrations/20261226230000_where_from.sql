-- Where new players come from (server/src/ops/arrival.ts, docs/server/NEWCOMER_STEPS.md, owner 2026-12-26).
--   · game.accounts.came_from    — the site or app that led to the game, by name only ('youtube', 'website', 'direct', a host name)
--   · game.accounts.came_country — the country as Cloudflare states it, two letters
--   · game.accounts.came_device  — 'phone', 'tablet' or 'computer'
--     Written once, when the account is made. Null again after 30 days and when the account is deleted. No address is kept.
--   · game.auth_flows.came_from  — the same name while a sign-up waits for its e-mail (the row is gone after two days)
-- Day totals go to game.step_counts as steps such as 'open:from:youtube', 'world:land:PL', 'open:on:phone'.
-- Additive: nullable columns; no existing row is changed.
alter table game.accounts add column if not exists came_from text check (length(came_from) <= 40);
alter table game.accounts add column if not exists came_country text check (came_country ~ '^[A-Z]{2}$');
alter table game.accounts add column if not exists came_device text check (came_device in ('phone', 'tablet', 'computer'));
alter table game.auth_flows add column if not exists came_from text check (length(came_from) <= 40);
create index if not exists accounts_came_from_idx on game.accounts (created_at) where came_from is not null;
