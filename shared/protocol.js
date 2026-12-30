/* Shardfall realtime protocol v1 — one definition for the game server (server/src/realtime) and the browser client
   (src/online.js; build.sh puts this file into the game). Pure, no DOM, no network: UMD (CommonJS in node, SF_PROTOCOL in
   the browser).
   Envelope (JSON text frames): { v: PROTOCOL_VERSION, type, id?, seq?, p }
     v     protocol version; a mismatch is refused with 'protocol_mismatch'
     type  message type (below)
     id    client request id (1–64 chars), echoed on the reply
     seq   server → client: a per-connection sequence number, +1 per message, so the client can detect a gap and resync
           (the wire always carries them in order: an immediate reply first sends what was queued before it; a resync is
           answered from the live actor — snapshot { live: true, you, character, presence }, then inv and actor.enter again)
     p     payload object
   v2 (Server Movement v1): the server simulates walking. The client sends movement *intents* (move: a direction, how far the
   stick is pushed, sprint) for each 50 ms step; the server applies at most one per tick per character with the game's own
   speeds and collision (shared/movement.js, shared/collision.js) and answers with authoritative positions (state) for the
   characters near you (interest management: actor.enter / actor.leave). Messages that would make the client authoritative over
   anything else (combat, items, gold, skills, stats) are still refused with 'not_authoritative'.
   v3 (Server Creatures v1): creatures live on the server and share the interest grid. actor.enter carries kind: 'player'
   (a character, as in v2) or 'creature' ({ nid, type, name, x, y, sect, speed, hp, max }); creatures move in state like
   characters and leave with actor.leave. welcome carries the world clock ({ hour, dayMinutes, period }). Clients still send
   only hello, ping, resync and move.
   v4 (Server Combat v1): fights are the server's. A client may arm on a creature (target { nid }) or stand down (target
   { nid: null }), and as a ghost ask to be restored (resurrect { at: 'shrine' | 'bound' }; alive beside a shrine, { at: 'bind' } binds the soul there); it never sends a swing, a hit or
   damage. The server swings when the timer, reach and sight allow and tells everyone in view what happened (combat
   { k: 'tele' | 'hit' | 'miss' | 'parry' | 'whiff' | 'death' | 'res' | 'refused', a, t, dmg, hp, … }); you learn what you
   learned (gain { skill, value, stat?, statValue? }); state.you carries hp, hpMax, ghost and armed.
   v5 (Server Items v1): items are the server's. A client names an item by its server id (a UUID) in one command,
   item { op: 'equip' | 'unequip' | 'drop' | 'take' | 'takeall' | 'split' | 'merge' | 'mergeall', item?, into?, slot?, qty?, from? }
   (from: the nid of remains); refusals come back as combat { k: 'refused', what: 'item', reason } with the request id. The server
   answers with your inventory (inv { pack, equip, bank }), announces remains (actor.enter kind 'remains' with their items),
   updates them (remains { nid, items }), and tells those in view about a changed look (combat { k: 'look', t, equip }), a broken
   piece (k: 'broke') and arrows (k: 'shot' | 'wide' | 'blocked').
   v6 (Server Economy v1): banks and shops are the server's. The offline game's bankers and shopkeepers arrive as
   actor.enter kind 'npc' ({ nid, x, y, role, name, counter: 'bank' | 'shop', town }). Beside one (4 tiles) a client sends
   counter { op: 'open' | 'buy' | 'sell' | 'deposit' | 'depositgold' | 'depositworn' | 'withdraw', at, itemDef?, item?, slot?, qty? }
   (withdraw with qty takes that many of a stacking item out of the bank: 1 to the stack, split and moved in one step, #492)
   (at: the keeper's nid; itemDef: what to buy, from that shop's stock; item: a server id from your backpack, or your bank to
   withdraw). Never a price or an amount of gold. A keeper of kind 'talk' (the court) answers open with words only, aud: which
   audience of the king this is; the welcome's givers list the quest givers' names and places. The server answers counter { nid, kind, name, role, stock?, offers?, bank?,
   gold } (a shop's stock with prices and what it pays for each backpack item by id, or your bank; MP-04-01: each stock row also { have, left? }, the shelf and its label) and inv; refusals come back as
   combat { k: 'refused', what: 'counter', reason } with the request id.
   v7 (Server Trainers v1): teachers keep their posts too (actor.enter kind 'npc' with counter 'trainer'), and any keeper whose
   role teaches gives lessons: counter { op: 'train', at, skill } (skill: one of that role's skills). The server decides how far
   the purse goes and takes the gold; the counter view carries lessons [{ skill, value, to?, price?, reason? }], and the new value
   arrives as gain { skill, value, lesson: { from, price, full, keeper } }. Since build vNEXT (owner, 2026-12-03) train may carry
   upTo: the skill value in tenths the player chose to reach (never a price or a number of points; the server clamps it to the
   trainer's 33.0 and the 700 cap, prices it and gives it only if the purse pays for all of it). Without upTo the purse decides.
   v8 (Server Stability v1, build v0.81): war mode is the server's too. war { on: true | false } takes or leaves the combat stance;
   arming (target { nid }) takes it as well, leaving it stands the attack down, and nothing is swung from peace. state.you carries
   war. Peace is the default on entering the world and is never saved.
   Release compatibility (MP-01-02, no protocol bump): hello carries release { build?, rules } (the browser's SF_RELEASE, written by
   build.sh from tools/release-manifest.js). The server refuses a hello whose rules hash differs from its own, or that has none,
   with error 'release_mismatch' and close 4005, before the character joins, so a mismatched page can send no gameplay command.
   welcome carries release { build, protocol, rules, world, commit } for the client's own check. The build id is for display;
   compatibility is protocol + rules hash.

   Since build v0.162 (MP-02-03, acknowledge after commit; no version change: older clients ignore the new combat kinds): an
   item or counter command that is applied is confirmed with combat { k: 'saved', what } and the request id once the database
   holds it; if the write fails the client hears combat { k: 'unsaved', what, reason } at once, then { k: 'saved', late: true }
   when the retry commits. With no confirmation before a disconnect the client cannot know: the character's
   welcome after reconnecting shows what the server holds. While a character has an
   unconfirmed command its next one waits; while a failed write is being retried they are refused ("still saving"). A request
   id of 16 or more characters is a retry key: the same command sent again with it (after a reconnect) is answered with its
   outcome and never applied twice while this server process runs (across a restart: MP-02-04). A takeall that stops part-way
   answers { k: 'refused', partial: true, reason } and is then confirmed like any change.

   Since build vNEXT (MP-05-01b, doors; no version change: client and server always share a build, MP-01-02): doors are the
   realm's. The world (shared/collision.js) carries every doorway by index; a client asks door { i, open } (open: the state it
   wants) and the server answers everyone near with door { i, open, by? } (by: the nid of who used it, unless hidden) and anyone
   farther, when they come near, with door { i, open, late: true } (PL-05-06). A refusal comes
   back as combat { k: 'refused', what: 'door', reason }. welcome and a live resync snapshot carry doors: the indices of the
   doors that stand closed. Closed doors block walking on the server and in the client's prediction alike.

   Since build vNEXT (MP-03-03, private contents; no version change, the release rules hash keeps old pages out): remains are
   announced without their items (actor.enter kind 'remains' carries full: true | false, whether anything lies in them; letter: true, to the one whose kill it was and nobody else,
   while their errand's own thing is on it, also in a later remains { nid, full, letter }), and
   remains { nid, full } tells everyone in view when that flips. A client looks inside with item { op: 'open', from } within
   3 tiles, with the same right as taking (its own body, loot, piles); the answer is remains { nid, full, items, open: true },
   and while it stays within reach (and after any take) it gets remains { nid, full, items } on every change. Opening changes
   nothing and is never confirmed with 'saved'; a refusal is combat { k: 'refused', what: 'item', reason }.
   Since build vNEXT (ground items, owner 2026-12-19, src/rules.js SF.GROUND; no version change): every drop is a pile of its own, and
   a pile holding exactly one thing carries one: [item id, qty] in actor.enter and in remains { nid, full, one } whenever that thing or
   its count changes, so every client draws it as its backpack picture; a client picks it up with item { op: 'takeall', from }.
   A rare spot's find (pile kind 'rare', server/src/world/rarespots.ts) is such a pile.
   MP-05-04 (gathering online; the welcome's authoritative.gathering says the server does it): a client names a tile with
   gather { op: 'start' | 'survey', x, y } (a tree, a rock face, a forage ground, or water to fish in) or ends what it is doing with
   gather { op: 'stop' }. The server answers gather { k: 'start', op, skill, x, y, tier, wait, dur, node? } when the task begins,
   gather { k: 'stroke', skill, x, y, hit, item, qty, mat, rare, q, shards, shardsLost, broke, full, node, exhausted } when a
   stroke resolves (the next one starts by itself while you stand still), gather { k: 'survey', x, y, gen, id, n, max } and
   gather { k: 'stop', reason? } when it ends; refusals are combat { k: 'refused', what: 'gather', reason }. Everyone in view is told
   when a node is emptied or comes back: combat { k: 'node', x, y, empty }; and when somebody near begins, changes or ends work, crafting too: combat { k: 'toil',
   l: [[nid, skill, x, y] | [nid, craft] | [nid]] } (and wk in a player's actor.enter). Never an item, an amount or a skill value from the client.
   MP-05-04b / MP-05-05b (carving and campfires, docs/server/CAMPING.md): item { op: 'carve', from } carves a creature's remains
   beside you; gather { op: 'camp' } makes camp, lights kindling or cuts it (game.js campUse). The worker hears gather { k: 'start',
   op: 'carve' | 'kindling', x, y, dur, from? }, then gather { k: 'carved', from, mon, items, left } or { k: 'kindling', qty, left },
   or gather { k: 'stop', reason? }; the camp's news is gather { k: 'camp', ph, ... }. Everyone in view: combat { k: 'carved', t }
   and combat { k: 'campfire', x, y, on, by? }; the fire-pit tile reaches the whole realm as tiles.
   MP-05-05 (crafting online; the welcome's authoritative.crafting says the server does it): a client names a recipe of the game's
   registry with craft { op: 'make', rid, n, mat?, sec?, mark? } (n attempts, 1-20; mat and sec the materials the recipe lets you
   choose; mark: put your maker's mark on exceptional pieces), a piece to mend with craft { op: 'repair', item } (an item id in
   the backpack or worn), or ends the work with craft { op: 'stop' }. The server answers craft { k: 'start', op, rid?, item?, left,
   made, wait, dur } when an attempt begins, craft { k: 'made', rid, success, exceptional, item, lost, broke, left, made, mana? }
   when it resolves (item { itemDef, qty, props } on success; lost [{ itemDef, mat, qty }] on a failed roll), craft { k: 'repaired',
   item, itemDef, success, maxc, lost } and craft { k: 'stop', reason? } when the work ends; refusals are combat { k: 'refused',
   what: 'craft', reason }. The station, the inputs, the odds and the result are the server's: never an item or an amount made.

   Since build vNEXT (MP-05-03, bandages, potions and food; no version change): using an item is an item op (a message of
   type 'use' stays reserved and refused): item { op: 'use', item, on? } (item: a backpack item's server id; on: the nid of another character, for a bandage;
   without it a bandage treats yourself). It is confirmed with 'saved' like any item change. The user hears
   combat { k: 'use', id, ph: 'begin' | 'slip' | 'done' | 'poisoned' | 'poisonfades', msg?, kind?, dur?, t?, amt? } (id: the item kind;
   msg: the line to show), a patient someone else bandages hears ph 'tended' / 'done'; everyone in view sees
   combat { k: 'heal', a, t, amt, hp } (health given), { k: 'cured', a, t } and { k: 'poison', t, dmg, hp } (a poison tick), and a
   ghost brought back by a bandage as { k: 'res', t, name, by }.
   Since build vNEXT (MP-05-03b, no version change): a cinder flask is thrown at the ground with item { op: 'use', item, x, y }
   (x, y: the world point, within 9 m and in sight); everyone in view sees combat { k: 'flask', a, x, y, r, fuse } as it flies and
   combat { k: 'boom', a, x, y, r } when it bursts (each creature it burns: combat { k: 'wound', why: 'flask' }). A creature's venom
   reaches the bitten character as combat { k: 'use', id: 'poison', ph: 'poisoned', tier, msg }. The hotbar is kept by the server:
   hotbar { slots } (at most P.HOTBAR_SLOTS entries, each null, { k: 'item' | 'spell' | 'act', id } or, controls C7, { k: 'eq', id, ref }:
   a shortcut to one item of this character's, ref its item id; the server only keeps it, every use is an ordinary item equip) replaces it; it is saved
   with the character and comes back as character.hotbar in the welcome. Since build vNEXT it may carry locks { str, dex, int }
   (each 'raise' | 'hold' | 'lower'), the attribute locks, sent when the player changes one and given back as character.statLocks,
   and skills { <skill>: 'raise' | 'hold' | 'lower' }, the skill locks changed on the Skills window (kept in character.skills). Refusals: combat { k: 'refused', what: 'hotbar', reason }.
   Since build vNEXT (gear sets and restocking, docs/design/GEAR_SETS.md; no version change; the welcome's authoritative.kit says
   the server does it): kit { sets, stock } replaces the character's saved helpers (sets: at most P.KIT_SETS, each null or { n, it:
   { slot: [item kind, item id] } }; stock: at most P.KIT_STOCK rows [item kind, amount]), kept with the character and given back as
   character.kit. It is only a list: nothing happens until a press. It may carry macros (at most P.KIT_MACROS, each null or { n, s:
   [action id] }, docs/design/MACROS.md): kept and given back, never run here; a press of one sends its one step's ordinary command. item { op: 'dress', items } puts those pieces (ids) on from the
   backpack, each by the ordinary equip rules, refused within 10 s of a fight; the answer is combat { k: 'kit', op: 'dress', on: [ids],
   worn, gone, refused: [[id, why]] } and inv. counter { op: 'restock', at, stock } at a bank tops the backpack up from the bank box:
   combat { k: 'kit', op: 'restock', got: [[kind, n]], short: [[kind, n, 'bank' | 'heavy']], full }, then counter and inv.
   Since build vNEXT (MP-05-09b, dungeon chests, traps, mimics and levers; no version change; the welcome's
   authoritative.chests says the server does it): the world's chests (server/data/resources.json chests) are the realm's. A
   client beside one sends chest { op: 'open', x, y } (the chest's tile): a locked chest needs a lockpick and starts the pick
   (chest { k: 'pick', x, y, dur }, ended by moving, chest { op: 'stop' } or chest { k: 'stop', reason? }); a picked lock lifts
   the lid: a trap on it fires (everyone in view: combat { k: 'trap', x, y, t, how: 'boom' | 'needle', dmg? }) and the loot lies
   in remains at the chest (actor.enter kind 'remains' with chest: true), opened for the picker at once (remains { nid, full,
   items, open: true, chest: true }); an open chest is reopened the same way and looted with item take / takeall like any
   remains. It relocks, with a new trap roll, when its remains decay (10 minutes). A mimic chest wakes as a mimic instead.
   lever { i } throws Liar's Keep's reveal lever i (resources.json devices.levers). What the realm's ground looks like where a
   device changed it is tiles { set: [[x, y, t], …] } to the whole realm (a mimic's chest gone and back, a false wall opened),
   and the welcome carries tiles: the same list; the client's prediction walks on it as the server does. Refusals are
   combat { k: 'refused', what: 'chest' | 'lever', reason }.
   Since build vNEXT (MP-05-09c, no version change): chest { op: 'search' } is Detecting Hidden (chest { k: 'pick', job:
   'search', dur }, then chest { k: 'found', ok, r, list: [[x, y, power, mimic?], …] }: the chest traps and mimics this character
   found); chest { op: 'untrap', x, y } is Remove Trap on a trap the character found (chest { k: 'pick', job: 'disarm', x, y,
   dur }, then chest { k: 'disarmed', x, y }, a sprung trap, or chest { k: 'stop', reason }); trying a mimic the character
   found answers chest { k: 'breathes', x, y } once before it wakes.
   Since build vNEXT (MP-05-09d, no version change; authoritative.chests covers it): fixture { i } uses dungeon fixture i
   (resources.json fixtures.list: Gilt Maw's hoard piles, Sorrowstone's tombs and mourning shrines, Wyrmhold's cages and
   offering bowls) beside you. Its user gets fixture { k: 'took', i, gold, goods: [[item, qty], …], left, warn?, curse?, mourn? }
   (left: what the pack could not hold lies in a pile there), fixture { k: 'prayed', i, was } at a shrine, or fixture { k: 'empty',
   i, msg } at a used one; everyone in view sees combat { k: 'fixture', i, kind, by, woke: [[nid, type], …] } (the creatures it called)
   and combat { k: 'banished', t } when a bowl's bound daemon is pulled back; everyone in the realm hears fixture { k: 'state', i,
   used } and the welcome and a resync carry fixtures: [i, …] (the used ones). Refusals: combat { k: 'refused', what: 'fixture', reason }.
   Since build vNEXT (MP-05-06b, Rune Gate; no version change): a Rune Gate opens for the whole realm, told to everyone in it as
   combat { k: 'gate', id, a: [x, y], b: [x, y], ttl, by } (ttl: seconds left); the welcome and a resync carry gates: [{ id, a, b,
   ttl }]. A character standing in a mouth sends gate { id } to step through; the move is seen as spell { …, from, to, end, gate }.
   Refusals: combat { k: 'refused', what: 'gate', reason }.
   Since build vNEXT (MP-05-06b, the fields; no version change): a wall cast at a point (cast { op: 'release', x, y }) is the realm's,
   told to everyone in it as combat { k: 'field', id, sid, kind, segs: [[x, y, i], …], ttl, by }; Dispel Field takes one segment
   away (combat { k: 'unfield', id, x, y, by }) or closes a gate mouth (combat { k: 'gateshut', id, m, by }; a gate's record carries
   shut: ['a' | 'b']). The welcome and a resync carry fields: [{ id, sid, kind, segs, ttl, by }]. What a wall does to someone in it
   is combat { k: 'fieldhit', f, t, kind, dmg?, poison?, bound?, resisted? }. Solid walls (stone, aether) block walking in the
   prediction too (SF_COLLISION.setFields).
   Since build vNEXT (MP-05-07, taming and pets; no version change; the welcome's authoritative.pets says the server does it):
   pet { op: 'tame', nid } starts Animal Taming on a creature (pet { op: 'stop' } or moving ends it); pet { op: 'follow' | 'stay',
   nid? } and pet { op: 'attack', nid?, at } command one of your pets (nid) or all of them (at: the creature to attack);
   Rare coats (owner 12-19, shared/rarehues.js; no version change): a creature's actor.enter may carry hue (its rare coat; its name already
   says it), the pets' rows and stable/trade views carry it, a rider's player payload and combat { k: 'ride' } carry rh (the ridden horse's
   coat), combat { k: 'pet', ph: 'tamed' } carries hue; an older client ignores them and draws the ordinary coat.
   The ordinary coat (12-26; no version change): a pet's actor.enter carries coat (a number kept for its life), a rider's payload and
   combat { k: 'ride' } carry rc (the ridden horse's), a creature's remains carry coat and hue; without it the coat comes from the nid.
   pet { op: 'guard' | 'halt', nid? } (controls C14, shared/petorders.js; no version change): guard, follow you and go for whoever
   attacks you; halt (the window's Stop), drop the target and stand passive until the next order. pet { op: 'release', nid } lets one go. The owner hears combat { k: 'pet', ph: 'taming' | 'stop' | 'failed' | 'tamed' | 'order'
   | 'unseen' | 'balked' | 'released' | 'died', t?, dur?, type?, order?, at?, angry?, msg? }. A pet is a creature (actor.enter kind
   'creature' with owner, ownerName, order, loyal); its blows and death reach everyone in view as any creature's. The welcome's
   character.pets lists the saved pets. Refusals: combat { k: 'refused', what: 'pet', reason }.
   SBX-14: pet { op: 'revive' } calls back the first spirit of a bonded pet (ph 'reviving' then 'revived' { ok }), pet { op: 'free' }
   lets it go (ph 'freed'); a pet that bonds is told ph 'bonded', a bonded one that dies ph 'died' { ghost: true }.
   Since build vNEXT (MP-05-07b, pet care; no version change): pet { op: 'feed', nid } feeds a pet of yours from the pack, pet { op:
   'vet', nid } bandages one (3 s; pet { op: 'stop' } ends it), pet { op: 'lore', nid } studies any creature, pet { op: 'herd', nid,
   x, y } sends a wild animal to a spot (a crook needed). The owner hears combat { k: 'pet', ph: 'fed' | 'treating' | 'treated' |
   'lore' | 'herd' | 'mood' | 'wild', t?, food?, loyal?, dur?, cure?, cured?, amt?, ok?, hungry?, msg?, and for lore: type, name,
   hp, max, str, dex, armor, exact, diet, min }. The pet rows carry fedAgo (seconds in the world since its last meal).
   Since build vNEXT (MP-05-06b, the summons; no version change): a summon is called at a point (cast { op: 'release', x, y }; the
   controlled ones within 2 m, the 'adjacent' target) and seen as combat { k: 'conjure', a, t, id, x, y, wild?, ttl }; it is a
   creature whose actor.enter carries owner, ownerName, summon (the spell id), wild? and ttl, commanded with pet { … } like a pet
   (a wild one hears nobody). Banish Summon names a summon (nid), Mass Banishment an anchor (nid) or a point; everyone in view sees
   combat { k: 'spell', …, banished: [nid, …], held: [nid, …] } and combat { k: 'banished', t, why: 'banished' | 'faded', name }.
   Since build vNEXT (MP-05-10, the optional quests; no version change): at a quest's giver (a keeper whose counter view carries
   quests: the character's quest state) a client sends counter { op: 'quest', at, quest, act: 'accept' | 'claim' | 'more' }; it is
   confirmed after commit like any counter command. The character hears combat { k: 'quest', ph: 'accepted' | 'done' | 'more' |
   'step', id, msg?, i?, n?, need?, done?, ready?, quests } (quests: the whole state, { [id]: { s, p, at?, own?, more? } }); the
   welcome's character.quests is the same. Practice creatures of a drill are creatures (actor.enter kind 'creature' with the drill's
   name). Refusals: combat { k: 'refused', what: 'counter', reason }. Since MP-05-10b (no version change) a keeper may be a quest
   giver only (actor.enter counter: 'quest'; Dena and Mara at the Quay): counter { op: 'open' } answers with kind 'quest', the
   purse and quests; every op but open and quest is refused there. Since MP-05-10c (no version change) Quaywarden Brann is one too
   (quest LQ1, the beacon errand), and item { op: 'use', item } on a dry wick at the Shore Beacon lights it (the step heard as
   combat { k: 'quest', ph: 'step', id: 'LQ1', i: 1 }).
   Since build vNEXT (MP-05-08a, Hiding and Stealth; no version change; the welcome's authoritative.stealth says the server does
   it): hide { op: 'hide' } starts hiding (0.7 s standing still; combat { k: 'hide', ph: 'begin', dur }, then ph 'hidden' or 'fail',
   or 'stop' when moving ends it), hide { op: 'stealth' } spends Stealth while hidden (ph 'quiet', steps, or ph 'revealed'), hide
   { op: 'stop' } gives the attempt up. While hidden, state.you carries hid: true and qs (the quiet steps left); combat { k: 'hide',
   ph: 'revealed', msg } says what revealed you. A hidden character is never in anyone else's view (actor.leave, then nothing);
   revealed, it enters their view again. chest { k: 'found' } carries people: how many hidden characters a search revealed.
   Since build vNEXT (MP-04-04c, hidden creatures; no version change): a creature lying hidden (brine smugglers, road bandits) is
   in nobody's view either and cannot be chosen; it comes out with actor.enter, which carries say: 'Ambush!' (its blow already
   winding up) when it springs on a character within 2.4 m. chest { k: 'found' } and the Unveil spell event carry mons: how many
   hidden creatures the search or the spell brought out.
   Refusals: combat { k: 'refused', what: 'hide', reason }.
   Since build vNEXT (MP-05-08d, the knowledge skills and Begging; no version change; the welcome's authoritative.lore says the
   server does them): lore { op: 'anatomy' | 'evalint', nid } studies yourself, another character, a creature or a pet (evalint: a
   townsperson too) within 8 m; lore { op: 'forensic', nid? } examines remains within 3 m (else a chest within 2 m whose lock was
   forced); lore { op: 'spirit' } is Spirit Speak; lore { op: 'beg', nid } begs from a townsperson within 2.5 m. item { op:
   'armslore' | 'taste' | 'appraise', item } uses Arms Lore, Taste Identification or Item Identification on an item (appraise: a
   short wait standing still, combat { k: 'lore', op: 'appraise', ph: 'begin', dur }). The character hears combat { k: 'lore', op,
   ok, msg, t?, item?, dur?, gold?, ask?, reply? } (ask / reply: the beggar's and the townsperson's lines). Refusals: combat
   { k: 'refused', what: 'lore' | 'item', reason }.
   Since build vNEXT (MP-05-06b, active meditation and learning scrolls; no version change): cast { op: 'meditate' } tries to
   meditate (the character hears combat { k: 'meditate', ph: 'begin' | 'fail' | 'stop', msg? }; cast { op: 'cancel' } ends a
   trance); item { op: 'learn', item } writes a spell scroll from the pack into the first spellbook there (combat { k: 'learned',
   id, msg }, then inv). Refusals: combat { k: 'refused', what: 'cast' | 'item', reason }.
   Since build vNEXT (MP-05-06b, Veil of Invisibility and Unveil; no version change): cast { op: 'release', nid } with the veil
   hides that character (yourself or another in view) as hiding does: it hears combat { k: 'hide', ph: 'hidden', msg, veil: seconds }
   and state.you carries iv (the veil's seconds left) beside hid. Moving, arming, a wound, casting, its time and anything that reveals
   end it: ph 'revealed', or ph 'veil' (msg) when the character stays hidden by its own Hiding. Unveil releases at a point (x, y) or
   centred on someone (nid); everyone in view sees spell { a, id, x, y, r, unveil: how many it found }, the veil spell { a, t, id,
   veil }.
   Since build vNEXT (MP-06-02, secure two-party trade; no version change; the welcome's authoritative.trade says the server does
   it; a message of type 'trade' was reserved before): trade { op: 'open', nid } opens a trade with another character in view
   within 3 m; on that trade (id) a trader sends trade { op: 'add', id, item, qty? } (a backpack item by its id, whole or part of
   a stack), { op: 'remove', id, item }, { op: 'gold', id, gold } (the amount offered from the backpack), { op: 'accept', id, rev }
   (rev: the revision the player saw), { op: 'unaccept', id } and { op: 'cancel', id }. Nothing leaves a backpack while the
   window is open. Both traders hear trade { k: 'open' | 'state', id, rev, with: { nid, name }, mine: { items, gold, ok }, theirs:
   { items, gold, ok } } after every change (every change is a new rev and takes both acceptances back; an item that leaves the
   backpack leaves the offer), trade { k: 'done', id, got, gave } when both accepted the same rev and the offers changed hands
   (then combat { k: 'saved' | 'unsaved', what: 'trade' } once the database holds both sides, written as one transaction), and
   trade { k: 'closed', id, why } when it ends without a trade (a cancel, a death, a disconnect, walking apart, five idle
   minutes). Refusals: combat { k: 'refused', what: 'trade', reason }. Since build vNEXT (UOR-3g, pets through the window, no
   version change): trade { op: 'pet' | 'unpet', id, pet } puts one of your live pets (its actor nid) on your side or takes it
   back; each side's view carries pets: [{ nid, type, name, loyal }] when it holds any, and done carries pets: { got, gave }.
   Since build vNEXT (MP-08h-06, a house through the window, no version change): trade { op: 'house', id, house } puts the title
   deed of your standing house (its id) on your side, { op: 'unhouse', id, house? } takes it back; a side holding one carries
   house: { id, name, plan, x, y, cond, things, purse, fee, weeks }, a trader who owns a house it could offer hears myHouse:
   { id, name }, and done carries houses: { got: [{ id, name }], gave }.
   Since build vNEXT (MP-08a, ignoring another player's speech; no version change): ignore { op: 'add' | 'remove', id } (id: the
   other character's id, as presence and actor.enter carry it) adds that character to your ignore list or takes it off. The list
   is kept by the server with your character (at most P.IGNORE_MAX), comes back as character.ignores in the welcome
   ([{ id, name }]) and after every change as combat { k: 'ignore', list, msg }. The server stops sending you the overhead speech
   of anyone on it (say), whatever name or shape they wear. Nobody is told they were ignored. Refusals: combat { k: 'refused',
   what: 'ignore', reason }.
   Since build vNEXT (the PvP law, docs/design/PVP_LAW.md; no version change: older clients ignore the new kinds and fields):
   target { nid } may name another character, who is fought as a creature is (a Greenhand neither harms nor is harmed: refused).
   A character's public face carries noto: 'c' (grey, a criminal) or 'm' (red, a murderer), absent for an innocent (blue); you
   carries noto and, for a criminal, cl (seconds left). combat { k: 'noto', t, n: 'i' | 'c' | 'm' } tells everyone in view a change;
   combat { k: 'law', ph, msg, list?, t? } tells you: 'attacked' (someone attacks you), 'crime' (you are a criminal), 'red',
   'cleared', 'report' (you died: list [{ id, name }] of those you may report), 'reported', 'counted' (you were reported), 'loss'
   (a murderer's penalty on being restored), 'looted' (someone loots your body). A blow between characters carries pvp: 1.
   law { op: 'report', id } (id: a character id from the list) reports one murderer while you are a ghost; refusals are
   combat { k: 'refused', what: 'law', reason }. Anyone may open and take from another character's body (full loot).
   Since build vNEXT (MP-05-08b, Snooping and Stealing; no version change; the welcome's authoritative.theft says the server does
   it): thief { op: 'snoop', nid } looks into the pack of a humanoid creature or another character within 1.5 m (Snooping; reveals
   you); thief { op: 'steal', nid, item? } steals from it (an item seen by snooping, else one at random; 1 s standing still, 10 s
   apart; never by or from a Greenhand); thief { op: 'stop' } gives a steal up. You hear combat { k: 'theft', ph: 'pack', nid,
   name, items } (what the snoop saw: public items with wt, sent again after each steal), 'peek' (a failed snoop, msg), 'begin'
   (dur), 'stop' (msg), 'done' (ok, msg, itemDef?, qty?, caught?); the one snooped on or robbed hears combat { k: 'theft', ph:
   'noticed', t, msg } when it notices. A creature that catches a thief shouts: combat { k: 'shout', t, say }. A theft from a
   character is confirmed after commit as a trade is (combat { k: 'saved' | 'unsaved', what: 'steal' }). Stealing caught in the act
   is a crime (combat { k: 'law', ph: 'crime' }). Refusals: combat { k: 'refused', what: 'thief', reason }.
   Since build vNEXT (MP-05-08c, the bard's songs; no version change; the welcome's authoritative.bard says the server does them):
   bard { op: 'play' | 'peace' } or bard { op: 'entice', nid } or bard { op: 'provoke', nid, nid2 } (creatures). The bard hears
   combat { k: 'bard', op, ok, msg, n?, dur?, t?, t2? }; everyone in view sees combat { k: 'song', a, op, ok, t?, t2?, mons?, r? }
   (mons: the creatures calmed). Refusals: combat { k: 'refused', what: 'bard', reason }.
   Since build vNEXT (MP-08h-02, player houses, docs/server/HOUSING.md; no version change: older clients ignore the new kinds and
   fields): the welcome and a resync carry houses: [{ id, plan, x, y, side, name, owner, cond }] (shared/housing.js view; plan and
   side give the footprint, walls and door through shared/housing.js, which the client's prediction applies as the server does,
   SF_COLLISION.setHouses). house { op: 'survey', plan, x, y, side } asks whether a plan may stand there now (needs that plan's deed or
   the surveyor's rod in the backpack); the answer, at once and to you only: combat { k: 'house', op: 'survey', plan, x, y, side, ok, msg,
   reason?, tiles } (tiles: the blocked tiles to paint red, at most 400). house { op: 'place', deed, x, y, side } places one from a deed in your backpack (deed: its item id; x, y:
   the footprint's corner tile); it is a value command, confirmed after commit (combat { k: 'saved' | 'unsaved', what: 'house' }).
   Everyone in the realm hears combat { k: 'house', op: 'add', h, by } and, if the database refuses it, { op: 'remove', id }; the
   placer hears { op: 'placed', id, msg, moved? } (moved: where it now stands, outside the door, if it stood on the footprint),
   { op: 'blocked', reason, msg, tiles } (the ground refused: the tiles to paint red) or { op: 'refused', id, msg }. Refusals:
   combat { k: 'refused', what: 'house', reason }.
   Since build vNEXT (MP-08h-03, doors, keys and the sign; no version change): the house view gains door (1 while its door stands
   open). house { op: 'door', id, open } opens or shuts a house's door (within H.DOOR_REACH; opening needs H.doorRefusal: standing
   inside, doors open to all, owner / co-owner / friend, or a key of that house in the backpack; it swings shut by itself after
   H.DOOR_OPEN_S); everyone near hears combat { k: 'house', op: 'door', id, open, by? } (farther: late, as door) and the client's prediction walls
   the doorway (H.walls shut). house { op: 'sign', id } reads the sign (within H.SIGN_REACH of it or inside): combat { k: 'house',
   op: 'sign', s: { id, name, owner, plan, cond, role, doors: 'open' | 'locked', door, pending, key, caps, fee, lists? } } (lists,
   for the owner and co-owners: { coowners, friends, bans } of { ref, name, you }: ref is opaque, never a character id). Value
   commands from the sign (confirmed after commit): house { op: 'name', id, name } (owner), { op: 'doors', id, open } (owner: doors
   open to all), { op: 'list', id, list: 'coowners' | 'friends' | 'bans', nid } (someone in view; a ban only in the house or at its
   door, and puts them out), { op: 'unlist', id, list, ref } (anyone may take themselves off), { op: 'eject', id, nid } (owner or
   co-owner, someone inside who is neither), { op: 'rekey', id } (owner, H.REKEY_FEE gold from the backpack then the bank: a new
   lock and two new keys). The actor hears { op: 'done', id, msg } and a fresh { op: 'sign' }; whoever was listed hears { op:
   'listed', id, list, msg }; whoever is put out { op: 'ejected', id, msg, to }.
   Since build vNEXT (MP-08h-04, lock downs and secure containers; no version change): a character standing on a house's floor hears
   combat { k: 'house', op: 'things', id, t: [{ d, x, y, s? }] } (its lock downs and secure containers, s: 1, where they stand; no ids)
   on coming in and whenever they change; nobody else is told. house { op: 'storage', id } reads the house's contents (within H.SIGN_REACH of the sign, or inside):
   combat { k: 'house', op: 'storage', s: { id, role, inside, down, downCap, secure, secureCap, box, reach, neglected, items, boxes } }
   (items: the lock downs, for the owner and co-owners; boxes: the secure containers { …item, x, y, acc, open, n, in? }: in, their
   contents, only to those the access lets in, standing inside). Value commands (confirmed after commit): house { op: 'down', id, item }
   and { op: 'secure', id, item, access? } (owner or co-owner, inside: the item from the backpack stays where you stand), { op:
   'release', id, item } (back into the backpack), { op: 'access', id, box, access } ('owner' | 'coowner' | 'friend' | 'anyone'),
   { op: 'put', id, box, item } and { op: 'take', id, item } (within H.STORE.REACH of the container, as its access allows). The actor
   hears { op: 'done', id, msg } and a fresh { op: 'storage' }.
   Since build vNEXT (SBX-1a, furniture; no version change): a lock down that is furniture (src/furniture.js SF.FURN) is shown in
   things with r, its facing, and drawn as the piece itself. Value commands (owner or co-owner, inside, within H.STORE.REACH of it):
   house { op: 'turn', id, item } (one facing on) and { op: 'nudge', id, item, dir } (dir 'xm' | 'xp' | 'ym' | 'yp': a quarter pace
   along the floor's x or y axis, never closer than SF.FURN.WALL to the floor's edge). The actor hears { op: 'done' } and a fresh
   { op: 'storage' }; everyone inside hears the new things.
   Since build vNEXT (SBX-1c, the house decorator; no version change): every lock down (and secure container) may be turned (furniture
   through its facings, anything else as itself or mirrored), nudged with fine: 1 (SF.FURN.FINE instead of a quarter pace) and lifted:
   house { op: 'lift', id, item, dir: 'up' | 'down', fine?: 1 } (SF.FURN.Z: a step of 0.1, fine 0.02, from the floor to Z.MAX). things
   carries r for any lock down that is turned and z, its height, when it stands above the floor. Released, an item loses its height
   (and its mirroring, unless it is furniture).
   Since build vNEXT (SBX-1b, home crafting stations; no version change): things carries w: 1 when the hearer may work at the house's
   crafting stations (owner, co-owner or friend). A locked-down station piece (SF.FURN.stationOf: forge, anvil, bench, still, fire) is
   a crafting station for those people while they stand in that house; craft { op: 'make' | 'repair' } accepts it as any other.
   Since build vNEXT (SBX-2, public houses and rune libraries; no version change): the house view carries pub: 1 while the owner keeps
   the house open to the public (house { op: 'doors', open: true }; everyone in the realm hears the new view, op 'add'). The storage
   view carries lib (the rune tomes locked down in the house, { …item, x, y }) for those who may use them (SF_HOUSING.libraryRefusal:
   anyone not banned in a public house, else its people). Standing inside within SF_HOUSING.LIBRARY.REACH of one: cast { op:
   'release', rune: tome, entry, house } sends a held Rune Recall or Rune Gate to its place, cast { op: 'prep', spell: 'magery.32',
   tome, entry, house } spends one of its charges, and house { op: 'bind', id, item: tome } (a value command) binds Recall scrolls from
   the backpack into it. Travel into houses is unchanged.
   Since build vNEXT (MP-08h-05, upkeep and the fall; no version change): the sign's view carries up (owner and co-owners only):
   { week (the weekly fee), purse, room (gold the purse still takes), weeks (prepay limit), unpaid, owed, due (days to the next
   week), quiet (days since a visit), left (days before it falls, or null), noDown, debt, frozen }. Value commands from the sign
   (owner or co-owner, confirmed after commit): house { op: 'prepay', id, gold? } (gold from the backpack into the upkeep purse,
   at most up to room; all that fits when gold is left out) and { op: 'pay', id } (every unpaid week at once, backpack then bank).
   combat { k: 'house', op: 'upkeep', id, msg, warn? } tells the owner and co-owners of a week paid, a week that could not be paid,
   a warning at login (warn: 1), and the fall; a fallen house is { op: 'remove', id } for everyone, its contents in ruin piles.
   Since build vNEXT (MP-08h-06, demolish, transfer, buy-back; no version change): house { op: 'demolish', id } (the owner, inside,
   H.DEMOLISH_PEACE_S out of combat, nothing locked down or secured, no vendors, nothing owed) folds the house back into its deed
   (pack, else bank) with the upkeep purse's gold; everyone hears { op: 'remove', id }. house { op: 'transfer', id, nid } (the owner,
   at the sign) offers the house to someone within H.TRANSFER.REACH m; they hear combat { k: 'house', op: 'offer', id, name, from,
   plan, s } (s: seconds to answer) and answer house { op: 'accept', id } (a value command, confirmed after commit) or { op: 'decline',
   id }. On accepting the house is theirs: the lists are cleared, the locks changed, two new keys are theirs (pack or bank, and bank),
   and everyone hears { op: 'add', h } with the new owner's name. The architect buys a deed back (counter { op: 'sell' }) at
   H.buyBack of its plan's price.
   Since build vNEXT (UOR-4a, player vendors; no version change; docs/server/VENDORS.md): vendor { op: 'place', item, x, y } hires one
   from a contract in your backpack inside a house you own or co-own; vendor { op: 'open', at } (at: the vendor's nid) answers at once
   with combat { k: 'vendor', op: 'view', nid, id, name, owner, mine, quit, goods: [{ ...item, price, desc }], purse, and for the
   hirer gold, wage, days, left, slots }; buy { at, item, price } (price: the one you were shown; a changed price is refused), and
   for the hirer stock { at, item, price, desc? }, price { at, item, price, desc? }, take { at, item }, give { at, qty }, collect
   { at, qty? }, rename { at, name }, dismiss { at } (also the owner of the house, for another's vendor: the view says away: true, and it
   leaves with its goods and gold, which go to its hirer's bank). All but open are value commands confirmed after commit (combat { k: 'saved' |
   'unsaved' | 'refused', what: 'vendor' }). The hirer hears { k: 'vendor', op: 'sold' | 'quit' | 'gone', id, msg }; everyone in
   view hears { k: 'vendor', t, quit? | name? } when one quits or is renamed. A vendor is a keeper (actor.enter kind npc, counter
   'vendor', quit?).
   Since build vNEXT (hurt passers-by; no version change; only from a realm with ROAD_RESCUE on): the actor.enter of a road
   encounter's person carries road: 1, hp and max, and act 'wounded' while they lie on the ground; folk messages about them carry hp;
   item { op: 'use' } of a bandage takes their nid as `on` (docs/server/ROAD_RESCUE.md).
   Since build vNEXT (what travellers saw; no version change; only from a realm with ROAD_WITNESS on): a folk message whose say is
   something a road encounter's person saw carries saw: 1 (docs/server/ROAD_WITNESS.md).
   Since build vNEXT (UOR-1e, Tracking; no version change; the welcome's authoritative.track says the server does it): track { op:
   'look', kind: 'animals' | 'monsters' | 'people' } checks Tracking (once in 10 s) and lists the nearest of that kind in range;
   track { op: 'follow', nid } follows one of the last list; track { op: 'stop' } forgets the trail. The tracker hears combat
   { k: 'track', ph: 'list', kind, ok, list: [{ nid, name, x, y, d }], msg? }, then once a second { ph: 'trail', nid, name, x, y, d,
   msg? } while the trail holds, and { ph: 'cold', nid, msg } or { ph: 'stop' } when it ends (docs/server/TRACKING.md). Refusals:
   combat { k: 'refused', what: 'track', reason }.
   Since build vNEXT (what a robbery leaves on the cart road; no version change; only from a realm with ROAD_AFTERMATH on): combat
   { k: 'road', id, ph: 'fresh' | 'old', x, y, dir, ruts, say, p: [[prop, x, y], …], m: [[x, y, sixteenth], …] } to those near a
   scene (say: what examining it tells; m: the boot prints this character can make out), again when it changes, { id, ph: 'gone' }
   when it is over or far away, and { ph: 'read', say } to a tracker who reads the prints (docs/server/ROAD_AFTERMATH.md).
   Since build vNEXT (UOR-1e, lockboxes and keys; no version change; authoritative.locks): lock { op: 'lock' | 'unlock' | 'pick' |
   'arm' | 'untrap' | 'stop', item } on a tinker's lockbox or a trapped practice box in the backpack (unlock: its key in the pack;
   pick / untrap: a short wait standing still). The character hears combat { k: 'lock', op, ok, msg, item, ph?, dur?, sprung? }
   (ph 'begin' with dur, 'stop' when the work ends early; docs/server/LOCKS.md). A crafted lockbox comes with its key (item 'key',
   props keyId and lbl). Refusals: combat { k: 'refused', what: 'lock', reason }.
   Since build vNEXT (UOR-6 step 2, player ships; no version change; authoritative.ships; docs/server/SHIPS.md): ship { op, nid? }
   with op 'place' { item: a ship deed, x, y: the water }, 'board' (the nearest plank, or the ship nid), 'leave', 'plank' (open
   or close the nearest), 'lock' (lock or unlock, key in the pack), 'order' { text: an order said to the tillerman } and 'dock'.
   place and dock are value commands (combat { k: 'saved' } after commit, as item). A ship is remains with `ship` { kind, f,
   anchor, planks, locked, name, owner, cond, cmd?, say? } in actor.enter; her moves ride the state rows (sect: her facing);
   changes come as combat { k: 'ship', nid, ...that, msg? } to everyone in view. you.sh is the ship you stand on: your own
   steps then stand only on her deck (shared/collision.js aboard). The hold: item { op: 'open' | 'take' | 'takeall', from: her
   nid } and item { op: 'stow', item, from, qty? } from her deck by the hatch. Bram Keelson's counter (kind 'ship') sells deeds:
   counter { op: 'buy', at, itemDef: 'shipdeed_<kind>' } and buys an unplaced one back (op 'sell'). Saying an order aloud
   aboard works too (say). Refusals: combat { k: 'refused', what: 'ship', reason }.
   Since build vNEXT (UOR-1a / UOR-1b, bank notes and rune tomes; no version change; docs/design/BANK_NOTES_AND_RUNE_TOMES.md): at a
   bank counter { op: 'note', at, qty } writes a bank note for qty gold (1,000 to 1,000,000) out of the bank into the backpack, and
   counter { op: 'cash', at, item } cashes a note (backpack or bank) into the bank. item { op: 'tomeadd', item, into } puts a marked
   rune into a rune tome, item { op: 'tomeout', item, entry } takes the tome's place entry out as a marked rune, item { op:
   'tomecharge', item } binds Rune Recall scrolls into it as charges; the page hears combat { k: 'tome', op, msg } and inv. A Rune
   Recall or Rune Gate release may name a tome and its place (cast { op: 'release', rune, entry }); cast { op: 'prep', spell:
   'magery.32', tome, entry } spends one of the tome's charges on Rune Recall to that place (no scroll, reagents, mana or Magery).
   Since build vNEXT (UOR-7, magic loot breadth; no version change; docs/design/MAGIC_LOOT.md): cast { op: 'prep', spell, wand }
   uses one charge of a wand in the backpack or of a worn charged ring, bracelet, necklace or piece of clothing (wand: its item
   id; spell: the spell it holds). The preparation is the spell's own; when it ends the charge is spent (no scroll, reagents, mana
   or Magery, never a fizzle) and the spell is held at the item's power (charm.p): a worn charm's goes off on its wearer at once,
   a wand's is released at a target like any other. The page hears combat { k: 'spell', ph: 'prep', charge: true } as for a tome.
   Since build vNEXT (MP-08d, the help menu: page a Game Master, report a player; no version change: older clients ignore the new
   kind): help { op: 'page', cat, text, about? } files a page (cat one of P.HELP_CATS; text up to P.HELP_TEXT_MAX characters; about:
   the id of a character in your realm, for a report); help { op: 'cancel' } withdraws your open page; help { op: 'status' } asks
   for it again; help { op: 'stuck' } starts the self-help journey to the nearest town (stand still P.HELP_STUCK_WAIT s, out of
   combat, not a criminal; once every P.HELP_STUCK_HOURS hours per account); help { op: 'stop' } gives that up. You hear
   combat { k: 'help', ph, msg?, page?, left? }: ph 'page' (page: your open page { id, cat, status, at } or null), 'stuck' (left:
   seconds to wait), 'sent' (you were moved to a town), 'stopped', 'claimed' (a Game Master took your page), 'closed' (msg, and a
   Game Master's reply if one was written). Refusals: combat { k: 'refused', what: 'help', reason }.
   Since build vNEXT (UOR-9c, Greenhand guides; no version change: older clients ignore the new kind): guide { op: 'call', text }
   (a Greenhand asks for a guide; text up to P.GUIDE_TEXT_MAX characters), guide { op: 'cancel' } withdraws it, guide { op: 'status' }
   asks for your state again; a guide (an account a Game Master appointed) answers with guide { op: 'take', id }, steps once to the
   Greenhand's side with guide { op: 'goto' }, back within ten minutes with guide { op: 'return' }, and ends the call with guide
   { op: 'done' }. You hear combat { k: 'guide', ph, msg?, me, call?, held?, calls?, back?, guides }: me (you are a guide), call (a
   Greenhand's own call { id, status: 'waiting' | 'coming', guide?, left }), held (the call a guide answers { id, name, text, at?,
   near?, went }), calls (a guide's list of waiting and taken calls in the realm), back (seconds left to step back), guides (how many
   guides are in the realm now). Refusals: combat { k: 'refused', what: 'guide', reason }. Players and the self-payload carry gd: 1
   on a guide (hidden by a disguise or a borrowed form, as a guild's abbreviation).
   Since build vNEXT (MP-08b, parties; no version change: older clients ignore the new kinds): party { op: 'invite', nid } invites
   another character in view (you lead a new party, or must lead yours), party { op: 'accept' | 'decline' } answers the invitation
   you hold (it stands 30 s), party { op: 'leave' } leaves, party { op: 'remove', id } (leader only) removes a member, party
   { op: 'loot', on } lets your party loot your body without a crime, or stops it. The invited character hears combat { k:
   'pinvite', from, name, until }; every member hears combat { k: 'party', id, leader, members: [{ id, nid, name, loot, away? }], msg? }
   after each change (members: [] once you are out of it) and every 2 s combat { k: 'pstat', m: [[nid, hp %, x, y, ghost]] } for
   the other members in the realm. Not saved: leaving the world leaves the party; a member whose line dropped is
   away: true (nid 0) until it is back or its place, kept five minutes, runs out. No party chat (overhead speech only). Refusals:
   combat { k: 'refused', what: 'party', reason }.
   Since build vNEXT (MP-08c, guilds and guild wars; no version change: older clients ignore the new kinds): a guild is founded at a
   bank counter, counter { op: 'charter', at, name, abbr } (P.GUILD_FOUND_COST gold, confirmed after commit like a purchase). Then
   guild { op: ... }: 'view' (your guild again), 'dir' (every guild: { id, name, abbr, n }), 'invite' { nid } (master or officer;
   a player in view with no guild), 'accept' | 'decline' (the invitation you hold, 30 s), 'resign', 'remove' { id }, 'rank'
   { id, rank } ('master' hands the guild over), 'title' { id, title }, 'charter' { text }, 'show' { on } (your abbreviation over
   your head), and for the master 'declare' { g, k } (k 'war' or 'ally': the other master must accept), 'answer' { g, k, yes },
   'withdraw' { g, k }, 'end' { g, k }. Members hear combat { k: 'guild', g: view | null, msg? } after each change, the invited
   character combat { k: 'ginvite', from, name, guild, abbr, until, msg }, a 'dir' asker combat { k: 'gdir', list }; everyone in view
   sees combat { k: 'gtag', t, g?, ga? } when someone's guild changes, and actor.enter for a player carries g (guild id) and ga (the
   abbreviation, when shown). Members of two guilds at war fight without crime (shared/law.js atWar). No guild chat. Refusals:
   combat { k: 'refused', what: 'guild', reason }.
   Since build vNEXT (BW-03/04, the banner war; docs/design/BANNER_WAR.md; no version change: older clients ignore the new kinds):
   banner { op: 'view' } (your standing again), { op: 'swear', side: 'oath' | 'pact', confirm? } at that side's banner stone (a
   guildmaster swears the whole guild: the first swear answers with ask { side, guild, drop: [{ id, name, why }], later, come },
   a second with confirm: true within 60 s does it), { op: 'resign' } (7 days still sworn; a guildmaster resigns the guild). The
   character hears combat { k: 'banner', b: { side, resigning, resignLeft, guild, rejoinLeft, counts, open }, ask?, msg? };
   actor.enter and gtag carry bs ('o' or 'p') for a sworn player. Enemies (sworn to different sides) fight and loot each other
   without crime (shared/law.js atWar). Refusals: combat { k: 'refused', what: 'banner', reason }.
   Since build vNEXT (BW-02/BW-04): the banner stones are the world's (resources.json banner); combat { k: 'banner', weary } tells
   a character it is war-weary (seconds) or no longer (0); its skills' new values come as ever with 'learned'.
   Since build vNEXT (BW-05/BW-06): the view b also carries, for the sworn, kp, def, rank, title, marks, gift (may give today) and
   treasury, and for everyone standards [{ town, holder, state: 'home' | 'carried' | 'ground' | 'plinth', plinth, held, turn,
   turned, carry, x?, y?, sect? }] (ms left). banner { op: 'give', to: nid } gives 5 kill points (4 arrive) to a member of your side
   once a day; { op: 'take', town? } takes up a fallen standard or your side's turned standard beside you; { op: 'place' } sets the
   standard you carry on your side's plinth or its town's pedestal. thief { op: 'steal', standard: town } steals a town's standard
   from its pedestal or an enemy plinth (Stealing 80.0, 1 s still, the theft check; a failure is a caught theft). Everyone in the
   realm hears combat { k: 'standards', list, msg? } when one moves; actor.enter and gtag carry sc (the town) for a carrier.
   Since build vNEXT (BW-07/BW-08), at your side's banner stone or a held town's pedestal: banner { op: 'stand' } and { op: 'vote',
   id } (the commander's election), { op: 'tithe', pct } and { op: 'proclaim', text } (the commander), { op: 'appoint', town,
   office: 'sheriff' | 'steward', to? } (nid; without it the office is emptied), { op: 'hire' | 'fire', town } (the sheriff's guards),
   { op: 'tax', town, pct } (the steward: -25, 0, 25 or 50), { op: 'gear', item } (the quartermaster swears a piece for war marks),
   { op: 'heal' } (the side's healer restores your ghost at the stone). The view b carries office { commander, me, tithe, elect: {
   ph, left, cands, voted, may, stood }, towns: [{ town, sheriff, steward, tax, guards, sheriffMe, stewardMe }] }; a counter in a taxed
   town carries tax (percent); a side's hired guard's actor.enter carries bs.
   Since build vNEXT (SBX-3 crafting work orders; no version change: older clients never send it): at a shop keeper who works a
   craft (SF.WORK.craftOf) the counter view carries orders { craft, offer, why } (the hour's offer, or why there is none);
   counter { op: 'order', at, act: 'take' } puts that order in the backpack as a work_order item, counter { op: 'order', at,
   act: 'fill', item } hands in what fits and, once the order is complete, pays it from the keeper's purse with a reward item
   (journaled 'work_order', a source within the purse). Refusals: combat { k: 'refused', what: 'counter', reason }.
   Since build vNEXT (UOR-9b notice boards, UOR-1d escort journeys; no version change: older clients ignore the new kinds): every
   town's bank keeps a notice board. board { op: 'read', at } (at: the banker's id, within reach) answers combat { k: 'board',
   town, posts: [{ id, title, body, by, left, mine }], msg? }; 'post' { at, title, text } pins one (title cut to 40, text to 240
   characters and 5 lines, 3 notices an account per board, one a minute) and answers the board again; 'remove' { at, id } takes
   down your own (a Game Master's removal is the GM API's). Refusals: combat { k: 'refused', what: 'board', reason }. At a bank
   counter { op: 'escort', at, act: 'take', offer } takes up a traveller's request (the offers of a bank: combat { k: 'board' }
   carries trips: [{ id, kind, name, to, pay, secs }]); the traveller then appears as an actor.enter kind 'folk' that follows you
   (id 'esc:...'); combat { k: 'escort', ph: 'taken' | 'claimed' | 'dropped' | 'ended' | 'nerve', ... } tells the journey; act 'claim'
   at the destination's bank, with the traveller beside you, pays the fee (confirmed after commit; journaled 'escort', a source);
   act 'drop' sends them away. Refusals: combat { k: 'refused', what: 'counter', reason }.
   Since build vNEXT (SBX-4 contracts and bounties; no version change: older clients ignore the new kinds): contract { op, at, … }
   at a bank with a board (at: the banker's id). post { kind: 'deliver' (item, qty, to: a town id) | 'hunt' (mon, n) | 'bounty'
   (target: a murderer's name, in the realm now), reward, note? } takes the reward and the clerk's fee (bank gold first); cancel
   { id } (yours), deliver { id } (the goods from your backpack at the destination's bank), claim { id } (a taken hunt, at its own
   board), collect (everything the bank keeps for you, into your bank box) are value commands (combat { k: 'saved' | 'unsaved' |
   'refused', what: 'contract' }). take / drop { id } (a hunt) answer at once. Answers are the board again: combat { k: 'board',
   …, contracts: [{ id, kind, title, by, reward, note, left, mine, item?, qty?, to?, mon?, n?, got?, target? }], owed: { n, gold,
   goods } }; news combat { k: 'contract', ph, msg }.

   Since build vNEXT (SBX-7 herald adverts; no version change: older clients ignore the new fields): a bank's counter view carries
   herald { town, crier, fees: { '1': 50, '6': 225, '24': 700 }, hours, textMin, textMax, perWho, here, cap, mine: [{ id, town, text,
   left, hours }] } in a town with a crier. counter { op: 'herald', at, act: 'hire', text, hours } pays the fee (bank gold first, then the
   pack; journaled 'herald', a sink) and has the town's crier cry the words, introduced with the hirer's name, whenever someone is in
   earshot, for hours (1, 6 or 24); act 'cancel' { id } calls one of your own off (no refund). Refusals: combat { k: 'refused', what:
   'counter', reason } (swears, web addresses, shouting, one advert per town, three live, a pause between hirings, murderers refused).
   Since build vNEXT (UOR-1e, boats, ferries and the public moongates; no version change; the welcome's authoritative.voyages says
   the server does them): a boat captain or ferry crew is a keeper with counter 'boat' (actor.enter kind 'npc'). Beside one a client
   sends voyage { at } (the keeper's nid) and is carried to the far end of the captain's route; standing at a public moongate it
   sends voyage { to } (the id of the gate to step out at). The traveller hears combat { k: 'voyage', kind: 'ferry' | 'boat' | 'gate',
   to, msg } and the next state carries the new place. Refusals: combat { k: 'refused', what: 'voyage', reason }.
   Since build vNEXT (deeds; no version change; docs/design/DEEDS.md): the character carries deeds { m, d, w }; deed { op: 'view' }
   asks for the page, deed { op: 'wear', title } puts on a title it has earned ('beta', or 'none' for the craft alone). Answers, a
   deed just done and the state after the welcome are combat { k: 'deeds', st, facts, got?: [deed ids], old?: how many were done
   before deeds were kept }; a refusal is combat { k: 'refused', what: 'deed', reason }. Others hear a changed title in look { title }.

   Since build vNEXT (UOR-5a, stables; no version change; docs/design/STABLES.md): a stablemaster's counter view (a keeper whose role is
   'stable') carries stable { max, fee, rows: [{ id, type, name, days, due }], pets: [{ p, type, name, far, loaded }] }; counter
   { op: 'stable', at, pet } leaves that pet (its nid) there for the fee, counter { op: 'claim', at, row } takes a stabled pet back
   at any stable for what it owes. The answer is the counter view again with say (the stablemaster's line); refusals as any counter's.
   The character's pets rows (welcome character.pets) hold the stabled ones too, with st (when they went in, real ms).
   Since build vNEXT (UOR-5b, pack animals; no version change): the stable view also carries sells [{ t, name, price, wt }]; counter
   { op: 'beast', at, itemDef } buys that pack animal; pet { op: 'pack', nid } answers combat { k: 'pet', ph: 'pack', t, type, items,
   kg, cap }, and pet { op: 'load' | 'unload', nid, item, qty? } moves a stack into or out of it (answered the same way). A pack
   animal's pet row carries pack (its items).
   Since build vNEXT (SBX-8, Game Master live events; no version change, nothing new from the client): the welcome carries gmdecor
   [[event, id, kind, x, y], …], the props of the live events in the realm (town kit sprites, never colliders), and everyone in the
   realm hears combat { k: 'gmdecor', list } when they change. An event's heralds are folk (ids gmh:<event>:<n>, role crier) who say
   their lines with folk { nid, say }; its creatures are ordinary creatures with the name the GM gave them. */
