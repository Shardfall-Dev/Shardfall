# Pet travel and placement (QA-025 / QA-026): a pet ordered to Stay is left behind by Recall/Gate, and a saved pet is always
# put on legal ground, near where it belongs, never overlapping another pet and never lost.
# Stables (UOR-5a, src/stables.js, SK.STABLE in src/skills.js): every starting town has a stablemaster; a pet goes in for the fee
# (bank first, then backpack), the slot limit follows Taming + Lore + Veterinary, any stablemaster gives it back, a pet kept past its
# paid week owes its days, it comes out fed and following, and the stabled pets are saved with the character.
# Pack animals (UOR-5b, src/packbeasts.js): a stablemaster sells a pack horse and a pack mule; the pack loads and unloads within
# reach and by weight, it is saved with the pet, a loaded one is not stabled, and when one dies its pack falls as a pile for anyone.
# Mounts (UOR-5c, src/mounts.js): a stablemaster sells a riding horse; ridden it leaves the world and is saved on the character, the
# rider's pace is a foot run, the Dismount button shows, a heavy blow throws the rider and death unseats it (the horse waits, told to
# stay), a pack horse is not ridden.
# A dead or released pack animal's pile (launch QA 12-17, W1): a merged stack heavier than you can carry comes up in legal trips;
# Take and Half take the most that fits, Take all takes every whole thing that fits and then the most of the rest (light valuables
# behind a heavy stack are not left), zero fit and a stale item change nothing, ore is conserved, no crime, expiry and save still hold.
# Pet depth (SBX-14) and Discordance (SBX-15), after the era: a kind fills 1-3 of five control slots and a new pet must fit; a pet
# two hours with its owner bonds at its next meal; a bonded pet that dies leaves its spirit (saved on the character, still a
# follower), which a vet with 80 / 80 calls back with a bandage or which can be let go; Discordance (Enticement's second song) lowers a
# creature's attack, defence, armour and blows for a while; the target frame's Lullaby / Entice / Provoke / Discord buttons work.
# Pets that grow (SK.PET_GROW, docs/design/PET_TRAINING.md): a pet learns fighting, defence, tactics and toughness only from worthy
# wild creatures, an unbonded one up to half its limit; the fighter reads the grown numbers, Animal Lore tells of it, the save keeps it.
# usage: python3 tests/pet-smoke/run.py Shardfall_vX.Y.html [/path/to/chrome]
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
SCRIPT = """() => { const S = __SF, P = S.P, out = {};
  const pet = (x, y, order) => { const e = { kind: 'pet', type: 'boar', name: 'boar', x, y, hp: 10, max: 10, state: '', home: { x, y }, order, slots: 1, target: null, id: 97000 + S.ents.length }; S.ents.push(e); return e; };
  const flat = (x, y) => { for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) if (S.BLK[S.tAt(x + dx, y + dy)] || S.tAt(x + dx, y + dy) === S.T.WA) return false; return true; };
  let ox = 0, oy = 0; for (let k = 0; k < 4000 && !ox; k++) { const x = 100 + (k % 60) * 3, y = 100 + Math.floor(k / 60) * 3; if (flat(x, y)) { ox = x; oy = y; } }
  P.x = ox + .5; P.y = oy + .5; for (const e of S.ents.slice()) if (e.kind === 'pet') S.ents.splice(S.ents.indexOf(e), 1);
  // 025: travel leaves Stay pets, takes Follow pets
  const st = pet(P.x + 1, P.y, 'stay'), fo = pet(P.x + 1, P.y + 1, 'follow'); const dest = { x: ox + 30.5, y: oy + 30.5 };
  moveWithFollowers(dest);
  out.stayLeft = st.x === ox + 1.5 && st.y === oy + .5; out.followCame = Math.hypot(fo.x - dest.x, fo.y - dest.y) < 2;
  for (const e of [st, fo]) S.ents.splice(S.ents.indexOf(e), 1);
  // 026: a loaded pet lands on legal ground. Real terrain: find a blocked tile with open ground to its west and stand just before it,
  // so a saved offset of +1 points into the wall.
  const ok = (x, y) => S.canStand({ kind: 'pet', type: 'boar' }, x, y); let wall = null;
  for (let x = 60; x < S.GW - 60 && !wall; x += 1) for (let y = 60; y < S.GH - 60 && !wall; y += 1) if (S.BLK[S.tAt(x, y)] && ok(x - .5, y + .5) && ok(x - 1.5, y + .5) && !ok(x + .5, y + .5)) wall = { x, y };
  out.foundWall = !!wall; if (!wall) return out;
  for (const e of S.ents.slice()) if (e.kind === 'pet') S.ents.splice(S.ents.indexOf(e), 1);
  P.x = wall.x - .5; P.y = wall.y + .5; const saved = { type: 'boar', order: 'follow', dx: 1, dy: 0 };
  const a = petLoadPos(saved, { x: P.x, y: P.y }); out.followLegal = ok(a.x, a.y) && Math.hypot(a.x - P.x, a.y - P.y) < 3;
  // a Stay pet saved inside the wall lands near its own spot (not beside the player 10 tiles off)
  P.x = wall.x - 9.5; P.y = wall.y + .5; const b = petLoadPos({ type: 'boar', order: 'stay', x: wall.x + .5, y: wall.y + .5, dx: 10, dy: 0 }, { x: P.x, y: P.y });
  out.stayNearOwn = ok(b.x, b.y) && Math.hypot(b.x - (wall.x + .5), b.y - (wall.y + .5)) < 3;
  // two following pets do not share a tile
  P.x = wall.x - .5; P.y = wall.y + .5; const p1 = pet(0, 0, 'follow'), q1 = petLoadPos(saved, { x: P.x, y: P.y }); p1.x = q1.x; p1.y = q1.y; const q2 = petLoadPos(saved, { x: P.x, y: P.y });
  out.noOverlap = ok(q2.x, q2.y) && Math.hypot(q1.x - q2.x, q1.y - q2.y) >= .45;
  return out; }"""
