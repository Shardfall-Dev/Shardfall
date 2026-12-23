/* A single committed view of saved item locations. QA only, never on a world tick.
   See docs/server/ITEM_CENSUS.md for coverage and limits. */
import type pg = require('pg');
import adapter = require('../../shared/game-rules-adapter');
import { UUID } from '../../server/src/world/ground';

const keys = ['ground', 'contracts', 'vendors', 'raids', 'adventurers', 'merchant'];
const rules = adapter.load();
interface Place { holder: string; def: string; qty: number; props: Record<string, unknown> }

export async function itemCensus(db: pg.Pool, realm: string, trace?: string) {
  if (trace !== undefined && !UUID.test(trace)) throw new Error('Invalid item UUID');
  const places = new Map<string, Place[]>(), invalid: string[] = [], untracked: Place[] = [];
  function list(value: unknown, where: string): any[] {
    if (Array.isArray(value)) return value;
    invalid.push(where + ' expected list');
    return [];
  }
  function add(holder: string, sid: any, def: any, qty: any, props: any = {}, legacy = false, slot?: string, depth = 0) {
    if (!props || typeof props !== 'object' || Array.isArray(props)) { invalid.push(holder + ' bad properties'); props = {}; }
    const why = rules.checkStoredItem({ item_def: def, qty, props, slot: slot ?? null, container: slot === undefined ? 'pack' : 'equip' });
    if (typeof def !== 'string' || why) invalid.push(holder + ' ' + (why || 'bad definition'));
    const place = { holder, def, qty, props };
    if (legacy && sid === undefined) untracked.push(place);
    else if (typeof sid !== 'string' || !UUID.test(sid)) invalid.push(holder + ' bad UUID');
    else {
      const group = places.get(sid) ?? [];
      group.push(place);
      places.set(sid, group);
    }
    if (props.items === undefined) return;
    if (depth >= 16) { invalid.push(holder + ' nesting limit'); return; }
    for (const child of list(props.items, holder)) {
      add(holder + '/' + sid, child?.sid, child?.id, child?.qty, child, false, undefined, depth + 1);
    }
  }
  function snapshot(key: string, data: any) {
    if (key === 'merchant') {
      for (const it of list(data?.cargo, key)) add(key, it?.sid, it?.id, it?.qty, it, true);
      return;
    }
    const rows = key === 'ground' ? data?.rows : key === 'contracts' ? data?.r : key === 'vendors' ? data?.v :
      key === 'raids' ? data?.carry : data?.list;
    for (const r of list(rows, key)) {
      if (!r?.id) invalid.push(key + ' missing holder');
      const holder = key + '/' + r?.id;
      if (key === 'ground') {
        if (!['c', 'b', 'p', 'h', 's'].includes(r?.k)) invalid.push(holder + ' unknown kind');
        for (const it of list(r?.it, holder)) {
          if (!Array.isArray(it)) { invalid.push(holder + ' bad tuple'); continue; }
          add(holder, it[0], it[1], it[2], it[3]);
        }
      } else if (key === 'contracts' || key === 'vendors') {
        if (key === 'contracts' && r?.k === 'c') continue; // order, not a parcel
        if (key === 'contracts' && r?.k !== 'o') invalid.push(holder + ' unknown contract');
        for (const it of list(r?.it, holder)) add(holder, it?.s, it?.d, it?.n, it?.p);
      } else {
        for (const it of list(key === 'raids' ? r?.items : r?.pack, holder)) add(holder, it?.sid, it?.id, it?.qty, it, true);
        if (key === 'adventurers' && r?.kit !== undefined) {
          for (const it of list(r.kit, holder)) add(holder + '/kit', it?.sid, it?.id, 1, it, true);
        }
      }
    }
  }

  const client = await db.connect();
  try {
    await client.query('begin isolation level repeatable read read only');
    if (!(await client.query('select 1 from game.realms where id = $1', [realm])).rowCount) throw new Error('Unknown realm');
    const items = await client.query(`select i.* from game.items i join game.characters c on c.id = i.character_id where c.realm_id = $1`, [realm]);
    for (const i of items.rows) add('character/' + i.character_id + '/' + i.container, i.id, i.item_def, i.qty, i.props, false, i.container === 'equip' ? i.slot : undefined);
    const houses = await client.query(`select i.* from game.house_items i join game.houses h on h.id = i.house_id where h.realm_id = $1`, [realm]);
    for (const i of houses.rows) add('house/' + i.house_id + '/' + (i.container ?? 'floor'), i.id, i.item_def, i.qty, i.props);
    const saved = await client.query('select key, version, data from game.world_state where realm_id = $1 and key = any($2::text[])', [realm, keys]);
    const absent = keys.filter(k => !saved.rows.some(r => r.key === k));
    for (const r of saved.rows) {
      if (r.version !== 1) invalid.push(r.key + ' unsupported version');
      else snapshot(r.key, r.data);
    }
    const rejected = (await client.query('select key from game.world_state where realm_id = $1 and key = any($2::text[])',
      [realm, keys.map(k => k + '.rejected')])).rows.map(r => r.key as string);
    const quarantine = await client.query('select item_id from game.item_quarantine where realm_id = $1', [realm]);
    const history = trace ? (await client.query(`select j.seq::text, j.tx_id, j.op, j.actor, line from game.econ_journal j
      cross join lateral jsonb_array_elements(j.items) line
      where j.realm_id = $1 and (line->>'sid' = $2 or line->>'into' = $2) order by j.seq`, [realm, trace])).rows : [];
    await client.query('commit');
    const duplicates = new Map([...places].filter(([, group]) => group.length > 1));
    return { places, duplicates, invalid, untracked, absent, rejected, history, quarantined: quarantine.rows.map(r => r.item_id as string) };
  } catch (e) {
    await client.query('rollback');
    throw e;
  } finally { client.release(); }
}
