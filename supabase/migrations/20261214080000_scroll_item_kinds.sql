-- QA #492 (campaign D): spell scrolls are item kinds named scroll.01 .. scroll.64 (src/rules.js, priced and sold in economy.json).
-- game.items and game.house_items only accepted ^[a-z0-9_]{1,40}$ / ^[a-z][a-z0-9_]{0,47}$, so a character holding a scroll could not be
-- saved ("saving items failed", retried for ever) and a scroll could not be locked down in a house. A full stop is now allowed inside
-- an item kind; nothing is renamed (saves, shops and quests keep the ids). The same constraints stay otherwise as they were.
alter table game.items drop constraint if exists items_item_def_check;
alter table game.items add constraint items_item_def_check check (item_def ~ '^[a-z0-9_.]{1,40}$');
alter table game.house_items drop constraint if exists house_items_item_def_check;
alter table game.house_items add constraint house_items_item_def_check check (item_def ~ '^[a-z][a-z0-9_.]{0,47}$');
