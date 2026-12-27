# Export the game world for the server: tiles, wall / prop colliders, and every starting town's spawn, straight from the
# built game (the world is generated deterministically by src/game.js genWorld + anniabreen.js + frontier.js).
#   python3 tools/export-world.py [Shardfall_vX.html]          writes server/data/world.bin.gz and server/data/world.json
#   python3 tools/export-world.py --check [Shardfall_vX.html]  fails if the committed files no longer match the build
# Since Server Creatures v1 it also exports the creature population: server/data/population.json (species and spawners) and
# server/data/ground.bin.gz (one byte per tile: 1 protected ground, 2 no spawning), and checks that a creature may stand exactly
# where the game's canStand({ kind: 'mon' }) says, using shared/collision.js plus the protected-ground bit.
# Since Server Economy v1 it also exports the counters: server/data/economy.json (every banker's and shopkeeper's post, what each
# kind of shop sells and the build's price list, src/online.js onEconomySource). Since Server Trainers v1 also every teacher's post
# and what each role teaches (SK.TRAINERS).
# Since MP-04-05 / MP-05-04 (gathering online) it also exports the resource nodes: server/data/resources.bin.gz (one byte per
# tile: kind | grade << 2, src/online.js onResourceSource) and server/data/resources.json (its hash, the crafting stations (MP-05-05), the dungeon levels with their
# own ore table, what each forage ground gives, the fishing grades). Since MP-05-09d also the dungeons' fixtures (hoards, tombs,
# shrines, cages, bowls) with what each level's pay and wake, and a spawner for each creature a fixture can call; since MP-05-09e
# where the bosses' summons appear (resources.json summons) and a spawner for each summoned kind (sm:<type>); since MP-05-09f a
# spawner for each kind of treasure guardian (tm:<type>); since MP-05-10 the optional quests (resources.json quests) and a
# spawner for each practice drill (tut:<key>; MP-05-10c adds tut:crab, the beacon's wreck crab, and the beacon itself); since MP-05-10b the Quay's guild officers who give work ('quest' posts) and the
# Quay's marked faces and Mara's anvil (resources.json quests.quay). Since MP-04-02 also the townsfolk with a daily routine
# (server/data/townsfolk.json: who, their home, and where each block of their day takes them, src/online.js onTownsfolkSource;
# since MP-04-02e the beds upstairs and the upper floors' stairs; since MP-04-02f Mynoc's forge apprentice's fetch round, people[].steps; since MP-04-02g four spots for Abeerdoom's work blocks).
# Since MP-08h-01 (player housing) also where a house may stand: server/data/housing.bin.gz (one reason byte per tile, shared/housing.js
# H.R; 0: open to a house; src/online.js onHousingSource) and its hash and counts in resources.json housing.
# Since BW-02 (the banner war) also the strongholds' banner stones and standard plinths and the four town pedestals (resources.json banner).
# Since MP-04-04e part 2 also the adventurers' towns (townsfolk.json advTowns: hubs, newcomers' homes, ways to the hubs, the roads between them).
# Since MP-04-04e part 3 also the Ashfen outlaws among the adventurers (crim) and the dungeon expeditions (townsfolk.json expeditions:
# the Sunken Bell's levels, stairs and power, the way to it from each adventurers' town).
# Checks every time: the world is identical on two separate loads (determinism) and shared/collision.js canStand answers
# exactly like the game's canStand on 300 000 random points, around every collider and around every tree / rock / reed.
# Needs Python Playwright and Google Chrome (CHROME=path to override).
import asyncio, base64, glob, gzip, hashlib, json, os, re, sys, threading, http.server, functools
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_BIN = os.path.join(ROOT, 'server', 'data', 'world.bin.gz')
OUT_JSON = os.path.join(ROOT, 'server', 'data', 'world.json')
OUT_POP = os.path.join(ROOT, 'server', 'data', 'population.json')
OUT_GROUND = os.path.join(ROOT, 'server', 'data', 'ground.bin.gz')
OUT_ECO = os.path.join(ROOT, 'server', 'data', 'economy.json')
OUT_RES = os.path.join(ROOT, 'server', 'data', 'resources.json')
OUT_RES_BIN = os.path.join(ROOT, 'server', 'data', 'resources.bin.gz')
OUT_FOLK = os.path.join(ROOT, 'server', 'data', 'townsfolk.json')
OUT_HOUSE_BIN = os.path.join(ROOT, 'server', 'data', 'housing.bin.gz')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')

def latest_build():
    v = lambda f: [int(x) for x in re.sub(r'^.*Shardfall_v|\.html$', '', f).split('.')]
    files = [f for f in glob.glob(os.path.join(ROOT, 'Shardfall_v*.html')) if re.search(r'Shardfall_v[\d.]+\.html$', f)]
    return max(files, key=v)

def serve(port_holder):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=ROOT)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), h); port_holder.append(srv.server_address[1]); srv.serve_forever()