STABLE = """() => { const S = __SF, P = S.P, out = {}, SK = S.SF.SK, D = S.stableDev, { addEnt, aidOf, ACT, MON, openPanel } = D, rmEnt = S.rmEnt;
  const masters = S.ents.filter(e => e.kind === 'npc' && e.role === 'stable');
  out.fiveStables = ['abeerdoom', 'mynoc', 'skaraland', 'vespar', 'moonglen'].every(t => masters.some(m => m.town === t || (t === 'abeerdoom' && /Rolf/.test(m.name)) || (t === 'mynoc' && /^Wat/.test(m.name))));
  out.standing = masters.every(m => S.canStand({ kind: 'npc' }, m.x, m.y));
  const rolf = masters.find(m => /Rolf/.test(m.name)), dorn = masters.find(m => /Dorn/.test(m.name));
  for (const e of S.ents.slice()) if (e.kind === 'pet') rmEnt(e);
  P.x = rolf.x + 1; P.y = rolf.y + .5; P.talkTo = rolf; P.stabled = [];
  P.skills.animaltaming.v = 500; P.skills.animallore.v = 300; P.skills.veterinary.v = 0;
  P.bank.items = P.bank.items.filter(i => i.id !== 'gold'); P.pack.items = P.pack.items.filter(i => i.id !== 'gold'); S.SF.addItem(P.bank, S.SF.newItem('gold', 40)); S.SF.addItem(P.pack, S.SF.newItem('gold', 100));
  const mk = n => addEnt({ kind: 'pet', type: 'boar', name: 'your boar ' + n, x: P.x + .6, y: P.y + .6, hp: 9, max: MON.boar.hp, state: '', home: { x: P.x, y: P.y }, order: 'follow', slots: 1, target: null, loyal: 3, fedAt: 0 });
  const a = mk(1), b = mk(2), c = mk(3); out.max2 = SK.stableMaxOf(P) === 2;
  out.rule = SK.stableMax(100, 100, 100) === 8 && SK.stableMax(80, 80, 0) === 3 && SK.stableMax(0, 0, 0) === 2 && SK.stableDue(0, 7.9 * SK.STABLE.DAY) === 0 && SK.stableDue(0, 10 * SK.STABLE.DAY) === 15 && SK.stableDue(0, 400 * SK.STABLE.DAY) === 150;
  openPanel('trainer'); out.panel = /Stables/.test(document.getElementById('panel').innerText) && !!document.querySelector('[data-a="stablein"]');
  ACT.stablein({ p: aidOf(a) }); out.inA = a.gone && P.stabled.length === 1 && S.SF.count(P.bank, 'gold') === 10 && S.SF.count(P.pack, 'gold') === 100;
  ACT.stablein({ p: aidOf(b) }); out.inB = b.gone && P.stabled.length === 2 && S.SF.count(P.bank, 'gold') === 0 && S.SF.count(P.pack, 'gold') === 80;
  ACT.stablein({ p: aidOf(c) }); out.fullRefused = !c.gone && P.stabled.length === 2 && S.SF.count(P.pack, 'gold') === 80;
  c.x = P.x + 20; P.skills.veterinary.v = 900; ACT.stablein({ p: aidOf(c) }); out.farRefused = !c.gone;
  out.saved = (S.saveData().char.stabled || []).length === 2 && S.saveData().char.stabled[0].id === aidOf(a);
  // claim at another stable, ten real days later: 15 gold owed, fed, following, its actor id kept
  P.x = dorn.x + 1; P.y = dorn.y + .5; P.talkTo = dorn; const aid = P.stabled[0].id; P.stabled[0].since = Date.now() - 10 * SK.STABLE.DAY;
  ACT.stableout({ id: aid }); const back = S.ents.find(e => e.kind === 'pet' && !e.gone && e.actorId === aid);
  out.claimed = !!back && P.stabled.length === 1 && S.SF.count(P.pack, 'gold') === 65 && back.loyal === SK.LOYALTY.max && back.order === 'follow' && Math.hypot(back.x - P.x, back.y - P.y) < 3 && back.hp === 9;
  // no gold for the keep: refused, the pet stays stabled
  P.pack.items = P.pack.items.filter(i => i.id !== 'gold'); P.stabled[0].since = Date.now() - 30 * SK.STABLE.DAY; ACT.stableout({ id: P.stabled[0].id });
  out.oweRefused = P.stabled.length === 1;
  return out; }"""
