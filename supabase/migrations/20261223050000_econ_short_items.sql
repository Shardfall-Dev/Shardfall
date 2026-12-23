-- PL-07-01 (docs/server/ECONOMY_LEDGER.md "Short items"): the economy journal's items take about a third of the room.
-- New rows may write an item as one short text, 'def|qty|sid|from|to|into' (server/src/world/ledgeritems.ts): '@' is the row's
-- actor, '~' and 22 characters is a UUID, an empty place is a field the item does not have. Nothing is left out, and every row
-- written before stays as it is: both forms are read by the view game.econ_log, whose items are always the long form.
-- No row and no column is changed or removed: functions, a view, two small indexes, and one large index swapped for a small one.

-- a short id back to its long form: '@' the actor, '~…' a UUID, also after a holder's prefix ('house:~…'); anything else as it is
create function game.econ_long(v text, actor uuid) returns text language sql immutable parallel safe as $$
  select case when v = '' then null when v = '@' then actor::text
    when v ~ '^([0-9a-z]*:)?~[A-Za-z0-9_-]{22}$' then left(v, -23) || encode(decode(translate(right(v, 22), '-_', '+/') || '==', 'base64'), 'hex')::uuid::text
    else v end
$$;
-- a UUID's short form, to look for one
create function game.econ_short(id uuid) returns text language sql immutable parallel safe as $$
  select '~' || translate(rtrim(encode(uuid_send(id), 'base64'), '='), '+/', '-_')
$$;
-- a row's items in the long form, whichever form each is written in
create function game.econ_items(items jsonb, actor uuid) returns jsonb language sql immutable parallel safe as $$
  select coalesce(jsonb_agg(case when jsonb_typeof(i.v) <> 'string' then i.v else (
      select jsonb_strip_nulls(jsonb_build_object('def', p.a[1], 'qty', p.a[2]::bigint, 'sid', game.econ_long(p.a[3], actor),
        'from', game.econ_long(p.a[4], actor), 'to', game.econ_long(p.a[5], actor), 'into', game.econ_long(p.a[6], actor)))
      from (select string_to_array(i.v #>> '{}', '|') as a) p) end order by i.n), '[]'::jsonb)
    from jsonb_array_elements(items) with ordinality i(v, n)
$$;

-- the journal to read items from: every column as in the table, the items always long
create view game.econ_log as
  select tx_id, seq, realm_id, at, written_at, op, actor, request_id, category, gold, moves, game.econ_items(items, actor) as items, detail
    from game.econ_journal;

-- everything that names one item, in the order it happened (a duplicated or lost item): the item's own id, a stack it went into,
-- or a detail that names it. Reads the whole journal once, so give it a time to start from on a big realm.
create function game.econ_trace(id uuid, since timestamptz default '-infinity') returns setof game.econ_log language sql stable as $$
  select l.* from game.econ_log l where l.tx_id in (select j.tx_id from game.econ_journal j where j.at >= since
      and (strpos(j.items::text, id::text) > 0 or strpos(j.items::text, game.econ_short(id)) > 0 or strpos(j.detail::text, id::text) > 0))
    order by l.seq
$$;

-- the Game Master's own rows (the list of compensations, and whether a request id was used) without reading the whole journal
create index econ_journal_gm_idx on game.econ_journal (seq desc) where op like 'gm.%';

-- rows are only ever added, in the order of seq, so a range index (about 0.3 MB for 5 million rows) finds 'since the last boot' as
-- well as the full index did (about 31 bytes for every row)
create index econ_journal_seq_idx on game.econ_journal using brin (seq) with (pages_per_range = 32, autosummarize = on);
drop index game.econ_journal_realm_seq_idx;

do $$
declare r text;
begin
  revoke all on function game.econ_trace(uuid, timestamptz) from public;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.econ_log from %I', r);
      execute format('revoke all on function game.econ_trace(uuid, timestamptz) from %I', r);
    end if;
  end loop;
end $$;