EXPORT_JS = """async () => {
  const s = __ONLINE.worldSource(); const C = SF_COLLISION; const w = C.makeWorld(s);
  let seed = 20261128; const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  let n = 0, diff = 0; const ex = [];
  const cmp = (x, y) => { n++; if (s.gameStand(x, y) !== C.canStand(w, x, y)) { diff++; if (ex.length < 10) ex.push([x, y]); } };
  for (let i = 0; i < 300000; i++) cmp(rnd() * s.W, rnd() * s.H);
  for (const r of s.rects) for (let k = 0; k < 8; k++) cmp(r[0] - .5 + rnd() * (r[2] - r[0] + 1), r[1] - .5 + rnd() * (r[3] - r[1] + 1));
  // MP-05-01b: with every door shut, a closed leaf blocks exactly as the game's colBlocked does; then all open again for the export
  s.setDoors(false); w.doors.forEach((d, i) => C.setDoor(w, i, false));
  for (const d of w.doors) for (let k = 0; k < 24; k++) cmp(d[3] - .6 + rnd() * (d[5] - d[3] + 1.2), d[4] - .6 + rnd() * (d[6] - d[4] + 1.2));
  s.setDoors(true); w.doors.forEach((d, i) => C.setDoor(w, i, true));
  let soft = 0; for (let i = 0; i < s.tiles.length && soft < 40000; i += 97) if (w.soft[s.tiles[i]]) { soft++; const x = i % s.W, y = (i - x) / s.W; for (let k = 0; k < 4; k++) cmp(x - .3 + rnd() * 1.6, y - .3 + rnd() * 1.6); }
  const pop = s.population(); const gr = Uint8Array.from(atob(pop.ground.mask), c => c.charCodeAt(0));
  let mn = 0, mdiff = 0; const mex = [];
  const mcmp = (x, y) => { mn++; const ours = C.canStand(w, x, y) && !(gr[Math.floor(y) * s.W + Math.floor(x)] & 1); if (s.monStand(x, y) !== ours) { mdiff++; if (mex.length < 10) mex.push([x, y]); } };
  for (let i = 0; i < 100000; i++) mcmp(rnd() * s.W, rnd() * s.H);
  for (const sp of pop.spawners) for (let k = 0; k < 6; k++) mcmp(sp.x + (rnd() - .5) * 2 * sp.r, sp.y + (rnd() - .5) * 2 * sp.r);
  const economy = s.economy(); const resources = s.resources();
  let wbad = 0; const wex = []; { const wt = resources.watch, was = w.doors.map((d, i) => C.doorOpen(w, i)); w.doors.forEach((d, i) => C.setDoor(w, i, true));   // MP-04-03c: every shift guard's walk, sampled, with every door open (he opens them)
    const seg = l => { for (let i = 1; i < l.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) * 6)); for (let k = 0; k <= n; k++) if (!C.canStand(w, l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k / n, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k / n)) { wbad++; wex.push([l[i - 1], l[i]]); return; } } };
    for (const st of wt.sites || []) st.legs.forEach(seg); for (const sh of wt.shifts || []) { seg(sh.out); seg(sh.back); }
    was.forEach((o, i) => C.setDoor(w, i, o)); }
  const spawns = s.townSpawns(); const bin = C.encode(w);
  const folk = s.townsfolk(); let fbad = 0; for (const f of folk) for (const b of f.blocks) for (const p of b[3]) if (!C.canStand(w, p[0], p[1])) fbad++; for (const f of folk) for (const l of Object.values(f.steps || {})) for (const p of l) if (!C.canStand(w, p[0], p[1])) fbad++;   // MP-04-02 (MP-04-02f: a routine's steps too), last: it moves the clock and puts it back
  const shelters = s.folkShelters(), folkLines = s.folkLines(); for (const t in shelters) for (const p of shelters[t]) if (!C.canStand(w, p[0], p[1])) fbad++;   // MP-04-02b
  const seats = s.folkSeats(); for (const p of seats) if (!C.canStand(w, p[0], p[1])) fbad++;   // MP-04-02c
  const storeys = s.folkStoreys(); for (const st of storeys) for (const p of [st.foot, st.landing]) if (!C.canStand(w, p[0], p[1])) fbad++;   // MP-04-02e
  const trader = s.trader(); if (trader) { for (const t in trader.markets) for (const p of [trader.markets[t], trader.beside[t]]) if (!C.canStand(w, p[0], p[1])) fbad++;   // MP-04-01b: every point of the cart road, sampled, with every door shut
    w.doors.forEach((d, i) => C.setDoor(w, i, false)); for (const r of Object.values(trader.roads).concat(trader.raid ? [trader.raid.path] : [])) for (let i = 1; i < r.length; i++) { const n = Math.ceil(Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) * 6); for (let k = 0; k <= n; k++) if (!C.canStand(w, r[i - 1][0] + (r[i][0] - r[i - 1][0]) * k / n, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * k / n)) { fbad++; break; } } w.doors.forEach((d, i) => C.setDoor(w, i, true)); }
  const adventurers = s.adventurers(); let abad = 0; w.doors.forEach((d, i) => C.setDoor(w, i, false));   // MP-04-04d: homes and every way out, sampled with every door shut
  for (const a of adventurers) { if (!C.canStand(w, a.home[0], a.home[1])) abad++; for (const g of a.grounds) { const r = g.path; for (let i = 1; i < r.length; i++) { const n = Math.ceil(Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) * 6); for (let k = 0; k <= n; k++) if (!C.canStand(w, r[i - 1][0] + (r[i][0] - r[i - 1][0]) * k / n, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * k / n)) { abad++; break; } } } }
  const expeditions = s.expeditions ? s.expeditions() : null;   // MP-04-04e part 3: the way from each town to the Sunken Bell, and the Bell's stairs, sampled with every door shut
  if (expeditions) for (const D of expeditions.dungeons) { for (const r of Object.values(D.ways)) for (let i = 1; i < r.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) * 6)); for (let k = 0; k <= n; k++) if (!C.canStand(w, r[i - 1][0] + (r[i][0] - r[i - 1][0]) * k / n, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * k / n)) { abad++; break; } }
    for (const L of D.levels) for (const p of [L.entry, L.upTo].concat(L.downTo ? [L.downTo] : [])) if (!C.canStand(w, p[0], p[1])) abad++; }
  const roadlife = s.roadlife();   // Living World part 2: every point of the bards' roads sampled with every door open (they walk through the inns' doors), the venues and posts standable
  let rbad = 0; if (roadlife) { w.doors.forEach((d, i) => C.setDoor(w, i, true)); for (const p of Object.values(roadlife.venues).concat(Object.values(roadlife.towns).map(t => t.crier).filter(Boolean))) if (!C.canStand(w, p[0], p[1])) rbad++;
    for (const r of Object.values(roadlife.roads)) for (let i = 1; i < r.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) * 6)); for (let k = 0; k <= n; k++) if (!C.canStand(w, r[i - 1][0] + (r[i][0] - r[i - 1][0]) * k / n, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * k / n)) { rbad++; break; } } w.doors.forEach((d, i) => C.setDoor(w, i, false)); }
  const advTowns = s.advTowns();   // MP-04-04e part 2: newcomers' homes, the ways to the hubs and the roads between them, sampled with every door shut
  if (advTowns) { for (const t in advTowns.guests) for (const p of advTowns.guests[t]) if (!C.canStand(w, p[0], p[1])) abad++;
    for (const r of Object.values(advTowns.toHub).concat(Object.values(advTowns.roads), Object.keys(advTowns.guests).flatMap(t => advTowns.guests[t].map(p => [advTowns.hubs[t], p])))) for (let i = 1; i < r.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) * 6)); for (let k = 0; k <= n; k++) if (!C.canStand(w, r[i - 1][0] + (r[i][0] - r[i - 1][0]) * k / n, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * k / n)) { abad++; break; } } }
  w.doors.forEach((d, i) => C.setDoor(w, i, true));
  let b64 = ''; for (let i = 0; i < bin.length; i += 0x8000) b64 += String.fromCharCode.apply(null, bin.subarray(i, i + 0x8000));
  const keepers = s.keepers(); let kbad = 0;   // MP-04-02h: the keepers' routines: a counter of the export for each, every spot standable on the server's collision (the server finds the ways between them)
  for (const k of keepers) { if (!economy.posts.some(p => p.key === k.key)) kbad++; for (const l of Object.values(k.steps || {})) for (const p of l) if (!C.canStand(w, p[0], p[1])) kbad++; }
  return { W: s.W, H: s.H, rects: s.rects.length, doors: w.doors.length, hash: C.hash(w), compared: n, diff, ex, spawns, shrines: s.shrines, bin: btoa(b64), species: pop.species, spawners: pop.spawners, camps: pop.camps, sightBlock: pop.sightBlock, ground: pop.ground.mask, mcompared: mn, mdiff, mex, economy, resources, folk, shelters, folkLines, seats, storeys, trader, adventurers, advTowns, expeditions, roadlife, keepers, kbad, rbad, abad, fbad, wbad, wex };
}"""