PACK = """() => { const S = __SF, P = S.P, out = {}, SK = S.SF.SK, D = S.stableDev, { addEnt, aidOf, ACT, MON } = D;
  out.species = !!MON.pack_horse && !!MON.pack_mule && MON.pack_horse.pack.wt === 1600 && SK.TAME_MIN.pack_mule === 11.1;
  const rolf = S.ents.find(e => e.kind === 'npc' && /Rolf/.test(e.name));
  for (const e of S.ents.slice()) if (e.kind === 'pet') S.rmEnt(e);
  P.x = rolf.x + 1; P.y = rolf.y + .5; P.talkTo = rolf; P.stabled = [];
  P.pack.items = P.pack.items.filter(i => i.id !== 'gold'); S.SF.addItem(P.pack, S.SF.newItem('gold', 700));
  D.openPanel('trainer'); out.forSale = !!document.querySelector('[data-a="packbuy"][data-t="pack_mule"]');
  ACT.packbuy({ t: 'pack_horse' }); const h = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'pack_horse');
  out.bought = !!h && !!h.cont && S.SF.count(P.pack, 'gold') === 70 && h.order === 'follow';
  ACT.packbuy({ t: 'pack_mule' }); out.tooPoor = S.ents.filter(e => e.kind === 'pet' && !e.gone).length === 1 && S.SF.count(P.pack, 'gold') === 70;
  const bar = S.SF.newItem('ironbar', 20); S.SF.addItem(P.pack, bar); P.sel = h; h.x = P.x + .8; h.y = P.y;
  ACT.beastopen(); out.panel = /pack/.test(document.getElementById('panel').innerText) && !!document.querySelector('[data-a="beastput"]');
  ACT.beastput({ u: bar.uid }); out.loaded = S.SF.count(h.cont, 'ironbar') === 20 && !S.SF.count(P.pack, 'ironbar');
  const anvil = S.SF.newItem('ironbar', 99999); S.SF.addItem(P.pack, anvil); ACT.beastput({ u: anvil.uid }); out.tooHeavy = S.SF.count(h.cont, 'ironbar') === 20;
  P.pack.items = P.pack.items.filter(i => i !== anvil);
  const sv = S.saveData().pets.find(p => p.type === 'pack_horse'); out.saved = !!sv && sv.pack.length === 1 && sv.pack[0].qty === 20;
  S.SF.addItem(P.bank, S.SF.newItem('gold', 100)); ACT.stablein({ p: aidOf(h) }); out.loadedNotStabled = !h.gone && P.stabled.length === 0;
  h.x = P.x + 9; ACT.beasttake({ u: h.cont.items[0].uid }); out.reach = S.SF.count(h.cont, 'ironbar') === 20; h.x = P.x + .8;
  ACT.beasttake({ u: h.cont.items[0].uid }); out.unloaded = S.SF.count(P.pack, 'ironbar') === 20 && !h.cont.items.length;
  ACT.beastput({ u: P.pack.items.find(i => i.id === 'ironbar').uid });
  killMon(h, null); const pile = S.ents.find(e => e.kind === 'corpse' && e.pile && !e.gone && /pack/.test(e.name));
  out.dropped = !!pile && S.SF.count(pile.cont, 'ironbar') === 20 && Math.hypot(pile.x - h.x, pile.y - h.y) < .01;
  return out; }"""
