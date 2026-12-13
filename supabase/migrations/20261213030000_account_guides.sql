-- UOR-9c, Greenhand guides (docs/server/GUIDES.md): a Game Master appoints a trusted player's account as a guide, who sees the
-- calls Greenhands make for a hand and may step once to their side. The flag is the account's (as the Greenhand standing is), set
-- and cleared only by a Game Master route (gm/guides.ts, audited gm.guide_appoint / gm.guide_revoke), never by the game client.
-- guide_since: when the account was made a guide (null: not one); guide_by: the Game Master's account that did it.
-- Additive: no account is a guide until one is appointed.
alter table game.accounts add column if not exists guide_since timestamptz;
alter table game.accounts add column if not exists guide_by uuid;