async def load(browser, url):
    ctx = await browser.new_context(); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route(re.compile(r'^https?://(?!127\.0\.0\.1)'), lambda r: r.abort())   # the game makes no network calls it needs here
    await pg.goto(url); await pg.wait_for_selector('[data-c=new]')
    ok = await pg.evaluate("__CC.quick({name:'Cartographer', template:'swordsman', town:'quay'})")
    if not ok: raise SystemExit('the game did not start')
    r = await pg.evaluate(EXPORT_JS); await ctx.close()
    if errs: raise SystemExit('page errors: ' + '; '.join(errs[:3]))
    return r

async def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]; check = '--check' in sys.argv
    build = os.path.abspath(args[0]) if args else latest_build(); name = os.path.basename(build)
    ph = []; threading.Thread(target=serve, args=(ph,), daemon=True).start()
    while not ph: await asyncio.sleep(.05)
    url = f'http://127.0.0.1:{ph[0]}/{name}'
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        a = await load(b, url); c = await load(b, url); await b.close()
    if a['hash'] != c['hash'] or a['bin'] != c['bin']: raise SystemExit('FAIL the world differs between two loads: world generation is not deterministic')
    if a['spawners'] != c['spawners'] or a['camps'] != c['camps'] or a['species'] != c['species'] or a['ground'] != c['ground']: raise SystemExit('FAIL the creature population differs between two loads: not deterministic')
    print(f"ok   deterministic world {a['W']}x{a['H']}, {a['rects']} colliders, {a['doors']} doors, hash {a['hash']}")
    if a['diff']: raise SystemExit(f"FAIL shared/collision.js disagrees with the game's canStand on {a['diff']} of {a['compared']} points, e.g. {a['ex'][:3]}")
    print(f"ok   shared/collision.js matches the game's canStand on all {a['compared']} sampled points")
    if a['mdiff']: raise SystemExit(f"FAIL creature footing disagrees with the game's canStand(mon) on {a['mdiff']} of {a['mcompared']} points, e.g. {a['mex'][:3]}")
    print(f"ok   creature footing (collision + protected ground) matches the game on all {a['mcompared']} sampled points; {len(a['spawners'])} spawners, {len(a['species'])} species")
    ids = {c['id'] for c in a['camps']}
    if not a['camps'] or any(s.get('camp') and s['camp'] not in ids for s in a['spawners']) or any(c['cap'] < 1 or c['recover'] <= 0 or c['trickle'] <= 0 for c in a['camps']): raise SystemExit(f"FAIL a camp spawner has no camp, or a camp has no strength or recovery (MP-04-04a)")
    print(f"ok   {len(a['camps'])} camps that stay cleared and recover ({', '.join(c['id'] for c in a['camps'])}) (MP-04-04a)")
    ground = base64.b64decode(a['ground'])
    pop = { 'format': 1, 'build': re.sub(r'^Shardfall_v|\.html$', '', name), 'world': a['hash'], 'groundSha256': hashlib.sha256(ground).hexdigest(),
            'sightBlock': a['sightBlock'], 'species': a['species'], 'spawners': a['spawners'], 'camps': a['camps'], 'note': 'Generated by tools/export-world.py from the game build. Do not edit by hand.' }
    if a['economy'] != c['economy']: raise SystemExit('FAIL the counters differ between two loads: not deterministic')
    eco = { 'format': 1, 'build': re.sub(r'^Shardfall_v|\.html$', '', name), 'world': a['hash'], **a['economy'], 'note': 'Generated by tools/export-world.py from the game build. Do not edit by hand.' }
    print(f"ok   {len(eco['posts'])} counters ({sum(1 for p in eco['posts'] if p['kind'] == 'bank')} banks, {sum(1 for p in eco['posts'] if p['kind'] == 'trainer')} trainers, {sum(1 for p in eco['posts'] if p['kind'] == 'quest')} quest givers), {len(eco['shops'])} kinds of shop, {len(eco['prices'])} prices, {len(eco['trainers'])} roles that teach")
    if a['resources'] != c['resources']: raise SystemExit('FAIL the resource nodes differ between two loads: not deterministic')
    rv = a['resources']; layer = base64.b64decode(rv['layer'])
    if len(layer) != a['W'] * a['H']: raise SystemExit('FAIL the resource layer is not one byte per tile')
    hraw = base64.b64decode(rv['housing']['mask'])
    if len(hraw) != a['W'] * a['H']: raise SystemExit('FAIL the housing mask is not one byte per tile')
    housing = { 'W': rv['housing']['W'], 'H': rv['housing']['H'], 'sha256': hashlib.sha256(hraw).hexdigest(), 'count': rv['housing']['count'], 'spots': rv['housing']['spots'] }
    res = { 'format': 1, 'build': re.sub(r'^Shardfall_v|\.html$', '', name), 'world': a['hash'], 'W': rv['W'], 'H': rv['H'], 'nodes': rv['nodes'], 'sha256': hashlib.sha256(layer).hexdigest(),
            'levels': rv['levels'], 'forage': rv['forage'], 'water': rv['water'], 'fishing': rv['fishing'], 'stations': rv['stations'], 'chests': rv['chests'], 'devices': rv['devices'], 'fixtures': rv['fixtures'], 'pockets': rv['pockets'], 'summons': rv['summons'], 'wades': rv['wades'], 'quests': rv['quests'], 'inns': rv['inns'], 'watch': rv['watch'], 'banner': rv['banner'], 'voyages': rv['voyages'], 'housing': housing, 'note': 'Generated by tools/export-world.py from the game build. Do not edit by hand.' }
    print(f"ok   {rv['nodes']} resource nodes, {len(rv['levels'])} dungeon levels with their own ore, {len(rv['pockets'])} dungeon levels in all (no rune marks there)")
    if len(rv['inns']) < 6 or any(r[2] <= r[0] or r[3] <= r[1] for r in rv['inns']): raise SystemExit(f"FAIL the inns are missing or empty ({len(rv['inns'])}) (D-05 logout rule)")
    print(f"ok   {len(rv['inns'])} inn rooms where a character out of combat logs out at once ({', '.join(sorted({r[4] for r in rv['inns']}))}) (D-05)")
    hs = housing; hc = hs['count']; land = sum(v for k, v in hc.items() if k not in ('water', 'pocket'))
    if hs['W'] != a['W'] or hs['H'] != a['H'] or not hc.get('ok') or hc['ok'] < land * .05 or any(hc.get(k, 0) == 0 for k in ('town', 'starter', 'road', 'spawn', 'node', 'site', 'island')): raise SystemExit(f"FAIL the housing mask is missing a rule or leaves almost no land for houses (MP-08h-01): {hc}")
    print(f"ok   housing mask: {hc['ok']} of {land} land tiles open to a house ({100 * hc['ok'] / land:.1f} %), {hs['spots']} places a cottage fits; kept free: {', '.join(f'{k} {v}' for k, v in sorted(hc.items()) if k != 'ok')} (MP-08h-01)")
    vy = rv['voyages']; caps = [p for p in eco['posts'] if p['kind'] == 'boat']
    if len(vy['routes']) < 4 or len(vy['gates']) < 3 or any(p.get('route') not in {r['id'] for r in vy['routes']} for p in caps) or {r['id'] for r in vy['routes']} - {p.get('route') for p in caps}: raise SystemExit(f"FAIL the boats and moongates are missing ({len(vy['routes'])} routes, {len(vy['gates'])} moongates, {len(caps)} captains) or a route has no captain (UOR-1e)")
    print(f"ok   {len(vy['routes'])} boat and ferry routes ({', '.join(r['id'] for r in vy['routes'])}) with {len(caps)} captains and crews, {len(vy['gates'])} public moongates ({', '.join(g['n'] for g in vy['gates'])}) (UOR-1e)")
    wt = rv['watch']
    if len(wt['posts']) < 20 or any(p[2] not in wt['jur'] for p in wt['posts']) or 'abeerdoom' not in wt['jur']: raise SystemExit(f"FAIL the town watch is missing ({len(wt['posts'])} posts) or a guard's town has no jurisdiction (MP-04-03)")
    print(f"ok   {len(wt['posts'])} guards of the town watch in {len(wt['jur'])} guarded towns ({', '.join(sorted(wt['jur']))}) (MP-04-03)")
    if len(wt.get('shifts', [])) != 8 or len(wt.get('sites', [])) != 4 or any(sh['i'] >= len(wt['posts']) or wt['posts'][sh['i']][2] != 'abeerdoom' for sh in wt['shifts']): raise SystemExit(f"FAIL Abeerdoom's shift guards are missing: {len(wt.get('shifts', []))} of 8 guards, {len(wt.get('sites', []))} of 4 patrol sites (MP-04-03c)")
    if a['wbad']: raise SystemExit(f"FAIL {a['wbad']} of the shift guards' walks cross ground nobody can stand on (MP-04-03c), e.g. {a['wex'][:4]}")
    print(f"ok   {len(wt['shifts'])} Abeerdoom shift guards walking {len(wt['sites'])} patrol rounds ({sum(len(l) for st in wt['sites'] for l in st['legs'])} waypoints) (MP-04-03c)")
    if not any(st[0] == 'forge' for st in rv['stations']) or not any(st[0] == 'anvil' for st in rv['stations']): raise SystemExit('FAIL no forge or anvil among the crafting stations')
    print(f"ok   {len(rv['stations'])} crafting stations (forges, anvils, workbenches, stills, cooking fires)")
    if not rv['chests'] or not any(c[4] for c in rv['chests']) or not rv['devices']['levers'] or not rv['devices']['walls']: raise SystemExit('FAIL no chests, mimics, levers or false walls among the dungeon devices')
    print(f"ok   {len(rv['chests'])} chests ({sum(1 for c in rv['chests'] if c[4])} mimics), {len(rv['devices']['levers'])} levers, {len(rv['devices']['walls'])} false walls (MP-05-09b)")
    fx = rv['fixtures']; kinds = {k: sum(1 for f in fx['list'] if f[0] == k) for k in ('hoard', 'tomb', 'shrine', 'cage', 'bowl')}
    if not all(kinds.values()): raise SystemExit(f"FAIL a kind of dungeon fixture is missing: {kinds}")
    if any(f[3] not in fx['levels'] for f in fx['list']): raise SystemExit('FAIL a dungeon fixture stands on a level with no numbers')
    print(f"ok   {len(fx['list'])} dungeon fixtures: {kinds['hoard']} hoards, {kinds['tomb']} tombs, {kinds['shrine']} shrines, {kinds['cage']} cages, {kinds['bowl']} bowls (MP-05-09d)")
    sm = rv['summons']
    if len(sm['risen']) != 4 or not sm['altar'] or not sm['pools']: raise SystemExit(f"FAIL the Lich's rising places or the Archdaemon's altar and pools are missing: {sm}")
    if not all(any(s['key'] == f'sm:{t}' for s in a['spawners']) for t in ('kings_reflection', 'wyrm_brood', 'risen_knight', 'bound_daemon')): raise SystemExit('FAIL a summoned creature has no spawner (MP-05-09e)')
    print(f"ok   summons: {len(sm['risen'])} places the risen knights rise, the altar and {len(sm['pools'])} flood pools (MP-05-09e)")
    wd = rv['wades']
    if not wd or any(len(b) != 4 or b[2] <= b[0] or b[3] <= b[1] for b in wd): raise SystemExit(f"FAIL Wyrmhold's blood channels are missing or malformed (MP-05-09g): {wd}")
    print(f"ok   {len(wd)} blood channels that slow a wader (MP-05-09g)")
    qd = rv['quests']
    if not qd['quests'] or not qd['mine'] or not qd['anvils'] or len(qd['practice']) != 6 or not qd.get('beacon') or not any(q['id'] == 'LQ1' for q in qd['quests']) or any(not any(s['key'] == f"tut:{p['key']}" for s in a['spawners']) for p in qd['practice']): raise SystemExit(f"FAIL the Abeerdoom tutorial quests, the King's Mine face, its anvils or the practice drills are missing (MP-05-10)")
    print(f"ok   {len(qd['quests'])} optional quests ({', '.join(q['id'] for q in qd['quests'])}), {len(qd['anvils'])} Abeerdoom anvils, {len(qd['practice'])} practice drills (MP-05-10), {len((qd.get('quay') or {}).get('faces') or [])} marked Quay faces (MP-05-10b)")
    if a['folk'] != c['folk'] or a['shelters'] != c['shelters'] or a['folkLines'] != c['folkLines'] or a['seats'] != c['seats'] or a['storeys'] != c['storeys'] or a['trader'] != c['trader'] or a['adventurers'] != c['adventurers'] or a['advTowns'] != c['advTowns'] or a['expeditions'] != c['expeditions'] or a['roadlife'] != c['roadlife'] or a['keepers'] != c['keepers']: raise SystemExit('FAIL the townsfolk differ between two loads: not deterministic')
    if any(not a['shelters'].get(t) for t in {f['town'] for f in a['folk']}) or not a['folkLines'].get('shelter'): raise SystemExit('FAIL a town of the townsfolk has no shelter, or the shelter line is missing (MP-04-02b)')
    if len(a['seats']) < 20: raise SystemExit(f"FAIL the inns' chairs are missing ({len(a['seats'])}) (MP-04-02c)")
    up = [p for f in a['folk'] for b in f['blocks'] for p in b[3] if 2100 <= p[0] <= 2600 and 12 <= p[1] <= 120]
    if any(not any(st['box'][0] <= p[0] < st['box'][2] and st['box'][1] <= p[1] < st['box'][3] for st in a['storeys']) for p in up): raise SystemExit('FAIL a bed upstairs is on no upper floor with a stair (MP-04-02e)')
    if not up or not any(f['id'].startswith('npc:') and any(b[2] == 'sleep' for b in f['blocks']) and 'lodger' == f.get('prof') for f in a['folk']): raise SystemExit('FAIL nobody sleeps upstairs, or the King\'s Rest lodgers are missing (MP-04-02e)')
    if not any(f.get('prof') == 'apprentice' and len((f.get('steps') or {}).get('fetch') or []) == 2 for f in a['folk']) or not a['folkLines'].get('mustercall'): raise SystemExit('FAIL Mynoc\'s forge apprentice has no fetch round, or the muster call is missing (MP-04-02f)')
    if a['fbad']: raise SystemExit(f"FAIL {a['fbad']} townsfolk spots are not standable on the server's collision (MP-04-02)")
    if len(a['folk']) < 40 or len({f['id'] for f in a['folk']}) != len(a['folk']): raise SystemExit(f"FAIL the townsfolk are missing or their ids repeat ({len(a['folk'])})")
    folk = { 'format': 1, 'build': re.sub(r'^Shardfall_v|\.html$', '', name), 'world': a['hash'], 'people': a['folk'], 'shelters': a['shelters'], 'lines': a['folkLines'], 'seats': a['seats'], 'storeys': a['storeys'], 'trader': a['trader'], 'adventurers': a['adventurers'], 'advTowns': a['advTowns'], 'expeditions': a['expeditions'], 'roadlife': a['roadlife'], 'keepers': a['keepers'], 'note': 'Generated by tools/export-world.py from the game build. Do not edit by hand.' }
    tr = a['trader']
    if not tr or set(tr['roads']) != {f"{x}>{tr['route'][(i + 1) % len(tr['route'])]}" for i, x in enumerate(tr['route'])} or not tr['shop'] or not tr['escort']: raise SystemExit('FAIL the travelling merchant, his escort, his goods or a leg of his cart road is missing (MP-04-01b)')
    rd = tr.get('raid')
    if not rd or len(rd['path']) < 2 or rd['camp'] != 'brigands': raise SystemExit('FAIL the raids on the merchant: no raiding camp or no way down to the ambush point (MP-04-01c)')
    print(f"ok   raids on the merchant from {rd['camp']}: ambush point {rd['spot']}, the way down {sum(((rd['path'][i][0] - rd['path'][i - 1][0]) ** 2 + (rd['path'][i][1] - rd['path'][i - 1][1]) ** 2) ** .5 for i in range(1, len(rd['path']))):.0f} m (MP-04-01c)")
    print(f"ok   the travelling merchant {tr['name']} with {tr['escort']['name']}: {', '.join(f'{k} {sum(((r[i][0] - r[i - 1][0]) ** 2 + (r[i][1] - r[i - 1][1]) ** 2) ** .5 for i in range(1, len(r))):.0f} m' for k, r in tr['roads'].items())} (MP-04-01b)")
    kp = a['keepers']; kacts = {b[2] for k in kp for b in k['blocks']}
    if a['kbad'] or not kacts >= {'forge', 'drill', 'perform', 'rehearse'} or not any(len((k.get('steps') or {}).get('forge', [])) == 3 for k in kp): raise SystemExit(f"FAIL the keepers' routines: one is missing, Brega's round is short, or {a['kbad']} of their posts and spots are wrong (MP-04-02h)")
    print(f"ok   {len(kp)} keepers keep a routine at their posts ({', '.join(k['name'].split(',')[0] + ' ' + '/'.join(sorted({b[2] for b in k['blocks']})) for k in kp)}) (MP-04-02h)")
    av = a['adventurers']
    if a['abad'] or len(av) < 6 or len({x['id'] for x in av}) != len(av) or any(not x['grounds'] for x in av): raise SystemExit(f"FAIL the wandering adventurers are missing, one has no hunting ground with a way to it, or {a['abad']} of their homes and ways are not walkable with every door shut (MP-04-04d)")
    lawful = [x for x in av if not x.get('crim')]; outl = [x for x in av if x.get('crim')]
    at = a['advTowns']; atowns = sorted({x['town'] for x in lawful})
    if len(outl) != 2 or any(x['town'] != 'camp' for x in outl): raise SystemExit('FAIL the Ashfen outlaws (Vesk and Mott) are missing or do not live at the camp (MP-04-04e part 3)')
    ex = a['expeditions']
    if not ex or not ex['dungeons'] or any(len(D['levels']) < 1 or not D['ways'] for D in ex['dungeons']) or not all(t in ex['dungeons'][0]['ways'] for t in ('mynoc', 'vespar')): raise SystemExit('FAIL the dungeon expeditions: the Sunken Bell\'s levels, its stairs or the way to it from Mynoc and Vespar is missing (MP-04-04e part 3)')
    print(f"ok   dungeon expeditions: {', '.join(D['n'] + ' (' + str(len(D['levels'])) + ' levels; ' + ', '.join(f'{k} {sum(((r[i][0] - r[i - 1][0]) ** 2 + (r[i][1] - r[i - 1][1]) ** 2) ** .5 for i in range(1, len(r))):.0f} m' for k, r in sorted(D['ways'].items())) + ')' for D in ex['dungeons'])} (MP-04-04e part 3)")
    if not at or sorted(at['hubs']) != atowns or any(x['id'] not in at['toHub'] for x in lawful) or any(not at['guests'].get(t) for t in atowns) or 'mynoc>vespar' not in at['roads']: raise SystemExit('FAIL the adventurers\' towns: a hub, a way to a hub, newcomers\' homes or the road between Mynoc and Vespar is missing (MP-04-04e part 2; Moonglen, an island, has none)')
    print(f"ok   roads between the adventurers' towns: {', '.join(f'{k} {sum(((r[i][0] - r[i - 1][0]) ** 2 + (r[i][1] - r[i - 1][1]) ** 2) ** .5 for i in range(1, len(r))):.0f} m' for k, r in sorted(at['roads'].items()))} (MP-04-04e part 2)")
    print(f"ok   {len(av)} wandering adventurers ({', '.join(x['name'].split(',')[0] + ' ' + str(len(x['grounds'])) for x in av)} hunting grounds) (MP-04-04d)")
    rl = a['roadlife']
    if a['rbad'] or not rl or len(rl['roads']) < 10 or len(rl['towns']) < 6 or sum(1 for c in rl['grid']['codes'] if c) < 300: raise SystemExit(f"FAIL Living World part 2: a bard's road or venue is missing, a town has no crier's post, the encounter grid is thin, or {a['rbad']} of their points are not standable on the server's collision")
    print(f"ok   Living World part 2: {len(rl['roads'])} bards' roads ({', '.join(f'{k} {sum(((r[i][0] - r[i - 1][0]) ** 2 + (r[i][1] - r[i - 1][1]) ** 2) ** .5 for i in range(1, len(r))):.0f} m' for k, r in sorted(rl['roads'].items()))}), {len(rl['towns'])} criers, {sum(1 for c in rl['grid']['codes'] if c)} encounter cells")
    print(f"ok   {len(folk['people'])} townsfolk with a daily routine in {len({f['town'] for f in folk['people']})} towns (MP-04-02), {sum(len(v) for v in folk['shelters'].values())} shelters, {len(folk['lines'])} kinds of line (MP-04-02b), {len(folk['seats'])} inn chairs (MP-04-02c), {len(up)} beds upstairs on {len(a['storeys'])} upper floors (MP-04-02e)")
    bad = [k for k, v in a['spawns'].items() if not v.get('ok')]
    if bad: raise SystemExit('FAIL towns without a spawn: ' + ', '.join(bad))
    raw = base64.b64decode(a['bin'])
    manifest = { 'format': 1, 'build': re.sub(r'^Shardfall_v|\.html$', '', name), 'hash': a['hash'], 'W': a['W'], 'H': a['H'], 'colliders': a['rects'],
                 'sha256': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw),
                 'spawns': { k: { 'x': v['spawn']['x'], 'y': v['spawn']['y'], 'bound': v['bound'] } for k, v in a['spawns'].items() },
                 'shrines': a['shrines'], 'note': 'Generated by tools/export-world.py from the game build. Do not edit by hand.' }
    if check:
        try: old = json.load(open(OUT_JSON))
        except FileNotFoundError: raise SystemExit('FAIL server/data/world.json is missing: run python3 tools/export-world.py')
        same = old.get('hash') == manifest['hash'] and old.get('sha256') == manifest['sha256'] and old.get('spawns') == manifest['spawns']
        if not same: raise SystemExit(f"FAIL the world in {name} (hash {manifest['hash']}) differs from server/data/world.json (hash {old.get('hash')}): run python3 tools/export-world.py and commit server/data/")
        with gzip.open(OUT_BIN, 'rb') as f:
            if hashlib.sha256(f.read()).hexdigest() != manifest['sha256']: raise SystemExit('FAIL server/data/world.bin.gz does not match server/data/world.json: re-export')
        try: oldp = json.load(open(OUT_POP))
        except FileNotFoundError: raise SystemExit('FAIL server/data/population.json is missing: run python3 tools/export-world.py')
        if any(oldp.get(k) != pop[k] for k in ('world', 'groundSha256', 'sightBlock', 'species', 'spawners', 'camps')): raise SystemExit(f"FAIL the creature population in {name} differs from server/data/population.json: run python3 tools/export-world.py and commit server/data/")
        with gzip.open(OUT_GROUND, 'rb') as f:
            if hashlib.sha256(f.read()).hexdigest() != pop['groundSha256']: raise SystemExit('FAIL server/data/ground.bin.gz does not match server/data/population.json: re-export')
        try: olde = json.load(open(OUT_ECO))
        except FileNotFoundError: raise SystemExit('FAIL server/data/economy.json is missing: run python3 tools/export-world.py')
        if any(olde.get(k) != eco[k] for k in ('world', 'posts', 'shops', 'prices', 'trainers', 'train', 'reach')): raise SystemExit(f"FAIL the counters in {name} differ from server/data/economy.json: run python3 tools/export-world.py and commit server/data/")
        try: oldr = json.load(open(OUT_RES))
        except FileNotFoundError: raise SystemExit('FAIL server/data/resources.json is missing: run python3 tools/export-world.py')
        if any(oldr.get(k) != res[k] for k in ('world', 'sha256', 'levels', 'forage', 'water', 'fishing', 'stations', 'chests', 'devices', 'fixtures', 'pockets', 'summons', 'wades', 'quests', 'inns', 'watch', 'banner', 'housing', 'voyages')): raise SystemExit(f"FAIL the resource nodes in {name} differ from server/data/resources.json: run python3 tools/export-world.py and commit server/data/")
        with gzip.open(OUT_RES_BIN, 'rb') as f:
            if hashlib.sha256(f.read()).hexdigest() != res['sha256']: raise SystemExit('FAIL server/data/resources.bin.gz does not match server/data/resources.json: re-export')
        try:
            with gzip.open(OUT_HOUSE_BIN, 'rb') as f:
                if hashlib.sha256(f.read()).hexdigest() != housing['sha256']: raise SystemExit('FAIL server/data/housing.bin.gz does not match server/data/resources.json housing: re-export')
        except FileNotFoundError: raise SystemExit('FAIL server/data/housing.bin.gz is missing: run python3 tools/export-world.py')
        try: oldf = json.load(open(OUT_FOLK))
        except FileNotFoundError: raise SystemExit('FAIL server/data/townsfolk.json is missing: run python3 tools/export-world.py')
        if any(oldf.get(k) != folk[k] for k in ('world', 'people', 'shelters', 'lines', 'seats', 'storeys', 'trader', 'adventurers', 'advTowns', 'keepers')): raise SystemExit(f"FAIL the townsfolk in {name} differ from server/data/townsfolk.json: run python3 tools/export-world.py and commit server/data/")
        if os.environ.get('EXPORT_CHECK_BUILD') and any(j.get('build') != manifest['build'] for j in (old, oldp, olde, oldr, oldf)): raise SystemExit(f"FAIL server/data was exported for build {old.get('build')}, not {manifest['build']}: re-export")
        print(f"ok   server/data matches {name}"); return
    os.makedirs(os.path.dirname(OUT_BIN), exist_ok=True)
    with gzip.GzipFile(OUT_BIN, 'wb', compresslevel=9, mtime=0) as f: f.write(raw)
    json.dump(manifest, open(OUT_JSON, 'w'), indent=2); open(OUT_JSON, 'a').write('\n')
    with gzip.GzipFile(OUT_GROUND, 'wb', compresslevel=9, mtime=0) as f: f.write(ground)
    json.dump(pop, open(OUT_POP, 'w'), indent=1); open(OUT_POP, 'a').write('\n')
    json.dump(eco, open(OUT_ECO, 'w'), indent=1); open(OUT_ECO, 'a').write('\n')
    with gzip.GzipFile(OUT_RES_BIN, 'wb', compresslevel=9, mtime=0) as f: f.write(layer)
    with gzip.GzipFile(OUT_HOUSE_BIN, 'wb', compresslevel=9, mtime=0) as f: f.write(hraw)
    json.dump(res, open(OUT_RES, 'w'), indent=1); open(OUT_RES, 'a').write('\n')
    json.dump(folk, open(OUT_FOLK, 'w'), separators=(',', ':')); open(OUT_FOLK, 'a').write('\n')
    print(f"wrote server/data/townsfolk.json ({os.path.getsize(OUT_FOLK)} bytes)")
    print(f"wrote server/data/resources.json, server/data/resources.bin.gz ({os.path.getsize(OUT_RES_BIN)} bytes) and server/data/housing.bin.gz ({os.path.getsize(OUT_HOUSE_BIN)} bytes)")
    print(f"wrote server/data/economy.json ({os.path.getsize(OUT_ECO)} bytes)")
    print(f"wrote server/data/world.bin.gz ({os.path.getsize(OUT_BIN)} bytes) and server/data/world.json for {name}")
    print(f"wrote server/data/population.json ({os.path.getsize(OUT_POP)} bytes) and server/data/ground.bin.gz ({os.path.getsize(OUT_GROUND)} bytes)")

asyncio.run(main())