# the card of the selected animal (12-26): Ride and Pack were on no card, somebody else's creature offered Dismiss (it let your own first
# pet go), and one press was enough to lose a pet for good
CARD = """() => { const S = __SF, P = S.P, out = {}, D = S.stableDev, { addEnt, ACT, MON } = D;
  const wipe = () => { for (const e of S.ents.slice()) if (e.kind === 'pet') S.rmEnt(e); }, mine = () => S.ents.filter(e => e.kind === 'pet' && !e.gone && !e.foreign); wipe(); P.mount = null;
  const mk = (type, o) => addEnt(Object.assign({ kind: 'pet', type, name: 'your ' + type, x: P.x + .8, y: P.y, hp: 9, max: MON[type].hp, state: '', home: { x: P.x, y: P.y }, order: 'follow', slots: 1, target: null }, o));
  const card = e => { P.sel = e; S.TGT.more = false; S.renderTarget(); S.TGT.more = true; S.renderTarget(); return [...document.querySelectorAll('#tgt [data-a]')].map(b => b.dataset.a + (b.dataset.c || b.dataset.id || '')); };
  const h = mk('horse'), m = mk('pack_mule'), f = mk('hound', { foreign: true, name: "Ann's hound", summon: { id: 'magery.40' } });
  out.ride = card(h).includes('ride') && !card(h).includes('beastopen'); out.pack = card(m).includes('beastopen') && !card(m).includes('ride');
  const theirs = card(f); out.theirs = !theirs.some(a => /petcmd|vet|feed|ride|beast/.test(a)) && theirs.includes('abillore');
  P.sel = f; ACT.petcmd({ c: 'dismiss' }); ACT.petcmd({ c: 'dismiss' }); P.sel = null; ACT.petcmd({ c: 'dismiss' }); ACT.petcmd({ c: 'dismiss' }); out.neverGuessed = mine().length === 2;
  P.sel = h; ACT.petcmd({ c: 'dismiss' }); out.asks = mine().length === 2 && /Sure/.test((card(h), document.getElementById('tgt').textContent));
  P.sel = m; ACT.petcmd({ c: 'dismiss' }); out.asksEach = mine().length === 2; P.sel = h; ACT.petcmd({ c: 'dismiss' }); ACT.petcmd({ c: 'dismiss' }); out.twice = mine().length === 1 && mine()[0] === m;
  wipe(); P.sel = null; S.renderTarget(); return out; }"""
RIDE = """() => { const S = __SF, P = S.P, out = {}, SK = S.SF.SK, D = S.stableDev, { ACT, MON } = D;
  const rolf = S.ents.find(e => e.kind === 'npc' && /Rolf/.test(e.name));
  for (const e of S.ents.slice()) if (e.kind === 'pet' || e.kind === 'corpse') S.rmEnt(e);
  P.x = rolf.x + 1; P.y = rolf.y + .5; P.talkTo = rolf; P.stabled = []; P.mount = null; P.hp = S.SF.maxHp(P);
  P.pack.items = P.pack.items.filter(i => i.id !== 'gold'); S.SF.addItem(P.pack, S.SF.newItem('gold', 1200));
  D.openPanel('trainer'); out.forSale = !!document.querySelector('[data-a="packbuy"][data-t="horse"]');
  ACT.packbuy({ t: 'horse' }); const h = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'horse'), coat = S.bsVariantOf(h);
  out.bought = !!h && !h.cont && S.SF.count(P.pack, 'gold') === 1200 - SK.MOUNTS.horse.price && h.order === 'follow';
  ACT.packbuy({ t: 'pack_horse' }); const ph = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'pack_horse'); ph.x = P.x + .5; ph.y = P.y;
  P.sel = ph; S.rideMount(ph); out.packNotRidden = !P.mount && !ph.gone;
  h.x = P.x + 8; h.y = P.y; P.sel = h; S.rideMount(h); out.far = !P.mount;
  h.x = P.x + .8; S.rideMount(h); const aid = P.mount && P.mount.id;
  out.mounted = !!P.mount && h.gone && P.mount.type === 'horse' && !S.ents.some(e => e.kind === 'pet' && !e.gone && e.type === 'horse');
  out.button = !document.getElementById('b-ride').hidden;
  out.pace = SF_MOVEMENT.ctxFor(S.SF, P).walk === S.SF.WALK * SK.RIDE.walk && SF_MOVEMENT.ctxFor(S.SF, Object.assign({}, P, { mount: null })).walk === S.SF.WALK;
  out.follower = S.petCount() === 2;   // the pack horse and the one ridden
  const sd = S.saveData(); out.saved = sd.char.mount && sd.char.mount.type === 'horse' && !sd.pets.some(p => p.type === 'horse');
  ACT.dismount(); const back = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'horse');
  out.dismounted = !P.mount && !!back && back.order === 'follow' && back.actorId === aid && document.getElementById('b-ride').hidden;
  // its ordinary coat came from the id it has while it stands in the world: every dismount gave it another (12-26)
  back.id += 1; delete back.vari; const rows = S.saveData().pets.filter(p => p.type === 'horse'); out.coat = S.bsVariantOf(back) === coat && rows.length === 1 && rows[0].coat === back.coat && sd.char.mount.coat === back.coat;
  /* 2026-12-19: a double-click (two taps within 0.7 s) on your own horse mounts it; one tap only selects it */
  back.x = P.x + .8; back.y = P.y; P.sel = null; P._selAt = 0; const sp = S.screenOf(back); S.tapWorld(sp.x, sp.y); out.oneTapSelects = P.sel === back && !P.mount;
  S.tapWorld(sp.x, sp.y); out.dblMounts = !!P.mount && P.mount.type === 'horse' && back.gone; ACT.dismount(); const back2 = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'horse');
  S.setRng(() => 0); P.sel = back2; S.rideMount(back2); const mx = S.SF.maxHp(P);
  S.damagePlayer(Math.max(1, Math.floor(mx * SK.RIDE.heavy) - 1), null, 'phys'); out.lightStays = !!P.mount;
  P.hp = mx; S.damagePlayer(Math.ceil(mx * SK.RIDE.heavy), null, 'phys'); const t = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'horse');
  out.thrown = !P.mount && !!t && t.order === 'stay';
  t.x = P.x + .8; t.y = P.y; P.sel = t; S.rideMount(t); P.hp = mx; S.damagePlayer(mx * 3, null, 'phys');
  const w = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'horse'); out.death = P.ghost && !P.mount && !!w && w.order === 'stay';
  w.x = P.x + .8; w.y = P.y; P.sel = w; S.rideMount(w); out.ghostRefused = !P.mount;
  S.setRng(null);
  return out; }"""
