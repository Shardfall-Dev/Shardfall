"""Browser check for generated ambience and moods (src/ambience.js).
Usage: python3 tests/ambience-smoke/run.py "$PWD/Shardfall_v0.NNN.html"   (Playwright; Chrome at $CHROME or /usr/bin/google-chrome)
Moves the player to a town, the shore, the wilds at night, an inn and a dungeon and checks which beds, moods and danger layer the
engine turns on, that the Options sliders move the buses, and that nothing throws."""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
_path = os.path.abspath(sys.argv[1])
class _Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
_srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(_Q, directory=os.path.dirname(_path))); threading.Thread(target=_srv.serve_forever, daemon=True).start()
HTML = 'http://127.0.0.1:%d/%s' % (_srv.server_address[1], os.path.basename(_path))
FAIL = []
def check(n, ok, d=''):
    print(('PASS ' if ok else 'FAIL ') + n + (('  ' + json.dumps(d, default=str)[:300]) if d != '' else ''), flush=True)
    if not ok: FAIL.append(n)
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-sandbox'])
    page = br.new_context(viewport={'width': 1000, 'height': 600}).new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(HTML); page.wait_for_selector('[data-c=new]'); page.evaluate("__CC.quick({ name: 'Amby' })"); page.wait_for_function('window.__SF && __SF.P')
    page.mouse.click(500, 300); page.wait_for_timeout(800)
    check('audio context running', page.evaluate("SFXA.ctx && SFXA.ctx.state") == 'running')
    def st(): return page.evaluate("(() => { SFXA.ambient.tick(); const s = SFXA.ambState(); return { beds: SFXA.ambient.beds, mood: SFXA.ambient.mood, danger: SFXA.ambient.danger, s }; })()")
    def at(x, y, hour=None):
        page.evaluate("([x, y]) => { __SF.P.x = x; __SF.P.y = y; }", [x, y])
        if hour is not None: page.evaluate("(h) => { window.hourOfDay = () => h; }", hour) if False else None
    check('second score is loaded and replaces the moods', page.evaluate("SFXA.scoreOn === true && !!MUSIC['s2-inn'] && !!MUSIC['s2-boss']"))
    page.evaluate("SFXA.scoreOn = false")   # the moods below are the fallback when the recorded score is absent
    # the state provider exists and reads the start town
    s = st(); check('state provider reports the start town', s['s'] and s['s']['town'], s['s'])
    check('day in town: murmur bed on', 'murmur' in s['beds'] or s['s']['hour'] >= 21 or s['s']['hour'] < 5, s)
    # a dungeon level (Hollowdeep 1) → drone bed and the generated dungeon mood
    page.evaluate("(() => { const L = __SF.LEVELS.find(l => l.dg === 'hollowdeep'); __SF.P.x = L.x0 + 20; __SF.P.y = L.y0 + 20; })()")
    s = st(); check('dungeon: state', s['s'] and s['s']['dungeon'] and s['s']['dg'] == 'hollowdeep', s['s'])
    check('dungeon: drone bed and dungeon mood', 'drone' in s['beds'] and s['mood'] == 'dungeon', s)
    check('dungeon mood replaces the recorded track', page.evaluate("SFXA.moodActive") is True)
    # the Sunken Bell keeps its recorded track
    page.evaluate("(() => { const L = __SF.LEVELS.find(l => l.dg === 'bell'); __SF.P.x = L.x0 + 20; __SF.P.y = L.y0 + 20; })()")
    s = st(); check('Sunken Bell: drone, no generated mood', 'drone' in s['beds'] and s['mood'] is None, s)
    # danger layer: a fight ducks the recorded track and sounds a sting
    page.evaluate("__SF.P.lastCombat = __SF.GT !== undefined ? __SF.GT : 0")
    s = st(); check('combat: danger layer on', s['danger'] is True, s)
    page.wait_for_timeout(6500); s = st(); check('danger layer off after the fight', s['danger'] is False, s)
    # synthetic places: night in the wilds, an inn, the shore at dusk, a smithy by day; every scatter sound is forced once
    base = {"zone": "woods", "hour": 23, "ghost": False, "town": False, "dungeon": False, "dg": None, "depth": 0, "inside": None, "water": 0, "marsh": .5, "windy": True, "forest": True, "forge": None, "combat": False}
    def fake(**kw):
        d = dict(base); d.update(kw); page.evaluate("(d) => { SFXA.ambState = () => d; SFXA.ambient.tick(); }", d); return st_nofake()
    def st_nofake(): return page.evaluate("({ beds: SFXA.ambient.beds, mood: SFXA.ambient.mood })")
    page.evaluate("window.__st = SFXA.ambState")
    r = fake(); check('wilds at night: crickets, wind, night mood', 'crickets' in r['beds'] and 'wind' in r['beds'] and r['mood'] == 'night', r)
    r = fake(inside='inn', hour=20, zone='quay', town=True, windy=False); check('inn: chatter bed and tavern mood', 'inn' in r['beds'] and r['mood'] == 'tavern', r)
    r = fake(inside='house', hour=12, zone='quay', town=True); check('house: no mood', r['mood'] is None, r)
    r = fake(hour=17, zone='quay', town=True, water=.6, forge={"dx": 4, "dy": 2, "d": 5}, marsh=0, windy=False); check('town by the water: surf and murmur', 'surf' in r['beds'] and 'murmur' in r['beds'], r)
    for _ in range(12): page.evaluate("(() => { for (const k in SFXA.ambient._due || {}) {} })()"); page.wait_for_timeout(100)
    r = page.evaluate("SFXA.ambient.force && SFXA.ambient.force()")
    check('every scatter sound runs without error', r == 'ok', r)
    page.evaluate("SFXA.ambState = window.__st")
    # the second score: playlists by place and hour; the synthesised moods stay silent while it is on
    page.evaluate("SFXA.scoreOn = true")
    def lst(z, **kw):
        d = dict(base); d.update(kw); return page.evaluate("([z, d]) => __SF.scoreList(z, d)", [z, d])
    r = lst('woods', hour=23); check('score: wilds at night', r and r[0] == 's2-wilds-night', r)
    r = lst('woods', hour=12); check('score: wilds by day', r and r[0] == 's2-wilds-day', r)
    r = lst('roads', hour=12); check('score: road', r and 's2-road' in r, r)
    r = lst('quay', hour=12, inside='inn', town=True); check('score: inn', r == ['s2-inn'], r)
    r = lst('quay', hour=23, town=True); check('score: town at night', r and r[0] == 's2-town-night', r)
    r = lst('quay', hour=12, town=True, water=.5); check('score: harbour', r and r[0] == 's2-sea', r)
    r = lst('mynoc', hour=12, town=True); check('score: Mynoc has its own theme', r and r[0] == 's2-city-mynoc', r)
    r = lst('moonglen', hour=12, town=True); check('score: Moonglen has its own theme', r and r[0] == 's2-city-moonglen', r)
    r = lst('woods', hour=12, fight=True); check('score: field fight', r and r[0] == 's2-fight-1' and 's2-fight-2' in r, r)
    r = lst('hollowdeep', dungeon=True, dg='hollowdeep', depth=2, fight=True); check('score: dungeon fight', r and r[0] == 's2-fight-boss', r)
    r = lst('roads', hour=12); check('score: road travel', r and r[0] == 's2-travel-1' and 's2-travel-2' in r, r)
    r = lst('quay', hour=12, town=True); check('score: town by day', r and r[0] == 's2-town-day', r)
    r = lst('abeerdoom', hour=12, town=True); check('score: Abeerdoom by day has the court', 's2-court' in r, r)
    r = lst('hollowdeep', dungeon=True, dg='hollowdeep', depth=2); check('score: dungeon', r and r[0] == 's2-dungeon', r)
    r = lst('wyrmhold', dungeon=True, dg='wyrmhold', depth=3); check('score: Wyrmhold below the first level', r == ['s2-boss'], r)
    r = lst('bell1', dungeon=True, dg='bell', depth=1); check('score: Sunken Bell keeps its recorded cue', r == ['04-the-empty-watch'], r)
    r = page.evaluate("(() => { const l = ['s2-road', '05-beyond-the-tidegate'], seen = []; for (let i = 0; i < 6; i++) { __SF.skipGT(400); seen.push(__SF.scorePick(l)); } return seen; })()")
    check('score: a cue never repeats straight away', all(a != b for a, b in zip(r, r[1:])) and len(set(r)) == 2, r)
    r = fake(inside='inn', hour=20, zone='quay', town=True, windy=False); check('score on: no synthesised mood', r['mood'] is None, r)
    page.evaluate("SFXA.ambState = window.__st")
    # sliders
    page.evaluate("document.querySelector('#menu, [data-a=menu]') && 0")
    r = page.evaluate("""(() => { const out = []; const inp = document.createElement('input'); inp.type = 'range'; inp.dataset.vol = 'music'; inp.value = '30'; document.body.appendChild(inp);
      inp.dispatchEvent(new Event('input', { bubbles: true })); const a = document.createElement('input'); a.type = 'range'; a.dataset.vol = 'amb'; a.value = '0'; document.body.appendChild(a); a.dispatchEvent(new Event('input', { bubbles: true }));
      return { m: SFXA.volume('music'), a: SFXA.volume('amb'), saved: JSON.parse(localStorage.getItem('shardfall.settings')) }; })()""")
    check('sliders set the buses and are saved', abs(r['m'] - .3) < 1e-6 and r['a'] == 0 and r['saved'].get('musicVol') == 30 and r['saved'].get('ambVol') == 0, r)
    page.wait_for_timeout(1500)
    check('no page errors', not errs, errs[:3])
    br.close()
sys.exit(1 if FAIL else 0)