(function (root, factory) {
  const P = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = P; else root.SF_PROTOCOL = P;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const P = {};
  P.PROTOCOL_VERSION = 8;
  P.MAX_MESSAGE_BYTES = 16 * 1024;     // a single frame, client → server
  P.TICK_MS = 50;                      // the server tick: the same 50 ms fixed step as the game's world simulation (src/world.js)
  P.HEARTBEAT_MS = 15000;              // the server pings; a connection that misses two heartbeats is closed
  P.RECONNECT_GRACE_MS = 10000;        // a dropped character stays present this long, so a quick reconnect is not a leave + join
  P.MAX_INPUTS = 10;                   // movement intents per move message (0.5 s of 50 ms steps)
  /* intents the server holds per character; older ones are dropped beyond that. It is what an honest page may have on the way
     (src/online.js OW_MAX_PENDING and the stop after them), so the steps a stalled line lets go of at once are walked, not lost (2026-12-23: at 10 the
     character was pulled back 3 to 4 m after a second's stall). It buys no speed: a character takes one intent a tick (MAX_CREDIT) */
  P.INPUT_QUEUE = 44;
  P.VIEW_RADIUS = 40;                  // tiles: characters closer than this are sent to you
  P.CLOSE = { NORMAL: 1000, GOING_AWAY: 1001, POLICY: 1008, TOO_BIG: 1009, TRY_LATER: 1013,
    UNAUTHORIZED: 4001, FORBIDDEN: 4003, TAKEN_OVER: 4004, PROTOCOL: 4005, RATE_LIMIT: 4008, TOO_MANY: 4009, SESSION_ENDED: 4010 };   // TOO_MANY: too many sockets for the account or the address (MP-01-03)

  P.CLIENT = ['hello', 'ping', 'resync', 'move', 'target', 'war', 'resurrect', 'item', 'counter', 'say', 'door', 'gather', 'cast', 'craft', 'chest', 'lever', 'hotbar', 'kit', 'fixture', 'gate', 'pet', 'hide', 'ignore', 'trade', 'law', 'thief', 'bard', 'lore', 'track', 'help', 'lock', 'party', 'guild', 'house', 'board', 'voyage', 'ship', 'banner', 'vendor', 'guide', 'contract', 'deed'];
  P.TRADE_OPS = ['open', 'add', 'remove', 'gold', 'accept', 'unaccept', 'cancel', 'pet', 'unpet', 'house', 'unhouse'];   // MP-08h-06: house / unhouse { id, house }, your house's title deed on your side   // UOR-3g: pet / unpet { id, pet }, one of your pets on your side   // MP-06-02: secure two-party trade (docs/server/TRADE.md)
  P.BARD_OPS = ['play', 'peace', 'entice', 'provoke', 'discord'];   // SBX-15: Discordance { nid }, Enticement's second song (docs/server/BARD.md)
    // MP-05-08c: Musicianship, Peacemaking (an area), Enticement { nid }, Provocation { nid, nid2 }
  P.PET_OPS = ['tame', 'stop', 'follow', 'stay', 'attack', 'guard', 'halt', 'release', 'feed', 'vet', 'lore', 'herd', 'pack', 'load', 'unload', 'ride', 'dismount', 'revive', 'free'];   // SBX-14: revive / free (nothing else) call back or let go the first spirit of a bonded pet   // UOR-5c: ride { nid } mounts one of your horses, dismount gets down (combat { k: 'ride', t, rd } to everyone in view; rd '' when on foot)   // UOR-5b: pack { nid } shows a pack animal's pack, load / unload { nid, item, qty? } move a stack into or out of it   // MP-05-07: taming and pet commands; MP-05-07b: feed, vet, lore, herd
  P.TRACK_OPS = ['look', 'follow', 'stop']; P.TRACK_KINDS = ['animals', 'monsters', 'people'];   // UOR-1e: Tracking (docs/server/TRACKING.md)
  P.SHIP_OPS = ['place', 'board', 'leave', 'plank', 'lock', 'order', 'dock'];   // UOR-6 step 2: player ships (docs/server/SHIPS.md); the hold is item { op: 'open' | 'take' | 'takeall' | 'stow', from: the ship's nid }
  P.LOCK_OPS = ['lock', 'unlock', 'pick', 'arm', 'untrap', 'stop'];   // UOR-1e: lockboxes, keys and practice boxes (docs/server/LOCKS.md)
  P.LORE_OPS = ['anatomy', 'evalint', 'forensic', 'spirit', 'beg'];   // MP-05-08d: the knowledge skills on a body (nid), Spirit Speak, Begging from a townsperson (nid)
  P.HIDE_OPS = ['hide', 'stealth', 'stop'];   // MP-05-08a: Hiding (0.7 s standing still), Stealth (quiet steps while hidden), stop a hiding attempt
  P.VENDOR_OPS = ['open', 'place', 'buy', 'stock', 'price', 'take', 'give', 'collect', 'rename', 'dismiss'];   // UOR-4a: player vendors (docs/server/VENDORS.md)
  P.HOUSE_OPS = ['survey', 'place', 'sign', 'door', 'name', 'doors', 'list', 'unlist', 'eject', 'rekey', 'storage', 'down', 'release', 'secure', 'access', 'put', 'take', 'turn', 'nudge', 'lift', 'bind', 'prepay', 'pay', 'demolish', 'transfer', 'accept', 'decline', 'look'];   // SBX-2: bind (Recall scrolls into a rune library)   // MP-08h-06: demolish, transfer (offer), accept / decline (the offer's answer); MP-08h-02: survey, place; MP-08h-03: the sign, the door, the lists, eject, rekey; MP-08h-04: the contents; MP-08h-05: the upkeep (prepay, pay); SBX-1a: arranging furniture (turn, nudge)
  P.HOUSE_LIFT = ['up', 'down'];   // SBX-1c: raising and lowering a lock down (src/furniture.js SF.FURN.LIFTS)
  P.HOUSE_NUDGE = ['xm', 'xp', 'ym', 'yp'];   // SBX-1a: the four nudges along the floor's axes (src/furniture.js SF.FURN.DIRS)
  P.HOUSE_LISTS = ['coowners', 'friends', 'bans'];
  P.HOUSE_ACCESS = ['owner', 'coowner', 'friend', 'anyone'];   // MP-08h-04: who opens a secure container (shared/housing.js H.ACCESS)
  P.THIEF_OPS = ['snoop', 'steal', 'stop'];   // MP-05-08b: look into someone's pack, steal from it (an item seen, or one at random), stop a steal under way
  P.CHEST_OPS = ['open', 'stop', 'search', 'untrap', 'snare', 'unsnare'];   // snare (a snare kit, where you stand, no tile), unsnare { id } (Remove Trap on a snare you have found); MP-05-09b: a chest beside you (open it, reopen it, or pick its lock), or stop picking; MP-05-09c: search (Detecting Hidden, no tile), untrap (Remove Trap on a chest's tile)
  P.IGNORE_OPS = ['add', 'remove'];   // MP-08a: ignore another character's speech, or stop ignoring it
  P.IGNORE_MAX = 100;                 // MP-08a: names on one character's ignore list
  P.PARTY_OPS = ['invite', 'accept', 'decline', 'leave', 'remove', 'loot'];   // MP-08b: parties (docs/server/SOCIAL.md)
  P.PARTY_MAX = 10;                   // MP-08b: members in one party, the leader included
  P.BANNER_OPS = ['view', 'swear', 'resign', 'give', 'take', 'place', 'stand', 'vote', 'tithe', 'proclaim', 'appoint', 'hire', 'fire', 'tax', 'gear', 'heal', 'trap', 'disarm'];   // BW-08b: trap { kind } sets a side trap where you stand, disarm { trap } takes one up (yours) or tries Remove Trap (the enemy's)   // BW-07/08: offices, quartermaster, healer   // BW-03; BW-05 give; BW-06 take, place (docs/design/BANNER_WAR.md)
  P.BANNER_TRAPS = ['saw', 'spike', 'gas', 'explosion'];   // BW-08b: the side trap kinds (shared/banner.js TRAPS)
  P.BANNER_TOWNS = ['mynoc', 'vespar', 'skara', 'moonglen'];   // BW-06: the towns with a standard (shared/banner.js TOWNS)
  P.GUILD_OPS = ['view', 'dir', 'invite', 'accept', 'decline', 'resign', 'remove', 'rank', 'title', 'charter', 'show', 'declare', 'answer', 'withdraw', 'end'];   // MP-08c (docs/server/GUILDS.md)
  P.GUILD_FOUND_COST = 5000;          // MP-08c: gold to found a guild (server/src/world/guilds.ts GUILD.foundCost)
  P.HELP_OPS = ['page', 'cancel', 'status', 'stuck', 'stop'];   // MP-08d: the help menu (docs/server/HELP.md)
  P.GUIDE_OPS = ['call', 'cancel', 'status', 'take', 'goto', 'return', 'done'];   // UOR-9c: Greenhand guides (docs/server/GUIDES.md)
  P.GUIDE_TEXT_MAX = 120;             // UOR-9c: characters in a call for a guide
  P.HELP_CATS = ['stuck', 'harass', 'bug', 'other'];           // MP-08d: what a page is about (harass: report a player)
  P.HELP_TEXT_MAX = 400;              // MP-08d: characters in a page's text
  P.HELP_STUCK_WAIT = 30;             // MP-08d: seconds standing still before the self-help journey to a town
  P.HELP_STUCK_HOURS = 6;             // MP-08d: one self-help journey per account this often
  P.HOTBAR_SLOTS = 48;   // controls: the main bar's 12 and three more bars of 12 (owner, 2026-12-19, "like in WoW")   // MP-05-03b first kept 12
  P.CAST_OPS = ['prep', 'release', 'cancel', 'meditate'];   // MP-05-06: prepare a spell, release the held one at a target (nid: yourself, a character or a creature; MP-05-06b: rune, or x and y, for the travel spells), let it go
  P.COUNTER_OPS = ['open', 'buy', 'sell', 'deposit', 'depositgold', 'depositworn', 'withdraw', 'restock', 'train', 'quest', 'note', 'cash', 'charter', 'escort', 'stable', 'claim', 'beast', 'repair', 'order', 'herald', 'petdeed', 'petclaim'];   // petdeed / petclaim (owner 12-19): a stabled pet into a deed (row), the animal out of a deed in the backpack (item)   // order: crafting work orders (SBX-3)   // repair: a paid repair at a crafting keeper (gold sinks, 2026-12-12)   // stable / claim (UOR-5a): leave a pet with a stablemaster, take one back; beast (UOR-5b): buy a pack animal   // note / cash (UOR-1a): write a bank note for qty gold out of the bank; cash the note item (backpack or bank) into the bank; charter: found a guild at a bank (MP-08c)
  P.CONTRACT_OPS = ['post', 'cancel', 'take', 'drop', 'claim', 'deliver', 'collect'];   // SBX-4: contracts and bounties on a town's board (docs/server/CONTRACTS.md)
  P.BOARD_OPS = ['read', 'post', 'remove'];   // UOR-9b: the notice board at a town's bank (docs/design/BOARDS_AND_ESCORTS.md)
  P.BOARD_TITLE_MAX = 200; P.BOARD_TEXT_MAX = 1000;   // characters sent; the rules then cut a title to 40 and a notice to 240
  P.ORDER_ACTS = ['take', 'fill'];   // SBX-3: counter { op: 'order', at, act: 'take' } at a crafting keeper; act 'fill' with item (the work order)
  P.HERALD_ACTS = ['hire', 'cancel']; P.HERALD_TEXT_MAX = 300;   // SBX-7: counter { op: 'herald', at, act, text?, hours?, id? } at a bank; the rules cut the text to 90
  P.ESCORT_ACTS = ['take', 'claim', 'drop'];   // UOR-1d: counter { op: 'escort', at, act, offer? } at a bank
  P.QUEST_ACTS = ['accept', 'claim', 'more', 'sell', 'keep'];   // sell, keep: the other endings of a quest that has them (LT1): sell at the one who buys, keep at no one   // MP-05-10: counter { op: 'quest', at, quest, act } at the quest's giver
  P.GATHER_OPS = ['start', 'survey', 'stop', 'camp'];   // camp (MP-05-05b): game.js campUse (make camp, light kindling or cut it), no tile
  P.CRAFT_OPS = ['make', 'repair', 'stop'];
  P.BOOK_PAGES = 12; P.BOOK_TEXT_MAX = 2000;   // UOR-9b: SF.BOOK.PAGES, and the longest text one write may send (the server cuts it to SF.BOOK.PAGE_CHARS)
  P.KIT_SETS = 5; P.KIT_MACROS = 8; P.KIT_STEPS = 12; P.KIT_PIECES = 32; P.KIT_STOCK = 24; P.KIT_QTY = 5000;   // gear sets and the restock list (shared/loadout.js SETS, STOCK_MAX, QTY_MAX)
  P.ITEM_OPS = ['equip', 'dress', 'unequip', 'drop', 'take', 'takeall', 'split', 'merge', 'mergeall', 'open', 'use', 'poison', 'decode', 'dig', 'learn', 'carve', 'armslore', 'taste', 'appraise', 'tomeadd', 'tomeout', 'tomecharge', 'bless', 'dyepour', 'dye', 'undye', 'bookwrite', 'booktitle', 'booksign', 'stow', 'disguise', 'undisguise', 'kegfill', 'kegdraw'];   // kegfill / kegdraw (CRAFT-09): a potion stack poured into a keg (item: the stack, into: the keg), potions drawn out (item: the keg, qty?)   // disguise / undisguise (SBX-6): a use of a disguise kit (item: the kit), taking the disguise off (no fields)   // dyepour / dye / undye / bookwrite / booktitle / booksign (UOR-1c, UOR-9b): a pot of dye into a dye tub (item: the pot, into: the tub), a cloth piece dyed from the tub (item: the piece, into: the tub), the dye washed off (item), text on a book's page (item: the book, page, text), its title (item, text), and its signature (item; locks it)   // tome*   // tome* (UOR-1b): a marked rune into a rune tome (item: the rune, into: the tome), entry out as a rune (item: the tome, entry), Recall scrolls bound in as charges (item: the tome)   // armslore / taste / appraise (MP-05-08d): Arms Lore, Taste Identification, Item Identification on an item (docs/server/LORE.md)   // carve (MP-05-04b): item { op: 'carve', from } carves a creature's remains (docs/server/CAMPING.md)   // decode / dig (MP-05-09f): a treasure map read with Cartography, and digging at its spot (item optional: the first decoded map in reach)   // poison (MP-05-02c): item { op: 'poison', item, into? } applies a poison potion to the weapon in hand (no into) or to food (into)
  P.SERVER = ['welcome', 'snapshot', 'presence.join', 'presence.leave', 'pong', 'error', 'kicked', 'state', 'actor.enter', 'actor.leave', 'combat', 'gain', 'inv', 'remains', 'counter', 'notice', 'say', 'door', 'gather', 'craft', 'chest', 'tiles', 'fixture', 'folk', 'trade'];   // folk: MP-04-02, what a townsperson is doing now   // notice: a Game Master message to everyone online (v0.44)
  P.RESERVED = ['teleport', 'position', 'attack', 'use', 'equip', 'unequip', 'pickup', 'drop', 'gold', 'skill', 'stat', 'inventory', 'damage', 'loot'];

  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  P.isUuid = s => typeof s === 'string' && UUID.test(s);
  const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const onlyKeys = (o, keys) => Object.keys(o).every(k => keys.includes(k));

  /* a restock list: rows of [item kind, amount to carry]; null when well formed */
  const stockWhy = st => !Array.isArray(st) || st.length > P.KIT_STOCK ? 'stock must be a list of at most ' + P.KIT_STOCK
    : st.every(r => Array.isArray(r) && r.length === 2 && typeof r[0] === 'string' && /^[a-z0-9_.]{1,40}$/.test(r[0]) && Number.isSafeInteger(r[1]) && r[1] >= 1 && r[1] <= P.KIT_QTY) ? null : 'each stock row is an item kind and an amount from 1 to ' + P.KIT_QTY;
  /* payload validators for client messages: each returns null when valid, else a short reason */
  const V = {
    hello: p => !onlyKeys(p, ['characterId', 'lastSeq', 'release']) ? 'unexpected field' : !P.isUuid(p.characterId) ? 'characterId must be a UUID'
      : has(p, 'lastSeq') && !(Number.isSafeInteger(p.lastSeq) && p.lastSeq >= 0) ? 'lastSeq must be a whole number'
      : has(p, 'release') && !(isObj(p.release) && onlyKeys(p.release, ['build', 'rules']) && typeof p.release.rules === 'string' && /^[0-9a-f]{64}$/.test(p.release.rules)
        && (!has(p.release, 'build') || (typeof p.release.build === 'string' && p.release.build.length <= 32))) ? 'release must be { build?, rules: 64 hex digits }' : null,
    ping: p => !onlyKeys(p, ['t']) ? 'unexpected field' : has(p, 't') && !(typeof p.t === 'number' && Number.isFinite(p.t)) ? 't must be a number' : null,
    resync: p => !onlyKeys(p, []) ? 'unexpected field' : null,
    target: p => !onlyKeys(p, ['nid']) || !has(p, 'nid') ? 'nid required' : p.nid === null || (Number.isSafeInteger(p.nid) && p.nid > 0) ? null : 'nid must be a positive whole number or null',
    item: p => {
      if (p && p.op === 'dress') return !onlyKeys(p, ['op', 'items']) || !Array.isArray(p.items) || !p.items.length || p.items.length > P.KIT_PIECES || !p.items.every(P.isUuid) || new Set(p.items).size !== p.items.length ? 'dress takes items: 1 to ' + P.KIT_PIECES + ' different item ids' : null;   // a gear set
      if (!onlyKeys(p, ['op', 'item', 'into', 'slot', 'qty', 'from', 'on', 'x', 'y', 'entry', 'page', 'text']) || !P.ITEM_OPS.includes(p.op)) return 'op must be one of ' + P.ITEM_OPS.join(', ');
      if (has(p, 'entry') !== (p.op === 'tomeout')) return p.op === 'tomeout' ? 'tomeout needs entry' : 'entry is for tomeout';
      if (has(p, 'entry') && !(Number.isSafeInteger(p.entry) && p.entry >= 0 && p.entry < 64)) return 'entry must be a tome entry index';
      /* UOR-1c / UOR-9b: dye tubs and books (docs/design/DYE_TUBS_AND_BOOKS.md); the page hears combat { k: 'dye' | 'book', op, msg } and the inventory */
      if (has(p, 'page') !== (p.op === 'bookwrite') || has(p, 'text') !== (p.op === 'bookwrite' || p.op === 'booktitle')) return 'page is for bookwrite, text for bookwrite and booktitle';
      if (has(p, 'page') && !(Number.isSafeInteger(p.page) && p.page >= 0 && p.page < P.BOOK_PAGES)) return 'page must be a page number';
      if (has(p, 'text') && !(typeof p.text === 'string' && p.text.length <= P.BOOK_TEXT_MAX)) return 'text must be at most ' + P.BOOK_TEXT_MAX + ' characters';
      if (p.op === 'bless') return !has(p, 'item') || !has(p, 'into') ? 'bless needs item and into' : Object.keys(p).some(k => !['op', 'item', 'into'].includes(k)) ? 'bless takes item and into only' : !P.isUuid(p.item) || !P.isUuid(p.into) ? 'item and into must be item ids' : null;   // SF.BLESS: the deed and the piece; combat { k: 'bless', msg }
      if (p.op === 'dyepour' || p.op === 'dye') return !has(p, 'item') || !has(p, 'into') ? p.op + ' needs item and into' : ['slot', 'qty', 'from', 'on', 'x', 'y', 'entry'].some(k => has(p, k)) ? p.op + ' takes item and into only' : !P.isUuid(p.item) || !P.isUuid(p.into) ? 'item and into must be item ids' : null;
      if (p.op === 'undye' || p.op === 'bookwrite' || p.op === 'booktitle' || p.op === 'booksign') return !has(p, 'item') ? p.op + ' needs item' : ['into', 'slot', 'qty', 'from', 'on', 'x', 'y', 'entry'].some(k => has(p, k)) ? p.op + ' takes item' + (p.op === 'bookwrite' ? ', page and text' : p.op === 'booktitle' ? ' and text' : '') + ' only' : !P.isUuid(p.item) ? 'item must be an item id' : null;
      if (p.op === 'disguise') return !has(p, 'item') ? 'disguise needs item' : Object.keys(p).some(k => k !== 'op' && k !== 'item') ? 'disguise takes item only' : !P.isUuid(p.item) ? 'item must be an item id' : null;   // SBX-6
      if (p.op === 'kegfill') return !has(p, 'item') || !has(p, 'into') ? 'kegfill needs item and into' : Object.keys(p).some(k => !['op', 'item', 'into'].includes(k)) ? 'kegfill takes item and into only' : !P.isUuid(p.item) || !P.isUuid(p.into) ? 'item and into must be item ids' : null;   // CRAFT-09: combat { k: 'keg', op, msg }
      if (p.op === 'kegdraw') return !has(p, 'item') ? 'kegdraw needs item' : Object.keys(p).some(k => !['op', 'item', 'qty'].includes(k)) ? 'kegdraw takes item and qty only' : !P.isUuid(p.item) ? 'item must be an item id' : has(p, 'qty') && !(Number.isSafeInteger(p.qty) && p.qty >= 1 && p.qty <= 100) ? 'qty must be 1 to 100' : null;
      if (p.op === 'undisguise') return Object.keys(p).some(k => k !== 'op') ? 'undisguise takes nothing' : null;
      if (p.op === 'tomeadd') return !has(p, 'item') || !has(p, 'into') ? 'tomeadd needs item and into' : ['slot', 'qty', 'from', 'on', 'x', 'y'].some(k => has(p, k)) ? 'tomeadd takes item and into only' : !P.isUuid(p.item) || !P.isUuid(p.into) ? 'item and into must be item ids' : null;   // UOR-1b
      if (p.op === 'tomeout' || p.op === 'tomecharge') return !has(p, 'item') ? p.op + ' needs item' : ['into', 'slot', 'qty', 'from', 'on', 'x', 'y'].some(k => has(p, k)) ? p.op + ' takes item' + (p.op === 'tomeout' ? ' and entry' : '') + ' only' : !P.isUuid(p.item) ? 'item must be an item id' : null;
      for (const k of ['item', 'into']) if (has(p, k) && !P.isUuid(p[k])) return k + ' must be an item id';
      if (has(p, 'slot') && !(typeof p.slot === 'string' && /^[a-z_]{1,20}$/.test(p.slot))) return 'slot must be a slot name';
      if (has(p, 'qty') && !(Number.isSafeInteger(p.qty) && p.qty >= 1 && p.qty <= 1e9)) return 'qty must be a whole number from 1';
      /* MP-05-02c: the work takes 2 s; the worker hears combat { k: 'coat', ph: 'begin' | 'stop' | 'done' | 'charge' | 'spent', msg?, dur?, success?, target?, charges? }
         and everyone in view sees combat { k: 'venom', a, t, tier } when a loaded blade poisons a creature */
      if (p.op === 'poison') return !has(p, 'item') ? 'poison needs item' : ['slot', 'qty', 'from', 'on', 'x', 'y'].some(k => has(p, k)) ? 'poison takes item and into only' : null;
      /* MP-05-09f: the decoder hears chest { k: 'decoded', item, x?, y?, lvl?, fail?, msg }; a dig is chest { k: 'pick', job: 'dig', dur }
         then { k: 'dug', item, x, y, lvl } or { k: 'stop', reason }, and everyone near sees combat { k: 'treasure', x, y, lvl, by, woke } */
      if (p.op === 'learn') return !has(p, 'item') ? 'learn needs item' : ['into', 'slot', 'qty', 'from', 'on', 'x', 'y'].some(k => has(p, k)) ? 'learn takes item only' : null;   // MP-05-06b: a spell scroll into the spellbook
      if (p.op === 'decode' || p.op === 'dig') return p.op === 'decode' && !has(p, 'item') ? 'decode needs item' : ['into', 'slot', 'qty', 'from', 'on', 'x', 'y'].some(k => has(p, k)) ? p.op + ' takes item only' : null;
      if (p.op === 'armslore' || p.op === 'taste' || p.op === 'appraise') return !has(p, 'item') ? p.op + ' needs item' : ['into', 'slot', 'qty', 'from', 'on', 'x', 'y'].some(k => has(p, k)) ? p.op + ' takes item only' : null;   // MP-05-08d: combat { k: 'lore', op, ok, msg }
      if (p.op === 'carve' && ['item', 'into', 'slot', 'qty', 'on', 'x', 'y'].some(k => has(p, k))) return 'carve takes from only';
      if (p.op === 'stow' && (!has(p, 'item') || !has(p, 'from') || ['into', 'slot', 'on', 'x', 'y'].some(k => has(p, k)))) return 'stow takes item, from (the ship) and qty';   // UOR-6: into a ship's hold
      if (has(p, 'from') && !(Number.isSafeInteger(p.from) && p.from > 0)) return 'from must be the remains id';
      if (has(p, 'on') && !(p.op === 'use' && Number.isSafeInteger(p.on) && p.on > 0)) return 'on must be the id of a character, for use';
      if (has(p, 'x') !== has(p, 'y')) return 'x and y go together';
      for (const k of ['x', 'y']) if (has(p, k) && !(p.op === 'use' && !has(p, 'on') && typeof p[k] === 'number' && Number.isFinite(p[k]) && p[k] >= 0 && p[k] < 65536)) return k + ' must be a world point, for a thrown use';
      const need = { equip: ['item'], unequip: ['slot'], drop: ['item'], take: ['item', 'from'], takeall: ['from'], split: ['item', 'qty'], merge: ['item', 'into'], mergeall: [], open: ['from'], use: ['item'], carve: ['from'], stow: ['item', 'from'] }[p.op];
      for (const k of need) if (!has(p, k)) return p.op + ' needs ' + k;
      return null;
    },
    counter: p => {
      if (p && p.op === 'restock') return !onlyKeys(p, ['op', 'at', 'stock']) || !(Number.isSafeInteger(p.at) && p.at > 0) ? 'restock takes at (the banker id) and stock' : stockWhy(p.stock) || (p.stock.length ? null : 'stock is empty');   // top up from the bank
      if (!onlyKeys(p, ['op', 'at', 'itemDef', 'item', 'slot', 'qty', 'skill', 'upTo', 'quest', 'act', 'name', 'abbr', 'offer', 'pet', 'row', 'text', 'hours', 'id']) || !P.COUNTER_OPS.includes(p.op)) return 'op must be one of ' + P.COUNTER_OPS.join(', ');
      if (p.op === 'charter' ? !(typeof p.name === 'string' && p.name.length <= 64 && typeof p.abbr === 'string' && p.abbr.length <= 8) : has(p, 'name') || has(p, 'abbr')) return p.op === 'charter' ? 'charter needs name (at most 64) and abbr (at most 8)' : 'name and abbr are for charter';   // MP-08c
      if (!(Number.isSafeInteger(p.at) && p.at > 0)) return 'at must be the keeper id';
      if (has(p, 'itemDef') && !(typeof p.itemDef === 'string' && /^[a-z0-9_.]{1,40}$/.test(p.itemDef))) return 'itemDef must be an item kind';
      if (has(p, 'item') && !P.isUuid(p.item)) return 'item must be an item id';
      if (has(p, 'slot') && !(typeof p.slot === 'string' && /^[a-z_]{1,20}$/.test(p.slot))) return 'slot must be a slot name';
      if (has(p, 'qty') && !(Number.isSafeInteger(p.qty) && p.qty >= 1 && p.qty <= 1e9)) return 'qty must be a whole number from 1';
      if (has(p, 'skill') && !(typeof p.skill === 'string' && /^[a-z]{1,30}$/.test(p.skill))) return 'skill must be a skill name';
      if (has(p, 'upTo') && !(p.op === 'train' && Number.isSafeInteger(p.upTo) && p.upTo >= 1 && p.upTo <= 1000)) return 'upTo must be a skill value in tenths, for train';
      if (p.op === 'order') {   // SBX-3: take the hour's work order, or hand in / turn in one (item: the order's id)
        if (!P.ORDER_ACTS.includes(p.act)) return 'order needs act (' + P.ORDER_ACTS.join(', ') + ')';
        if (p.act === 'fill' ? !P.isUuid(p.item) : has(p, 'item')) return p.act === 'fill' ? 'fill needs item (the work order)' : 'item is for fill';
        for (const k of ['itemDef', 'slot', 'qty', 'skill', 'upTo', 'quest', 'name', 'abbr', 'offer', 'pet', 'row']) if (has(p, k)) return 'order takes only at, act and item';
        return null;
      }
      if (p.op === 'herald') {   // SBX-7: hire { text, hours } | cancel { id }, at a bank
        if (!P.HERALD_ACTS.includes(p.act)) return 'herald needs act (' + P.HERALD_ACTS.join(', ') + ')';
        if (p.act === 'hire' ? !(typeof p.text === 'string' && p.text.length <= P.HERALD_TEXT_MAX && Number.isSafeInteger(p.hours) && p.hours >= 1 && p.hours <= 24) || has(p, 'id') : has(p, 'text') || has(p, 'hours') || !(Number.isSafeInteger(p.id) && p.id > 0)) return p.act === 'hire' ? 'hire needs text (at most ' + P.HERALD_TEXT_MAX + ') and hours' : 'cancel needs id';
        for (const k of ['itemDef', 'item', 'slot', 'qty', 'skill', 'upTo', 'quest', 'name', 'abbr', 'offer', 'pet', 'row']) if (has(p, k)) return 'herald takes only at, act, text, hours and id';
        return Number.isSafeInteger(p.at) && p.at > 0 ? null : 'at must be the keeper id';
      }
      if (has(p, 'text') || has(p, 'hours') || has(p, 'id')) return 'text, hours and id are for herald';
      if (p.op === 'escort') {   // UOR-1d: take { offer } | claim | drop, at a bank
        if (!P.ESCORT_ACTS.includes(p.act)) return 'escort needs act (' + P.ESCORT_ACTS.join(', ') + ')';
        if (p.act === 'take' ? !(typeof p.offer === 'string' && /^[a-z]{3,12}\.\d{1,10}\.\d$/.test(p.offer)) : has(p, 'offer')) return p.act === 'take' ? 'take needs offer (a traveller\'s id)' : 'offer is for take';
        for (const k of ['itemDef', 'item', 'slot', 'qty', 'skill', 'upTo', 'quest', 'name', 'abbr', 'pet', 'row']) if (has(p, k)) return 'escort takes only at, act and offer';
        return Number.isSafeInteger(p.at) && p.at > 0 ? null : 'at must be the keeper id';
      }
      if (has(p, 'offer')) return 'offer is for escort';
      if (p.op === 'quest' ? !(typeof p.quest === 'string' && /^[A-Z][A-Z0-9]{1,7}$/.test(p.quest) && P.QUEST_ACTS.includes(p.act)) : has(p, 'quest') || has(p, 'act')) return p.op === 'quest' ? 'quest needs quest (an id) and act (' + P.QUEST_ACTS.join(', ') + ')' : 'quest and act are for quest';
      if (has(p, 'pet') && !(p.op === 'stable' && Number.isSafeInteger(p.pet) && p.pet > 0)) return 'pet must be a creature id, for stable';
      if (has(p, 'row') && !((p.op === 'claim' || p.op === 'petdeed') && typeof p.row === 'string' && /^[A-Za-z0-9:_.-]{1,64}$/.test(p.row))) return 'row must be a stabled pet id, for claim';
      const need = { open: [], buy: ['itemDef'], sell: ['item'], deposit: ['item'], depositgold: [], depositworn: ['slot'], withdraw: ['item'], train: ['skill'], quest: ['quest', 'act'], note: ['qty'], cash: ['item'], charter: ['name', 'abbr'], stable: ['pet'], claim: ['row'], beast: ['itemDef'], repair: ['item'], petdeed: ['row'], petclaim: ['item'] }[p.op];
      for (const k of need) if (!has(p, k)) return p.op + ' needs ' + k;
      return null;
    },
    gather: p => {
      if (!onlyKeys(p, ['op', 'x', 'y']) || !P.GATHER_OPS.includes(p.op)) return 'op must be one of ' + P.GATHER_OPS.join(', ');
      if (p.op === 'stop' || p.op === 'search' || p.op === 'camp') return has(p, 'x') || has(p, 'y') ? p.op + ' takes no tile' : null;
      for (const k of ['x', 'y']) if (!(Number.isSafeInteger(p[k]) && p[k] >= 0 && p[k] < 65536)) return k + ' must be a tile';
      return null;
    },
    craft: p => {
      if (!onlyKeys(p, ['op', 'rid', 'n', 'mat', 'sec', 'mark', 'item']) || !P.CRAFT_OPS.includes(p.op)) return 'op must be one of ' + P.CRAFT_OPS.join(', ');
      const name = v => typeof v === 'string' && /^[a-z0-9_]{1,40}$/.test(v);
      if (p.op === 'stop') return Object.keys(p).length > 1 ? 'stop takes nothing else' : null;
      if (p.op === 'repair') return !onlyKeys(p, ['op', 'item']) || !P.isUuid(p.item) ? 'repair takes an item id' : null;
      if (has(p, 'item')) return 'make takes no item';
      if (!name(p.rid)) return 'rid must be a recipe id';
      if (has(p, 'n') && !(Number.isSafeInteger(p.n) && p.n >= 1 && p.n <= 20)) return 'n must be 1-20';
      for (const k of ['mat', 'sec']) if (has(p, k) && !name(p[k])) return k + ' must be a material';
      if (has(p, 'mark') && typeof p.mark !== 'boolean') return 'mark must be true or false';
      return null;
    },
    chest: p => {
      if (!onlyKeys(p, ['op', 'x', 'y', 'id']) || !P.CHEST_OPS.includes(p.op)) return 'op must be one of ' + P.CHEST_OPS.join(', ');
      if (has(p, 'id') !== (p.op === 'unsnare')) return 'only unsnare takes an id';
      if (p.op === 'unsnare') return has(p, 'x') || has(p, 'y') ? 'unsnare takes no tile' : Number.isSafeInteger(p.id) && p.id > 0 ? null : 'id must be a snare';
      if (p.op === 'stop' || p.op === 'search' || p.op === 'snare') return has(p, 'x') || has(p, 'y') ? p.op + ' takes no tile' : null;
      for (const k of ['x', 'y']) if (!(Number.isSafeInteger(p[k]) && p[k] >= 0 && p[k] < 65536)) return k + ' must be a tile';
      return null;
    },
    pet: p => {   // MP-05-07: tame { nid } (a creature), stop, follow / stay { nid? } (one pet or all), attack { nid?, at } (the creature), release { nid }
      if (!onlyKeys(p, ['op', 'nid', 'at', 'x', 'y', 'item', 'qty']) || !P.PET_OPS.includes(p.op)) return 'op must be one of ' + P.PET_OPS.join(', ');
      const mv = p.op === 'load' || p.op === 'unload';   // UOR-5b
      if (mv ? !(has(p, 'item') && P.isUuid(p.item)) : has(p, 'item')) return mv ? p.op + ' needs item (an item id)' : 'item is for load and unload';
      if (has(p, 'qty') && !(mv && Number.isSafeInteger(p.qty) && p.qty >= 1 && p.qty <= 1e9)) return 'qty must be a whole number from 1, for load and unload';
      for (const k of ['nid', 'at']) if (has(p, k) && !(Number.isSafeInteger(p[k]) && p[k] > 0)) return k + ' must be a positive whole number';
      if (['tame', 'release', 'feed', 'vet', 'lore', 'herd', 'pack', 'load', 'unload', 'ride'].includes(p.op) && !has(p, 'nid')) return p.op + ' needs nid';
      for (const k of ['x', 'y']) if (has(p, k) && !(typeof p[k] === 'number' && Number.isFinite(p[k]) && p[k] >= 0 && p[k] <= 100000)) return k + ' must be a map coordinate';   // MP-05-07b: herd { nid, x, y }
      if (p.op === 'herd' ? !(has(p, 'x') && has(p, 'y')) : has(p, 'x') || has(p, 'y')) return p.op === 'herd' ? 'herd needs x and y' : 'x and y are for herd';
      if (p.op === 'attack' ? !has(p, 'at') : has(p, 'at')) return p.op === 'attack' ? 'attack needs at' : 'at is for attack';
      if (p.op === 'stop' && has(p, 'nid')) return 'stop takes nothing else';
      if (p.op === 'dismount' && has(p, 'nid')) return 'dismount takes nothing else';   // UOR-5c
      if ((p.op === 'revive' || p.op === 'free') && has(p, 'nid')) return p.op + ' takes nothing else';   // SBX-14
      return null;
    },
    trade: p => {   // MP-06-02: open { nid }; on an open trade (id): add { item, qty? }, remove { item }, gold { gold }, accept { rev }, unaccept, cancel
      if (!onlyKeys(p, ['op', 'nid', 'id', 'item', 'qty', 'gold', 'rev', 'pet', 'house']) || !P.TRADE_OPS.includes(p.op)) return 'op must be one of ' + P.TRADE_OPS.join(', ');
      const allowed = { open: ['nid'], add: ['id', 'item', 'qty'], remove: ['id', 'item'], gold: ['id', 'gold'], accept: ['id', 'rev'], unaccept: ['id'], cancel: ['id'], pet: ['id', 'pet'], unpet: ['id', 'pet'], house: ['id', 'house'], unhouse: ['id', 'house'] }[p.op];
      if (!onlyKeys(p, ['op'].concat(allowed))) return p.op + ' takes ' + allowed.join(', ');
      const need = { open: ['nid'], add: ['id', 'item'], remove: ['id', 'item'], gold: ['id', 'gold'], accept: ['id', 'rev'], unaccept: ['id'], cancel: ['id'], pet: ['id', 'pet'], unpet: ['id', 'pet'], house: ['id', 'house'], unhouse: ['id'] }[p.op];
      for (const k of need) if (!has(p, k)) return p.op + ' needs ' + k;
      for (const k of ['nid', 'id', 'pet']) if (has(p, k) && !(Number.isSafeInteger(p[k]) && p[k] > 0)) return k + ' must be a positive whole number';
      if (has(p, 'item') && !P.isUuid(p.item)) return 'item must be an item id';
      if (has(p, 'house') && !P.isUuid(p.house)) return 'house must be a house id';   // MP-08h-06
      if (has(p, 'qty') && !(Number.isSafeInteger(p.qty) && p.qty >= 1 && p.qty <= 1e9)) return 'qty must be a whole number from 1';
      if (has(p, 'gold') && !(Number.isSafeInteger(p.gold) && p.gold >= 0 && p.gold <= 1e9)) return 'gold must be a whole number from 0';
      if (has(p, 'rev') && !(Number.isSafeInteger(p.rev) && p.rev >= 1)) return 'rev must be the revision you saw';
      return null;
    },
    ignore: p => !onlyKeys(p, ['op', 'id']) || !P.IGNORE_OPS.includes(p.op) ? 'op must be one of ' + P.IGNORE_OPS.join(', ')
      : !(typeof p.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(p.id)) ? 'id must be a character id' : null,   // MP-08a
    party: p => {   // MP-08b: invite { nid }, accept, decline, leave, remove { id }, loot { on }
      if (!onlyKeys(p, ['op', 'nid', 'id', 'on']) || !P.PARTY_OPS.includes(p.op)) return 'op must be one of ' + P.PARTY_OPS.join(', ');
      const need = { invite: ['nid'], accept: [], decline: [], leave: [], remove: ['id'], loot: ['on'] }[p.op];
      for (const k of ['nid', 'id', 'on']) if (need.includes(k) !== has(p, k)) return need.length ? p.op + ' takes ' + need.join(' and ') : p.op + ' takes nothing else';
      if (has(p, 'nid') && !(Number.isSafeInteger(p.nid) && p.nid > 0)) return 'nid must be a positive whole number';
      if (has(p, 'id') && !(typeof p.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(p.id))) return 'id must be a character id';
      if (has(p, 'on') && typeof p.on !== 'boolean') return 'on must be true or false';
      return null;
    },
    guild: p => {   // MP-08c: guilds (docs/server/GUILDS.md)
      if (!onlyKeys(p, ['op', 'nid', 'id', 'rank', 'title', 'text', 'on', 'g', 'k', 'yes']) || !P.GUILD_OPS.includes(p.op)) return 'op must be one of ' + P.GUILD_OPS.join(', ');
      const need = { view: [], dir: [], invite: ['nid'], accept: [], decline: [], resign: [], remove: ['id'], rank: ['id', 'rank'], title: ['id', 'title'], charter: ['text'], show: ['on'], declare: ['g', 'k'], answer: ['g', 'k', 'yes'], withdraw: ['g', 'k'], end: ['g', 'k'] }[p.op];
      for (const k of ['nid', 'id', 'rank', 'title', 'text', 'on', 'g', 'k', 'yes']) if (need.includes(k) !== has(p, k)) return need.length ? p.op + ' takes ' + need.join(', ') : p.op + ' takes nothing else';
      if (has(p, 'nid') && !(Number.isSafeInteger(p.nid) && p.nid > 0)) return 'nid must be a positive whole number';
      if (has(p, 'id') && !(typeof p.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(p.id))) return 'id must be a character id';
      if (has(p, 'rank') && !['master', 'officer', 'member'].includes(p.rank)) return 'rank must be master, officer or member';
      if (has(p, 'title') && !(typeof p.title === 'string' && p.title.length <= 40)) return 'title must be text of at most 40';
      if (has(p, 'text') && !(typeof p.text === 'string' && p.text.length <= 400)) return 'text must be text of at most 400';
      if (has(p, 'on') && typeof p.on !== 'boolean') return 'on must be true or false';
      if (has(p, 'yes') && typeof p.yes !== 'boolean') return 'yes must be true or false';
      if (has(p, 'g') && !(Number.isSafeInteger(p.g) && p.g > 0)) return 'g must be a guild id';
      if (has(p, 'k') && p.k !== 'war' && p.k !== 'ally') return "k must be 'war' or 'ally'";
      return null;
    },
    banner: p => {   // BW-03: the banner war (docs/design/BANNER_WAR.md)
      if (!isObj(p) || !onlyKeys(p, ['op', 'side', 'confirm', 'to', 'town', 'id', 'office', 'pct', 'text', 'item', 'kind', 'trap']) || !P.BANNER_OPS.includes(p.op)) return 'op must be one of ' + P.BANNER_OPS.join(', ');
      {   // BW-07/08: each office command takes exactly its own fields
        const town = () => P.BANNER_TOWNS.includes(p.town) ? null : 'town must be a town with a standard', pct = () => Number.isSafeInteger(p.pct) && p.pct >= -100 && p.pct <= 100 ? null : 'pct must be a whole percent';
        switch (p.op) {
          case 'stand': case 'heal': return onlyKeys(p, ['op']) ? null : p.op + ' takes nothing else';
          case 'vote': return !onlyKeys(p, ['op', 'id']) ? 'vote takes id' : P.isUuid(p.id) ? null : 'id must be a character id';
          case 'tithe': return !onlyKeys(p, ['op', 'pct']) ? 'tithe takes pct' : pct();
          case 'proclaim': return !onlyKeys(p, ['op', 'text']) ? 'proclaim takes text' : typeof p.text === 'string' && p.text.length <= 200 ? null : 'text must be at most 200 characters';
          case 'appoint': if (!onlyKeys(p, ['op', 'town', 'office', 'to'])) return 'appoint takes town, office and to'; if (p.office !== 'sheriff' && p.office !== 'steward') return "office must be 'sheriff' or 'steward'";
            if (has(p, 'to') && !(Number.isSafeInteger(p.to) && p.to > 0)) return 'to must be the nid of a member of your side'; return town();
          case 'hire': case 'fire': return !onlyKeys(p, ['op', 'town']) ? p.op + ' takes town' : town();
          case 'tax': return !onlyKeys(p, ['op', 'town', 'pct']) ? 'tax takes town and pct' : town() || pct();
          case 'gear': return !onlyKeys(p, ['op', 'item']) ? 'gear takes item' : P.isUuid(p.item) ? null : 'item must be an item id';
          case 'trap': return !onlyKeys(p, ['op', 'kind']) ? 'trap takes kind' : P.BANNER_TRAPS.includes(p.kind) ? null : 'kind must be one of ' + P.BANNER_TRAPS.join(', ');
          case 'disarm': return !onlyKeys(p, ['op', 'trap']) ? 'disarm takes trap' : Number.isSafeInteger(p.trap) && p.trap > 0 ? null : 'trap must be a trap id';
        }
        if (has(p, 'kind') || has(p, 'trap') || has(p, 'id') || has(p, 'office') || has(p, 'pct') || has(p, 'text') || has(p, 'item')) return p.op + ' takes no such field';
      }
      if (p.op === 'take' && has(p, 'town')) return !onlyKeys(p, ['op', 'town']) ? 'take takes town' : P.BANNER_TOWNS.includes(p.town) ? null : 'town must be a town with a standard';   // BW-06: which standard (several may share a plinth)
      if (p.op === 'give') return !onlyKeys(p, ['op', 'to']) ? 'give takes to' : Number.isSafeInteger(p.to) && p.to > 0 ? null : 'to must be the nid of a member of your side';   // BW-05
      if (p.op !== 'swear') return has(p, 'side') || has(p, 'confirm') || has(p, 'to') || has(p, 'town') ? p.op + ' takes nothing else' : null;
      if (has(p, 'to') || has(p, 'town')) return 'swear takes side and confirm';
      if (p.side !== 'oath' && p.side !== 'pact') return "side must be 'oath' or 'pact'";
      if (has(p, 'confirm') && typeof p.confirm !== 'boolean') return 'confirm must be true or false';
      return null;
    },
    deed: p => {   // docs/design/DEEDS.md: view | wear { title }
      if (!isObj(p) || !onlyKeys(p, ['op', 'title']) || (p.op !== 'view' && p.op !== 'wear')) return "op must be 'view' or 'wear'";
      if (p.op === 'view') return has(p, 'title') ? 'view takes nothing else' : null;
      return typeof p.title === 'string' && p.title.length >= 1 && p.title.length <= 20 ? null : 'title must be the id of a title';
    },
    board: p => {   // UOR-9b: read { at } | post { at, title, text } | remove { at, id }; at is the banker's id
      if (!isObj(p) || !onlyKeys(p, ['op', 'at', 'title', 'text', 'id']) || !P.BOARD_OPS.includes(p.op)) return 'op must be one of ' + P.BOARD_OPS.join(', ');
      if (!(Number.isSafeInteger(p.at) && p.at > 0)) return 'at must be the keeper id';
      const need = { read: [], post: ['title', 'text'], remove: ['id'] }[p.op];
      for (const k of ['title', 'text', 'id']) if (need.includes(k) !== has(p, k)) return need.length ? p.op + ' takes ' + need.join(' and ') : p.op + ' takes nothing else';
      if (has(p, 'title') && !(typeof p.title === 'string' && p.title.length <= P.BOARD_TITLE_MAX)) return 'title must be text of at most ' + P.BOARD_TITLE_MAX;
      if (has(p, 'text') && !(typeof p.text === 'string' && p.text.length <= P.BOARD_TEXT_MAX)) return 'text must be text of at most ' + P.BOARD_TEXT_MAX;
      if (has(p, 'id') && !(Number.isSafeInteger(p.id) && p.id > 0)) return 'id must be a notice number';
      return null;
    },
    contract: p => {   // SBX-4: post { at, kind, reward, note?, item+qty+to | mon+n | target } | cancel/take/drop/claim/deliver { at, id } | collect { at }
      if (!isObj(p) || !P.CONTRACT_OPS.includes(p.op)) return 'op must be one of ' + P.CONTRACT_OPS.join(', ');
      if (!(Number.isSafeInteger(p.at) && p.at > 0)) return 'at must be the keeper id';
      if (p.op === 'collect') return onlyKeys(p, ['op', 'at']) ? null : 'collect takes at';
      if (p.op !== 'post') return !onlyKeys(p, ['op', 'at', 'id']) || !P.isUuid(p.id) ? p.op + ' takes at and id (a contract id)' : null;
      const kinds = { deliver: ['item', 'qty', 'to'], hunt: ['mon', 'n'], bounty: ['target'] }, need = typeof p.kind === 'string' && Object.prototype.hasOwnProperty.call(kinds, p.kind) ? kinds[p.kind] : null;
      if (!need) return 'kind must be deliver, hunt or bounty';
      if (!onlyKeys(p, ['op', 'at', 'kind', 'reward', 'note'].concat(need))) return 'a ' + p.kind + ' takes ' + need.join(', ') + ', reward and note';
      for (const k of need) if (!has(p, k)) return 'a ' + p.kind + ' needs ' + need.join(', ');
      if (!(Number.isSafeInteger(p.reward) && p.reward >= 1 && p.reward <= 1e7)) return 'reward must be a whole number of gold';
      if (has(p, 'note') && !(typeof p.note === 'string' && p.note.length <= 200)) return 'note must be text up to 200 characters';
      for (const k of ['item', 'to', 'mon']) if (has(p, k) && !(typeof p[k] === 'string' && /^[a-z0-9_.]{1,40}$/.test(p[k]))) return k + ' must be an id';
      for (const k of ['qty', 'n']) if (has(p, k) && !(Number.isSafeInteger(p[k]) && p[k] >= 1 && p[k] <= 10000)) return k + ' must be a positive whole number';
      if (has(p, 'target') && !(typeof p.target === 'string' && p.target.length >= 1 && p.target.length <= 40)) return 'target must be a character name';
      for (const k of ['note', 'target']) if (has(p, k) && /[\uD800-\uDFFF]/u.test(p[k])) return k + ' must be well-formed text';
      return null;
    },
    help: p => {   // MP-08d: page { cat, text, about? }; cancel, status, stuck, stop take nothing else
      if (!isObj(p) || !P.HELP_OPS.includes(p.op)) return 'op must be one of ' + P.HELP_OPS.join(', ');
      if (p.op !== 'page') return onlyKeys(p, ['op']) ? null : p.op + ' takes nothing else';
      if (!onlyKeys(p, ['op', 'cat', 'text', 'about'])) return 'unexpected field';
      if (!P.HELP_CATS.includes(p.cat)) return 'cat must be one of ' + P.HELP_CATS.join(', ');
      if (typeof p.text !== 'string' || p.text.length > P.HELP_TEXT_MAX) return 'text must be up to ' + P.HELP_TEXT_MAX + ' characters';
      if (has(p, 'about') && !P.isUuid(p.about)) return 'about must be a character id';
      return null;
    },
    guide: p => {   // UOR-9c: call { text }; take { id }; cancel, status, goto, return, done take nothing else
      if (!isObj(p) || !P.GUIDE_OPS.includes(p.op)) return 'op must be one of ' + P.GUIDE_OPS.join(', ');
      if (p.op === 'call') return !onlyKeys(p, ['op', 'text']) ? 'unexpected field' : typeof p.text !== 'string' || p.text.length > P.GUIDE_TEXT_MAX ? 'text must be up to ' + P.GUIDE_TEXT_MAX + ' characters' : null;
      if (p.op === 'take') return !onlyKeys(p, ['op', 'id']) ? 'unexpected field' : !(Number.isSafeInteger(p.id) && p.id > 0) ? 'id must be a call number' : null;
      return onlyKeys(p, ['op']) ? null : p.op + ' takes nothing else';
    },
    law: p => !onlyKeys(p, ['op', 'id']) || p.op !== 'report' ? "op must be 'report'"
      : !(typeof p.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(p.id)) ? 'id must be a character id' : null,   // the PvP law
    bard: p => {   // MP-05-08c: play, peace; entice { nid }; provoke { nid, nid2 } (two creatures)
      if (!onlyKeys(p, ['op', 'nid', 'nid2']) || !P.BARD_OPS.includes(p.op)) return 'op must be one of ' + P.BARD_OPS.join(', ');
      for (const k of ['nid', 'nid2']) if (has(p, k) && !(Number.isSafeInteger(p[k]) && p[k] > 0)) return k + ' must be a positive whole number';
      const need = { play: [], peace: [], entice: ['nid'], provoke: ['nid', 'nid2'], discord: ['nid'] }[p.op];   // SBX-15: discord { nid }
      for (const k of ['nid', 'nid2']) if (need.includes(k) !== has(p, k)) return need.length ? p.op + ' takes ' + need.join(' and ') : p.op + ' takes nothing else';
      return null;
    },
    hide: p => !onlyKeys(p, ['op']) || !P.HIDE_OPS.includes(p.op) ? 'op must be one of ' + P.HIDE_OPS.join(', ') : null,   // MP-05-08a
    house: p => {   // MP-08h-02: survey a plan's ground, or place a house from a deed in the backpack
      if (!p || !P.HOUSE_OPS.includes(p.op)) return 'op must be one of ' + P.HOUSE_OPS.join(', ');
      if (p.op !== 'survey' && p.op !== 'place') {   // MP-08h-03: every other op names a standing house
        if (!P.isUuid(p.id)) return 'id must be a house id';
        const nid = () => Number.isSafeInteger(p.nid) && p.nid > 0;
        switch (p.op) {
          case 'sign': case 'rekey': case 'pay': case 'demolish': case 'accept': case 'decline': return onlyKeys(p, ['op', 'id']) ? null : p.op + ' takes id';   // MP-08h-06: demolish, accept, decline
          case 'transfer': return onlyKeys(p, ['op', 'id', 'nid']) && nid() ? null : 'transfer takes id and nid';   // MP-08h-06
          case 'prepay': return onlyKeys(p, ['op', 'id', 'gold']) && (p.gold === undefined || (Number.isSafeInteger(p.gold) && p.gold > 0 && p.gold <= 1e9)) ? null : 'prepay takes id and gold (a whole number, optional)';   // MP-08h-05
          case 'door': case 'doors': return onlyKeys(p, ['op', 'id', 'open']) && typeof p.open === 'boolean' ? null : p.op + ' takes id and open (true or false)';
          case 'look': { const l = p.look; if (!onlyKeys(p, ['op', 'id', 'look']) || !l || typeof l !== 'object' || Array.isArray(l)) return 'look takes id and look (an object of choices)';   // house looks (shared/housing.js H.LOOK): the server keeps only what it knows
            const ks = Object.keys(l); return ks.length <= 8 && ks.every(k => /^[a-z]{1,12}$/.test(k) && typeof l[k] === 'string' && /^[a-z]{1,12}$/.test(l[k])) ? null : 'look takes at most 8 short choices'; }
          case 'name': return onlyKeys(p, ['op', 'id', 'name']) && typeof p.name === 'string' && p.name.length <= 64 ? null : 'name takes id and name (text)';
          case 'list': return onlyKeys(p, ['op', 'id', 'list', 'nid']) && P.HOUSE_LISTS.includes(p.list) && nid() ? null : 'list takes id, list (' + P.HOUSE_LISTS.join(', ') + ') and nid';
          case 'unlist': return onlyKeys(p, ['op', 'id', 'list', 'ref']) && P.HOUSE_LISTS.includes(p.list) && typeof p.ref === 'string' && /^[0-9a-f]{16}$/.test(p.ref) ? null : 'unlist takes id, list and ref';
          case 'eject': return onlyKeys(p, ['op', 'id', 'nid']) && nid() ? null : 'eject takes id and nid';
          /* MP-08h-04: the house's contents (item, box: item ids; access: who opens a secure container) */
          case 'storage': return onlyKeys(p, ['op', 'id']) ? null : 'storage takes id';
          /* SBX-1a: a locked-down piece of furniture turned one facing on, or nudged a quarter pace (dir: SF.FURN.DIRS) */
          case 'turn': return onlyKeys(p, ['op', 'id', 'item']) && P.isUuid(p.item) ? null : 'turn takes id and item';
          case 'nudge': return onlyKeys(p, ['op', 'id', 'item', 'dir', 'fine']) && P.isUuid(p.item) && P.HOUSE_NUDGE.includes(p.dir) && (p.fine === undefined || p.fine === 1) ? null : 'nudge takes id, item, dir (' + P.HOUSE_NUDGE.join(', ') + ') and fine (1)';
          /* SBX-1c: a lock down raised or lowered one step (fine: a small one; src/furniture.js SF.FURN.Z) */
          case 'lift': return onlyKeys(p, ['op', 'id', 'item', 'dir', 'fine']) && P.isUuid(p.item) && P.HOUSE_LIFT.includes(p.dir) && (p.fine === undefined || p.fine === 1) ? null : 'lift takes id, item, dir (' + P.HOUSE_LIFT.join(', ') + ') and fine (1)';
          case 'down': case 'release': case 'take': case 'bind': return onlyKeys(p, ['op', 'id', 'item']) && P.isUuid(p.item) ? null : p.op + ' takes id and item';
          case 'secure': return onlyKeys(p, ['op', 'id', 'item', 'access']) && P.isUuid(p.item) && (p.access === undefined || P.HOUSE_ACCESS.includes(p.access)) ? null : 'secure takes id, item and access (' + P.HOUSE_ACCESS.join(', ') + ')';
          case 'access': return onlyKeys(p, ['op', 'id', 'box', 'access']) && P.isUuid(p.box) && P.HOUSE_ACCESS.includes(p.access) ? null : 'access takes id, box and access (' + P.HOUSE_ACCESS.join(', ') + ')';
          case 'put': return onlyKeys(p, ['op', 'id', 'box', 'item']) && P.isUuid(p.box) && P.isUuid(p.item) ? null : 'put takes id, box and item';
        }
        return 'unknown house op';
      }
      if (p.op === 'survey') { if (!onlyKeys(p, ['op', 'plan', 'x', 'y', 'side'])) return 'survey takes plan, x, y and side'; if (!(typeof p.plan === 'string' && /^[a-z_]{1,24}$/.test(p.plan))) return 'plan must be a plan id'; }
      else { if (!onlyKeys(p, ['op', 'deed', 'x', 'y', 'side'])) return 'place takes deed, x, y and side'; if (!P.isUuid(p.deed)) return 'deed must be an item id'; }
      if (!(Number.isSafeInteger(p.x) && Number.isSafeInteger(p.y) && p.x >= 0 && p.y >= 0 && p.x < 1e5 && p.y < 1e5)) return 'x and y must be a whole tile';
      if (!['S', 'E', 'N', 'W'].includes(p.side)) return "side must be 'S', 'E', 'N' or 'W'";
      return null;
    },
    vendor: p => {   // UOR-4a: a player vendor, named by its nid (place: a contract and a spot inside your house)
      if (!p || !P.VENDOR_OPS.includes(p.op)) return 'op must be one of ' + P.VENDOR_OPS.join(', ');
      const need = { open: ['at'], place: ['item', 'x', 'y'], buy: ['at', 'item', 'price'], stock: ['at', 'item', 'price'], price: ['at', 'item', 'price'], take: ['at', 'item'], give: ['at', 'qty'], collect: ['at'], rename: ['at', 'name'], dismiss: ['at'] }[p.op];
      const may = need.concat(p.op === 'stock' || p.op === 'price' ? ['desc'] : p.op === 'collect' ? ['qty'] : []);
      if (!onlyKeys(p, ['op'].concat(may))) return p.op + ' takes ' + may.join(', ');
      for (const k of need) if (!has(p, k)) return p.op + ' needs ' + need.join(', ');
      if (has(p, 'at') && !(Number.isSafeInteger(p.at) && p.at > 0)) return 'at must be the vendor';
      if (has(p, 'item') && !P.isUuid(p.item)) return 'item must be an item id';
      if (has(p, 'price') && !(Number.isSafeInteger(p.price) && p.price >= 1 && p.price <= 1e7)) return 'price must be a whole number of gold from 1 to 10,000,000';
      if (has(p, 'qty') && !(Number.isSafeInteger(p.qty) && p.qty >= 1 && p.qty <= 1e12)) return 'qty must be a positive whole number';
      if (has(p, 'desc') && !(typeof p.desc === 'string' && p.desc.length <= 120)) return 'desc must be text up to 120 characters';
      if (has(p, 'name') && !(typeof p.name === 'string' && p.name.length >= 1 && p.name.length <= 48)) return 'name must be text up to 48 characters';
      for (const k of ['desc', 'name']) if (has(p, k) && /[\uD800-\uDFFF]/u.test(p[k])) return k + ' must be well-formed text';
      if (has(p, 'x') && !(typeof p.x === 'number' && Number.isFinite(p.x) && p.x >= 0 && p.x < 1e5 && typeof p.y === 'number' && Number.isFinite(p.y) && p.y >= 0 && p.y < 1e5)) return 'x and y must be a place in the world';
      return null;
    },
    track: p => !onlyKeys(p, ['op', 'kind', 'nid']) || !P.TRACK_OPS.includes(p.op) ? 'op must be one of ' + P.TRACK_OPS.join(', ')
      : p.op === 'look' ? (!P.TRACK_KINDS.includes(p.kind) || has(p, 'nid') ? 'look needs kind: ' + P.TRACK_KINDS.join(', ') : null)
      : p.op === 'follow' ? (!(Number.isSafeInteger(p.nid) && p.nid > 0) || has(p, 'kind') ? 'follow needs nid, a positive whole number' : null)
      : has(p, 'kind') || has(p, 'nid') ? 'stop takes nothing' : null,   // UOR-1e
    lock: p => !onlyKeys(p, ['op', 'item']) || !P.LOCK_OPS.includes(p.op) ? 'op must be one of ' + P.LOCK_OPS.join(', ')
      : p.op === 'stop' ? (has(p, 'item') ? 'stop takes nothing' : null) : !P.isUuid(p.item) ? 'item must be an item id' : null,   // UOR-1e
    voyage: p => !onlyKeys(p, ['at', 'to']) || has(p, 'at') === has(p, 'to') ? 'voyage takes at (a captain) or to (a moongate)'
      : has(p, 'at') ? (Number.isSafeInteger(p.at) && p.at > 0 ? null : 'at must be the captain id') : (typeof p.to === 'string' && /^[a-z0-9_]{1,24}$/.test(p.to) ? null : 'to must be a moongate id'),   // UOR-1e
    lore: p => !onlyKeys(p, ['op', 'nid']) || !P.LORE_OPS.includes(p.op) ? 'op must be one of ' + P.LORE_OPS.join(', ')
      : has(p, 'nid') && !(Number.isSafeInteger(p.nid) && p.nid > 0) ? 'nid must be a positive whole number' : null,   // MP-05-08d
    thief: p => {   // MP-05-08b
      if (!onlyKeys(p, ['op', 'nid', 'item', 'standard']) || !P.THIEF_OPS.includes(p.op)) return 'op must be one of ' + P.THIEF_OPS.join(', ');
      if (has(p, 'standard')) return p.op !== 'steal' || has(p, 'nid') || has(p, 'item') ? 'standard goes alone, with steal' : P.BANNER_TOWNS.includes(p.standard) ? null : 'standard must be a town with a standard';   // BW-06: a town's standard
      if (p.op !== 'stop' && !(Number.isSafeInteger(p.nid) && p.nid > 0)) return 'nid must be whose pack';
      if (has(p, 'item') && (p.op !== 'steal' || !P.isUuid(p.item))) return 'item must be an item id, with steal';
      return null;
    },
    fixture: p => !onlyKeys(p, ['i']) || !(Number.isSafeInteger(p.i) && p.i >= 0 && p.i < 10000) ? 'i must be a fixture index' : null,   // MP-05-09d
    kit: p => {   // gear sets and the restock list, saved with the character
      if (!onlyKeys(p, ['sets', 'stock', 'macros']) || !Array.isArray(p.sets) || p.sets.length > P.KIT_SETS) return 'kit takes sets (at most ' + P.KIT_SETS + ') and stock';
      if (p.macros !== undefined && (!Array.isArray(p.macros) || p.macros.length > P.KIT_MACROS || !p.macros.every(m => m === null || isObj(m) && onlyKeys(m, ['n', 's']) && typeof m.n === 'string' && m.n.length <= 40 && Array.isArray(m.s) && m.s.length >= 1 && m.s.length <= P.KIT_STEPS && m.s.every(s => typeof s === 'string' && /^(act|spell|tgt|eq):[\w.-]{1,40}$/.test(s))))) return 'macros are at most ' + P.KIT_MACROS + ', each { n, s: [action id] } of at most ' + P.KIT_STEPS + ' steps';
      for (const s of p.sets) if (s !== null) {
        if (!isObj(s) || !onlyKeys(s, ['n', 'it']) || typeof s.n !== 'string' || s.n.length > 80 || !isObj(s.it) || Object.keys(s.it).length > P.KIT_PIECES) return 'each set is null or { n, it }';
        for (const k of Object.keys(s.it)) { const x = s.it[k]; if (!/^[a-z_]{1,20}$/.test(k) || !Array.isArray(x) || x.length !== 2 || typeof x[0] !== 'string' || !/^[a-z0-9_.]{1,40}$/.test(x[0]) || !P.isUuid(x[1])) return 'a set names, for each slot, an item kind and an item id'; }
      }
      return stockWhy(p.stock);
    },
    lever: p => !onlyKeys(p, ['i']) || !(Number.isSafeInteger(p.i) && p.i >= 0 && p.i < 10000) ? 'i must be a lever index' : null,
    hotbar: p => {   // MP-05-03b: the whole hotbar, saved with the character
      if (!onlyKeys(p, ['slots', 'locks', 'skills']) || !Array.isArray(p.slots) || p.slots.length > P.HOTBAR_SLOTS) return 'slots must be a list of at most ' + P.HOTBAR_SLOTS;
      for (const s of p.slots) if (s !== null && !(isObj(s) && typeof s.id === 'string' && /^[a-z0-9_.]{1,40}$/.test(s.id) && (s.k === 'eq' ? onlyKeys(s, ['k', 'id', 'ref']) && P.isUuid(s.ref) : onlyKeys(s, ['k', 'id']) && ['item', 'spell', 'act'].includes(s.k)))) return "each slot is null, { k: 'item' | 'spell' | 'act', id } or { k: 'eq', id, ref }";   // controls C7: eq names one item by its id (ref)
      if (has(p, 'locks') && !(isObj(p.locks) && onlyKeys(p.locks, ['str', 'dex', 'int']) && ['str', 'dex', 'int'].every(k => ['raise', 'hold', 'lower'].includes(p.locks[k])))) return 'locks must name raise, hold or lower for str, dex and int';   // the attribute locks, saved with the character
      if (has(p, 'skills') && !(isObj(p.skills) && Object.keys(p.skills).length <= 80 && Object.keys(p.skills).every(k => /^[a-z]{1,40}$/.test(k) && ['raise', 'hold', 'lower'].includes(p.skills[k])))) return 'skills must name raise, hold or lower for each skill';   // the skill locks the player changed
      return null;
    },
    war: p => !onlyKeys(p, ['on']) || typeof p.on !== 'boolean' ? 'on must be true or false' : null,
    gate: p => !onlyKeys(p, ['id']) || !(Number.isSafeInteger(p.id) && p.id > 0) ? 'id must be a gate id' : null,   // MP-05-06b: step through Rune Gate id
    door: p => !onlyKeys(p, ['i', 'open']) || !(Number.isSafeInteger(p.i) && p.i >= 0 && p.i < 100000) ? 'i must be a door index' : typeof p.open !== 'boolean' ? 'open must be true or false' : null,
    cast: p => {
      if (!onlyKeys(p, ['op', 'spell', 'scroll', 'nid', 'rune', 'x', 'y', 'name', 'form', 'entry', 'tome', 'wand', 'house']) || !P.CAST_OPS.includes(p.op)) return 'op must be one of ' + P.CAST_OPS.join(', ');
      if (has(p, 'wand') && !(p.op === 'prep' && typeof p.wand === 'string' && /^[0-9a-f-]{36}$/.test(p.wand) && !has(p, 'scroll') && !has(p, 'tome') && !has(p, 'entry'))) return 'wand (an item id) goes with prep alone';   // UOR-7
      /* UOR-1b, rune tomes: entry (with rune: a tome's item id) names one of its marked places for Rune Recall or Rune Gate; prep with
         tome (an item id) and entry spends one of that tome's charges on Rune Recall to that entry (no scroll, reagents or mana) */
      if (has(p, 'entry') && !(Number.isSafeInteger(p.entry) && p.entry >= 0 && p.entry < 64 && (has(p, 'rune') || has(p, 'tome')))) return 'entry must be a tome entry index, with rune or tome';
      if (has(p, 'tome') && !(p.op === 'prep' && typeof p.tome === 'string' && /^[0-9a-f-]{36}$/.test(p.tome) && has(p, 'entry') && !has(p, 'scroll'))) return 'tome (an item id) goes with prep and entry, without scroll';
      /* SBX-2: house (a house id) names a rune library: the tome (rune on a release, tome on a charge's prep) is locked down in that house */
      if (has(p, 'house') && !(P.isUuid(p.house) && has(p, 'entry') && (p.op === 'release' ? has(p, 'rune') : p.op === 'prep' && has(p, 'tome')))) return 'house (a house id) goes with entry and rune (release) or tome (prep)';
      if (has(p, 'spell') && !(typeof p.spell === 'string' && /^[a-z0-9_.]{1,24}$/.test(p.spell))) return 'spell must be a spell id';
      if (has(p, 'scroll') && typeof p.scroll !== 'boolean') return 'scroll must be true or false';
      if (has(p, 'nid') && !(Number.isSafeInteger(p.nid) && p.nid > 0)) return 'nid must be a positive whole number';
      if (p.op === 'prep' && !has(p, 'spell')) return 'prep needs spell';
      if (p.op === 'meditate' && Object.keys(p).length > 1) return 'meditate takes nothing else';   // MP-05-06b: active meditation
      /* MP-05-06b, the travel spells: rune (Mark Rune, Rune Recall: a rune's item id), x and y (Blink Step: a point), name (Mark Rune: the page's label of the place) */
      if (has(p, 'rune') && !(typeof p.rune === 'string' && /^[0-9a-f-]{36}$/.test(p.rune))) return 'rune must be an item id';
      if ((has(p, 'x') || has(p, 'y')) && !(Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) < 1e5 && Math.abs(p.y) < 1e5)) return 'x and y must be a point';
      if (has(p, 'name') && !(typeof p.name === 'string' && p.name.length <= 64)) return 'name must be text of at most 64 characters';
      if (has(p, 'form') && !(typeof p.form === 'string' && /^[a-z_]{1,24}$/.test(p.form))) return 'form must be a creature type';   // MP-05-06b: Borrowed Form's shape
      if (p.op === 'release' && !has(p, 'nid') && !has(p, 'rune') && !has(p, 'x')) return 'release needs nid, rune, or x and y';
      return null;
    },
    resurrect: p => !onlyKeys(p, ['at']) || (p.at !== 'shrine' && p.at !== 'bound' && p.at !== 'bind') ? "at must be 'shrine', 'bound' or 'bind'" : null,
    move: p => {
      if (!onlyKeys(p, ['inputs']) || !Array.isArray(p.inputs)) return 'inputs must be an array';
      if (p.inputs.length < 1 || p.inputs.length > P.MAX_INPUTS) return 'between 1 and ' + P.MAX_INPUTS + ' inputs';
      for (const i of p.inputs) {
        if (!isObj(i) || !onlyKeys(i, ['s', 'x', 'y', 'w', 'r'])) return 'bad input';
        if (!(Number.isSafeInteger(i.s) && i.s >= 0 && i.s < 2 ** 31)) return 'input s must be a sequence number';
        for (const k of ['x', 'y']) if (!(typeof i[k] === 'number' && Number.isFinite(i[k]) && Math.abs(i[k]) <= 1.5)) return 'input ' + k + ' must be a direction component';
        if (!(typeof i.w === 'number' && i.w >= 0 && i.w <= 1)) return 'input w must be 0–1';
        if (has(i, 'r') && typeof i.r !== 'boolean') return 'input r must be a boolean';
      }
      return null;
    },
    // overhead chat (v0.59): the text is only a line to show; the server cleans, limits and places it (shared/chat.js)
    ship: p => {   // UOR-6 step 2 (docs/server/SHIPS.md)
      if (!onlyKeys(p, ['op', 'nid', 'item', 'x', 'y', 'text']) || !P.SHIP_OPS.includes(p.op)) return 'op must be one of ' + P.SHIP_OPS.join(', ');
      const need = { place: ['item', 'x', 'y'], board: [], leave: [], plank: [], lock: [], order: ['text'], dock: [] }[p.op];
      for (const k of ['item', 'x', 'y', 'text']) if (need.includes(k) !== has(p, k)) return need.length ? p.op + ' takes ' + need.join(', ') : p.op + ' takes nothing but nid';
      if (has(p, 'nid') && (p.op === 'place' || !(Number.isSafeInteger(p.nid) && p.nid > 0))) return 'nid must be the ship';
      if (has(p, 'item') && !P.isUuid(p.item)) return 'item must be an item id';
      for (const k of ['x', 'y']) if (has(p, k) && !(typeof p[k] === 'number' && Number.isFinite(p[k]) && p[k] >= 0 && p[k] < 65536)) return k + ' must be a place on the map';
      if (has(p, 'text') && !(typeof p.text === 'string' && p.text.length >= 1 && p.text.length <= 40)) return 'text must be an order of at most 40 characters';
      return null;
    },
    say: p => !onlyKeys(p, ['t']) ? 'unexpected field' : typeof p.t !== 'string' ? 't must be text' : p.t.length > 400 ? 't is too long' : null };

  /* Text is made of whole characters (no half of a two-part character).
       goodText(v)   every string in v, keys included, at any depth, is whole
       cleanJson(s)  JSON.stringify's output with any half, and any NUL, taken out: the page sends and the server stores through it, so
                     text cut in the middle of an emoji loses that emoji and nothing else. (JSON.stringify writes a whole pair as
                     it is and only a half as an escape.) A NUL in a message is not refused: the cleaners make it a space, as always. */
  const HALF = /[\ud800-\udfff]/u, HALF_ESC = /\\ud[89a-f][0-9a-f]{2}/i, ODD_ESC = /\\u(?:d[89a-f][0-9a-f]{2}|0000)/i;
  P.goodText = v => {
    const todo = [v];
    while (todo.length) {
      const x = todo.pop();
      if (typeof x === 'string') { if (HALF.test(x)) return false; }
      else if (Array.isArray(x)) for (const y of x) todo.push(y);
      else if (x && typeof x === 'object') for (const k of Object.keys(x)) { if (HALF.test(k)) return false; todo.push(x[k]); }
    }
    return true;
  };
  P.cleanJson = s => ODD_ESC.test(s) ? s.replace(/\\(?:u(?:d[89a-f][0-9a-f]{2}|0000)|[^])/gi, e => e.length > 2 ? '' : e) : s;

  /* parseClient(text) → { ok: true, msg } or { ok: false, code, message, id? }. Never throws. */
  P.parseClient = text => {
    if (typeof text !== 'string') return { ok: false, code: 'bad_frame', message: 'text frames only' };
    if (text.length > P.MAX_MESSAGE_BYTES) return { ok: false, code: 'too_big', message: 'message too large' };
    let m; try { m = JSON.parse(text); } catch (e) { return { ok: false, code: 'bad_json', message: 'not JSON' }; }
    if (!isObj(m)) return { ok: false, code: 'bad_envelope', message: 'envelope must be an object' };
    const id = typeof m.id === 'string' && m.id.length >= 1 && m.id.length <= 64 ? m.id : undefined;
    if (has(m, 'id') && id === undefined) return { ok: false, code: 'bad_envelope', message: 'id must be a string of 1–64 characters' };
    if (m.v !== P.PROTOCOL_VERSION) return { ok: false, code: 'protocol_mismatch', message: 'protocol version ' + P.PROTOCOL_VERSION + ' required', id };
    if (!onlyKeys(m, ['v', 'type', 'id', 'p'])) return { ok: false, code: 'bad_envelope', message: 'unexpected envelope field', id };
    if (typeof m.type !== 'string') return { ok: false, code: 'bad_envelope', message: 'type missing', id };
    if (P.RESERVED.includes(m.type)) return { ok: false, code: 'not_authoritative', message: m.type + ' is not accepted from clients in this phase', id };
    if (!P.CLIENT.includes(m.type)) return { ok: false, code: 'unknown_type', message: 'unknown message type', id };
    const p = has(m, 'p') ? m.p : {};
    if (!isObj(p)) return { ok: false, code: 'bad_payload', message: 'payload must be an object', id };
    if ((HALF_ESC.test(text) || HALF.test(text)) && !P.goodText(m)) return { ok: false, code: 'bad_payload', message: 'text must be whole characters', id: P.goodText(id) ? id : undefined };
    const why = V[m.type](p); if (why) return { ok: false, code: 'bad_payload', message: why, id };
    return { ok: true, msg: { type: m.type, id, p } };
  };

  /* encode(type, payload, opts) → JSON text. opts: { id, seq } */
  P.encode = (type, payload, opts) => {
    const o = opts || {}; const m = { v: P.PROTOCOL_VERSION, type, p: payload || {} };
    if (o.id !== undefined) m.id = o.id; if (o.seq !== undefined) m.seq = o.seq;
    return JSON.stringify(m);
  };

  /* parseServer(text) → { ok, msg } — the client's check of what the server sent */
  P.parseServer = text => {
    let m; try { m = JSON.parse(text); } catch (e) { return { ok: false, code: 'bad_json' }; }
    if (!isObj(m) || m.v !== P.PROTOCOL_VERSION || typeof m.type !== 'string' || !P.SERVER.includes(m.type) || !isObj(m.p)) return { ok: false, code: 'bad_envelope' };
    if (has(m, 'seq') && !Number.isSafeInteger(m.seq)) return { ok: false, code: 'bad_envelope' };
    return { ok: true, msg: m };
  };

  /* presence entry: the public face of a connected character (no account id, no email) */
  P.presenceOf = c => ({ characterId: c.id, name: c.name, body: c.body, appearance: c.appearance, town: c.startingTown || c.town, title: c.title || null });
  return P;
});