DEPTH = """() => { const S = __SF, P = S.P, out = {}, SK = S.SF.SK, { addEnt, MON } = S.stableDev;
  for (const e of S.ents.slice()) if (e.kind === 'pet' || e.kind === 'corpse') S.rmEnt(e); P.mount = null; P.petGhosts = []; P.ghost = false; P.hp = S.SF.maxHp(P);
  const sk = (k, v) => { P.skills[k] = Object.assign(P.skills[k] || { lock: 'up' }, { v: v * 10 }); };
  const pet = (type, extra) => addEnt(Object.assign({ kind: 'pet', type, name: 'your ' + MON[type].n, x: P.x + .8, y: P.y, hp: MON[type].hp, max: MON[type].hp, state: '', home: { x: P.x, y: P.y }, sect: P.sect || 0, ward: 0, order: 'follow', slots: 1, target: null, loyal: SK.LOYALTY.max, fedAt: S.GT, bondAt: S.GT, bonded: false }, extra || {}));
  const orig = SK.check, pass = v => { SK.check = () => ({ success: v, learn: null }); }, back = () => { SK.check = orig; };
  // control slots
  pet('dire_wolf'); pet('giant_spider'); out.slots = S.petCount() === 5;
  sk('animaltaming', 100); sk('animallore', 100); const wild = S.ents.find(e => e.kind === 'mon' && !e.gone && e.hp > 0);
  const rat = addEnt(Object.assign({}, wild, { type: 'rat', kind: 'mon', x: P.x + 1, y: P.y + .5, hp: MON.rat.hp, max: MON.rat.hp, target: null, state: 'idle', sp: null, id: 98001 }));
  P.task = null; S.tameStart(rat); out.slotRefused = !P.task && S.LOG.some(l => /too many followers/.test(l.t || l));
  for (const e of S.ents.slice()) if (e.kind === 'pet') S.rmEnt(e); S.rmEnt(rat);
  // bonding
  const b = pet('boar'); S.SF.addItem(P.pack, S.SF.newItem('marshroot', 3)); S.feedPet(b); out.tooSoon = !b.bonded;
  b.bondAt = S.GT - SK.BOND.secs - 1; const sd0 = S.saveData().pets.find(p => p.type === 'boar'); out.bondSaved = !!sd0 && sd0.bond === SK.BOND.secs;
  S.feedPet(b); out.bonded = b.bonded === true && S.saveData().pets.find(p => p.type === 'boar').bd === 1;
  S.killMon(b, null); out.ghost = b.gone !== false && P.petGhosts.length === 1 && P.petGhosts[0].type === 'boar' && S.petCount() === 2;
  out.ghostSaved = (S.saveData().char.petGhosts || []).length === 1;
  sk('veterinary', 50); P.task = null; S.reviveStart(); out.reviveNeedsSkill = !P.task;
  sk('veterinary', 90); sk('animallore', 90); P.pack.items = P.pack.items.filter(i => i.id !== 'bandage'); S.reviveStart(); out.reviveNeedsBandage = !P.task;
  S.SF.addItem(P.pack, S.SF.newItem('bandage', 2)); S.reviveStart(); out.reviving = !!P.task && P.task.kind === 'revive';
  S.setRng(() => 0); pass(true); const t = P.task; P.task = null; S.TASKS.revive(t); back(); S.setRng(null);
  const nb = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'boar'); out.revived = !!nb && nb.bonded && P.petGhosts.length === 0 && nb.hp === Math.max(1, Math.round(MON.boar.hp * SK.BOND.hp)) && S.SF.count(P.pack, 'bandage') === 1;
  S.killMon(nb, null); S.freeSpirit(); out.freed = P.petGhosts.length === 0 && S.petCount() === 0;
  const u = pet('boar'); S.killMon(u, null); out.unbondedGone = P.petGhosts.length === 0;
  // Discordance
  sk('musicianship', 100); sk('enticement', 100); if (!S.SF.count(P.pack, 'lute')) S.SF.addItem(P.pack, S.SF.newItem('lute', 1));
  const orc = addEnt(Object.assign({}, wild, { type: 'orc', kind: 'mon', x: P.x + 2, y: P.y, hp: MON.orc.hp, max: MON.orc.hp, target: null, state: 'idle', sp: null, id: 98002, discord: null }));
  const f0 = S.fighter(orc); P.bardReady = 0; P.cdA = {}; pass(true); S.discordUse(orc); back();
  const f1 = S.fighter(orc); out.discorded = !!orc.discord && f1.atk < f0.atk && f1.def < f0.def && f1.range[1] <= f0.range[1] && Math.abs(orc.discord.pct - SK.BARD.discordPct(100)) < 1e-9;
  P.bardReady = 0; P.cdA = {}; const n0 = S.LOG.length; S.discordUse(orc); out.once = S.LOG.slice(n0).some(l => /already in discord/.test(l.t || l));
  orc.discord.until = S.GT - 1; out.wearsOff = S.fighter(orc).atk === f0.atk;
  // the target frame's bard buttons name real abilities
  out.buttons = ['peace', 'entice', 'provoke', 'discordance', 'callpet', 'freepet'].every(i => !!S.ABIL[i]);
  S.rmEnt(orc);
  return out; }"""
