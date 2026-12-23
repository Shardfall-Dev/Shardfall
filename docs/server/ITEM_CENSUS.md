# Saved item census

Use this QA helper on a disposable migrated database to answer “Where was this item at one committed instant?” It runs on one PostgreSQL connection in a read-only repeatable-read transaction. It has no repair path, web endpoint or connection defaults. A scan holds all observed stacks in memory, and a trace can scan the realm journal. Keep it off the gameplay path.

From a TypeScript test with a server fixture and a known lowercase UUID, use

```ts
import { itemCensus } from '../../tools/qa/item_census';

const report = await itemCensus(s.db, 'anniabreen', sid);
assert.deepEqual(report.invalid, []);
assert.equal(report.duplicates.size, 0);
assert.equal(report.places.get(sid)?.length, 1);
```

Omit the third argument to skip journal lookup. Inspect the following fields before interpreting a result.

- **places** groups saved occurrences by UUID, with definition, quantity, properties and a holder path. **duplicates** keeps every occurrence for IDs seen more than once, even within one container. Inspect the original rows before deciding which record is authoritative.
- **invalid** flags malformed lists, unsupported table snapshot versions, invalid IDs, excessive nesting and shared item rule failures. A partial scan can still find collisions. **absent** lists missing snapshots, which can be normal before first save. **rejected** lists retained restore failures for investigation. **quarantined** lists historical quarantine IDs separately. Neither archive counts as current custody.
- **untracked** lists anonymous raid goods, adventurer packs and kit, and merchant cargo when an ID is absent. Never reconstruct identity from matching item type or a maker string.
- **history** contains only journal lines explicitly naming the requested ID as sid or into. A merge can end a stack identity. Older crafting records can lack an output ID. This trace cannot certify origin, prove conservation or detect every lost item.

The scan includes character rows (including retained characters), houses, ground (piles, corpses, chests and ship holds), vendor goods, contract parcels, raid carry, adventurer pack and kit, merchant freight and nested items in properties. Contract requests describe desired goods. Currency balances, shop counters, in-memory transfers and other simulation aggregates are outside the scan. Use the existing [conservation tests](CONSERVATION.md) for supply accounting. Treat holder IDs and journal details as private.

Run `node --import tsx --test tests/server/item-census.test.ts` with the server test database configured. The fixture injects conflicting records and bad shapes in a disposable realm. A separate two-client test supplies tools and materials, fixes the craft roll and sets veteran status and combat positions. It checks an exceptional marked dagger after crafting, trade, death, looting and a fenced in-process restart. NPC scavenging and camp storage still require persistent identities and atomic writes.
