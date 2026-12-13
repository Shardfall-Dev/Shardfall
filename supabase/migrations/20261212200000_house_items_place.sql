-- MP-08h-04, house contents (docs/design/HOUSING.md section 6, docs/server/HOUSING.md "Contents"): where a lock down or a secure
-- container stands on the house's floor. game.house_items was created empty by 20261211120000_player_houses.sql; this fills in the
-- place. Additive: two nullable columns (an item inside a secure container has no place of its own: null). Written only in a
-- character's item transaction, under the realm's epoch, with the character's own items (the item leaves the backpack in the same
-- commit it enters the house, and the other way round).
alter table game.house_items add column x real check (x is null or (x >= 0 and x < 100000));
alter table game.house_items add column y real check (y is null or (y >= 0 and y < 100000));
-- a container's contents are read with it
create index house_items_container_idx on game.house_items (container) where container is not null;