GROW = """() => { const S = __SF, P = S.P, out = {}, SK = S.SF.SK, G = S.petGrowDev, MON = S.MON, { addEnt } = S.stableDev;
  for (const e of S.ents.slice()) if (e.kind === 'pet') S.rmEnt(e);
  const pet = addEnt({ kind: 'pet', type: 'boar', name: 'your boar', x: P.x + .8, y: P.y, hp: MON.boar.hp, max: MON.boar.hp, state: '', home: { x: P.x, y: P.y }, order: 'follow', slots: 1, target: null, loyal: 10, fedAt: S.GT, bondAt: S.GT, bonded: false });
  const rat = S.spawnMon('rat', 2, 0), deer = S.spawnMon('deer', 2, 1); deer.hp = deer.max = 9999; rat.hp = rat.max = 9999;
  const base = S.fighter(pet).atk; S.setRng(() => .001);
  for (let i = 0; i < 6; i++) { S.strikeOne(pet, rat); S.strikeOne(rat, pet); pet.hp = pet.max; }
  out.ratTeachesNothing = !pet.gr;
  const n0 = S.LOG.length; S.strikeOne(pet, deer); S.strikeOne(deer, pet);
  out.learned = !!pet.gr && pet.gr.a === 1 && pet.gr.t === 2 && pet.gr.d === 1 && pet.gr.h === 1 && pet.max === MON.boar.hp + 1;
  out.told = S.LOG.slice(n0).some(l => /grows more skilled at fighting/.test(l.t || l));
  S.strikeOne(pet, deer); out.onceAMinute = pet.gr.a === 1;
  for (let m = 0; m < 300; m++) { S.skipGT(SK.PET_GROW.cd); pet.hp = pet.max; S.strikeOne(pet, deer); S.strikeOne(deer, pet); }
  const half = SK.growCaps(MON.boar, false);
  out.halfUnbonded = ['a', 'd', 't', 'h'].every(k => pet.gr[k] === half[k]);
  out.fighterGrown = S.fighter(pet).atk === base + half.a / 10 && S.fighter(pet).range[1] === Math.round(MON.boar.dmg[1] * (1 + half.t / 1000));
  pet.bonded = true; S.skipGT(SK.PET_GROW.cd); S.strikeOne(pet, deer); out.bondedLearnsOn = pet.gr.a === half.a + 1;
  S.P.skills.animallore.v = 1000; const n1 = S.LOG.length; S.P.cdA = {}; G.loreUse(pet); out.lore = S.LOG.slice(n1).some(l => /fighting \\+\\d+\\.\\d.*of what it can learn/.test(l.t || l));
  const sv = S.saveData(), row = sv.pets.find(r => r.type === 'boar'); out.saved = !!row && row.gr && row.gr.a === pet.gr.a && row.gr.h === pet.gr.h;
  S.setRng(null); S.rmEnt(rat); S.rmEnt(deer); S.rmEnt(pet);
  return out; }"""
