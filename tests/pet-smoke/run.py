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
RIDE = """() => { const S = __SF, P = S.P, out = {}, SK = S.SF.SK, D = S.stableDev, { ACT, MON } = D;
  const rolf = S.ents.find(e => e.kind === 'npc' && /Rolf/.test(e.name));
  for (const e of S.ents.slice()) if (e.kind === 'pet' || e.kind === 'corpse') S.rmEnt(e);
  P.x = rolf.x + 1; P.y = rolf.y + .5; P.talkTo = rolf; P.stabled = []; P.mount = null; P.hp = S.SF.maxHp(P);
  P.pack.items = P.pack.items.filter(i => i.id !== 'gold'); S.SF.addItem(P.pack, S.SF.newItem('gold', 1200));
  D.openPanel('trainer'); out.forSale = !!document.querySelector('[data-a="packbuy"][data-t="horse"]');
  ACT.packbuy({ t: 'horse' }); const h = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'horse');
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
  S.setRng(() => 0); P.sel = back; S.rideMount(back); const mx = S.SF.maxHp(P);
  S.damagePlayer(Math.max(1, Math.floor(mx * SK.RIDE.heavy) - 1), null, 'phys'); out.lightStays = !!P.mount;
  P.hp = mx; S.damagePlayer(Math.ceil(mx * SK.RIDE.heavy), null, 'phys'); const t = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'horse');
  out.thrown = !P.mount && !!t && t.order === 'stay';
  t.x = P.x + .8; t.y = P.y; P.sel = t; S.rideMount(t); P.hp = mx; S.damagePlayer(mx * 3, null, 'phys');
  const w = S.ents.find(e => e.kind === 'pet' && !e.gone && e.type === 'horse'); out.death = P.ghost && !P.mount && !!w && w.order === 'stay';
  w.x = P.x + .8; w.y = P.y; P.sel = w; S.rideMount(w); out.ghostRefused = !P.mount;
  S.setRng(null);
  return out; }"""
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
  out = pg.evaluate(RIDE)
  for k in ['forSale', 'bought', 'packNotRidden', 'far', 'mounted', 'button', 'pace', 'follower', 'saved', 'dismounted', 'lightStays', 'thrown', 'death', 'ghostRefused']:
    ok = out.get(k) is True; fails += not ok; print(('ok   ' if ok else 'FAIL ') + 'mounts: ' + k)
  for e in errs: fails += 1; print('FAIL page error: ' + e)
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