PILE = """() => { const S = __SF, P = S.P, out = {}, SK = S.SF.SK, SF = S.SF, D = S.stableDev, { ACT } = D;
  const rolf = S.ents.find(e => e.kind === 'npc' && /Rolf/.test(e.name));
  for (const e of S.ents.slice()) if (e.kind === 'pet' || e.kind === 'corpse') S.rmEnt(e);
  P.x = rolf.x + 1; P.y = rolf.y + .5; P.talkTo = rolf; P.stabled = []; P.mount = null; P.ghost = false; P.hp = SF.maxHp(P); P.str = 50;
  P.pack.items = P.pack.items.filter(i => !SF.ITEMS[i.id].trade); SF.addItem(P.pack, SF.newItem('gold', 700));
  ACT.packbuy({ t: 'pack_horse' }); const h = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'pack_horse');
  P.pack.items = P.pack.items.filter(i => i.id !== 'gold'); h.x = P.x + .8; h.y = P.y; P.sel = h; ACT.beastopen();
  for (let k = 0; k < 5; k++) { const o = SF.newItem('ore', 60); SF.addItem(P.pack, o); ACT.beastput({ u: P.pack.items.find(i => i.id === 'ore').uid }); }
  const gemId = Object.keys(SF.ITEMS).find(id => { const d = SF.ITEMS[id]; return d.trade && !d.stack && d.kg > 0 && d.kg <= .2 && !d.equip && !SK.packLoadRefusal({ id, qty: 1, uid: 1 }, []); });
  const gem = SF.newItem(gemId, 1); SF.addItem(P.pack, gem); ACT.beastput({ u: gem.uid });
  out.merged = h.cont.items.length === 2 && SF.count(h.cont, 'ore') === 300 && SF.count(h.cont, gemId) === 1;
  const ore = SF.ITEMS.ore.kg, room = () => Math.floor((SF.EQ.capFor(P).kg - SF.containerKg(P.pack)) / ore + 1e-9);
  const room0 = room(); out.tooHeavyWhole = room0 > 0 && room0 < 150;
  const crimes0 = S.NPCD.stats.illegal, noto0 = S.notoOf(P);
  S.killMon(h, null); const pile = S.ents.find(e => e.kind === 'corpse' && e.pile && !e.gone && /pack/.test(e.name));
  out.dropped = !!pile && SF.count(pile.cont, 'ore') === 300;
  const total = () => SF.count(P.pack, 'ore') + SF.count(pile.cont, 'ore');
  P.lootOpen = pile; S.openPanel('loot'); const oreIt = () => pile.cont.items.find(i => i.id === 'ore');
  ACT.take({ u: oreIt().uid, half: 1 }); out.halfTakesMostThatFits = SF.count(P.pack, 'ore') === room0 && total() === 300;
  const back = () => { for (const it of P.pack.items.filter(i => i.id === 'ore' || i.id === gemId)) SF.transfer(P.pack, pile.cont, it.uid); };
  back(); out.backOnPile = SF.count(pile.cont, 'ore') === 300 && SF.count(P.pack, 'ore') === 0;
  ACT.take({ u: oreIt().uid }); out.takeTakesMostThatFits = SF.count(P.pack, 'ore') === room0 && SF.count(pile.cont, 'ore') === 300 - room0;
  const n0 = S.LOG.length; ACT.take({ u: oreIt().uid }); out.zeroFit = SF.count(P.pack, 'ore') === room0 && total() === 300 && S.LOG.slice(n0).some(l => /heavy/.test(l.t || l));
  const n1 = S.LOG.length; ACT.take({ u: 987654 }); out.stale = total() === 300 && S.LOG.slice(n1).some(l => /gone/.test(l.t || l));
  back(); P.pack.items = P.pack.items.filter(i => i.id !== 'ore');
  // Take all: the ore is first and too heavy whole; the light valuable behind it still comes, and then as much ore as fits
  const first = pile.cont.items[0]; out.oreFirst = first.id === 'ore';
  ACT.takeall(); out.takeAllGetsValuable = SF.count(P.pack, gemId) === 1 && SF.count(pile.cont, gemId) === 0;
  out.takeAllTakesOre = SF.count(P.pack, 'ore') > 0 && room() === 0;   // then as much ore as fits: not one more unit would
  out.underLimit = SF.containerKg(P.pack) <= SF.EQ.capFor(P).kg + 1e-9;
  out.conserved = total() === 300;
  out.noCrime = S.NPCD.stats.illegal === crimes0 && S.notoOf(P) === noto0 && !pile.crimeBy;
  // trips: drop what you carry elsewhere and come back until the pile is empty
  let trips = 0; while (SF.count(pile.cont, 'ore') && trips < 20) { P.pack.items = P.pack.items.filter(i => i.id !== 'ore' && i.id !== gemId); ACT.takeall(); trips++; }
  out.emptiedInTrips = !pile.cont.items.length && trips >= 3 && trips < 20;
  // save and expiry hold for what is left
  SF.addItem(pile.cont, SF.newItem('ore', 120)); const sd = S.saveData(); const sp = (sd.piles || []).find(q => Math.hypot(q.x - pile.x, q.y - pile.y) < .01);
  out.saved = !!sp && sp.items.reduce((a, i) => a + (i.id === 'ore' ? i.qty : 0), 0) === 120 && sp.left > 0 && sp.left <= 600;
  P.pack.items = P.pack.items.filter(i => i.id !== 'ore'); pile.expires = S.GT - 1; ACT.take({ u: oreIt().uid }); out.expired = SF.count(P.pack, 'ore') === 0;
  P.str = 60; return out; }"""
errs = []; fails = 0
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1280, 'height': 720})
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(600); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'tamer'}); pg.wait_for_timeout(1200)
  out = pg.evaluate(SCRIPT)
  for k in ['stayLeft', 'followCame', 'foundWall', 'followLegal', 'stayNearOwn', 'noOverlap']:
    ok = out.get(k) is True; fails += not ok; print(('ok   ' if ok else 'FAIL ') + k)
  out = pg.evaluate(STABLE)
  for k in ['fiveStables', 'standing', 'max2', 'rule', 'panel', 'inA', 'inB', 'fullRefused', 'farRefused', 'saved', 'claimed', 'oweRefused']:
    ok = out.get(k) is True; fails += not ok; print(('ok   ' if ok else 'FAIL ') + 'stables: ' + k)
  out = pg.evaluate(PACK)
  for k in ['species', 'forSale', 'bought', 'tooPoor', 'panel', 'loaded', 'tooHeavy', 'saved', 'loadedNotStabled', 'reach', 'unloaded', 'dropped']:
    ok = out.get(k) is True; fails += not ok; print(('ok   ' if ok else 'FAIL ') + 'pack animals: ' + k)
  out = pg.evaluate(PILE)
  for k in ['merged', 'tooHeavyWhole', 'dropped', 'halfTakesMostThatFits', 'backOnPile', 'takeTakesMostThatFits', 'zeroFit', 'stale', 'oreFirst', 'takeAllGetsValuable', 'takeAllTakesOre', 'underLimit', 'conserved', 'noCrime', 'emptiedInTrips', 'saved', 'expired']:
    ok = out.get(k) is True; fails += not ok; print(('ok   ' if ok else 'FAIL ') + 'pack pile: ' + k + ('' if ok else ' ' + str(out)))
  out = pg.evaluate(CARD)
  for k in ['ride', 'pack', 'theirs', 'neverGuessed', 'asks', 'asksEach', 'twice']:
    ok = out.get(k) is True; fails += not ok; print(('ok   ' if ok else 'FAIL ') + 'the pet card: ' + k + ('' if ok else ' ' + str(out)))
  out = pg.evaluate(RIDE)
  for k in ['forSale', 'bought', 'packNotRidden', 'far', 'mounted', 'button', 'pace', 'follower', 'saved', 'dismounted', 'coat', 'oneTapSelects', 'dblMounts', 'lightStays', 'thrown', 'death', 'ghostRefused']:
    ok = out.get(k) is True; fails += not ok; print(('ok   ' if ok else 'FAIL ') + 'mounts: ' + k)
  out = pg.evaluate(DEPTH)
  for k in ['slots', 'slotRefused', 'tooSoon', 'bondSaved', 'bonded', 'ghost', 'ghostSaved', 'reviveNeedsSkill', 'reviveNeedsBandage', 'reviving', 'revived', 'freed', 'unbondedGone', 'discorded', 'once', 'wearsOff', 'buttons']:
    ok = out.get(k) is True; fails += not ok; print(('ok   ' if ok else 'FAIL ') + 'pet depth: ' + k + ('' if ok else ' ' + str(out)))
  out = pg.evaluate(GROW)
  for k in ['ratTeachesNothing', 'learned', 'told', 'onceAMinute', 'halfUnbonded', 'fighterGrown', 'bondedLearnsOn', 'lore', 'saved']:
    ok = out.get(k) is True; fails += not ok; print(('ok   ' if ok else 'FAIL ') + 'pets that grow: ' + k + ('' if ok else ' ' + str(out)))
  for e in errs: fails += 1; print('FAIL page error: ' + e)
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
