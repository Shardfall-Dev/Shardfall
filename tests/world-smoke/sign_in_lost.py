# After a sign-in whose next question gets no answer (src/online.js; 2026-12-27: a player's sign-ins were all accepted, yet the page kept
# offering the sign-in form and never let them make a character). The server is played by this test.
# usage: python3 tests/world-smoke/sign_in_lost.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1
REALM = {'id': 'anniabreen', 'name': 'Anniabreen', 'status': 'open'}
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  def visit(lost):   # lost: the paths that get no answer once signed in
    s = {'in': False, 'lost': set(lost), 'logins': 0, 'asked': {}, 'drop': 0, 'refuse': False, 'told': []}; pg = b.new_page(viewport={'width': 1280, 'height': 800})
    def api(route):
      path = '/api' + route.request.url.split('/api', 1)[1].split('?')[0]; s['asked'][path] = s['asked'].get(path, 0) + 1
      if s['in'] and path in s['lost']: return route.abort('failed')
      if s['drop'] and path == '/api/realms': s['drop'] -= 1; return route.abort('failed')
      say = lambda o: route.fulfill(status=200, content_type='application/json', body=json.dumps(o))
      if path == '/api/config': return say({'online': True, 'protocol': 8, 'providers': {'emailPassword': True}, 'beta': {'open': True, 'code': False}, 'guest': {'open': False}, 'captcha': None})
      if path == '/api/auth/login': s['in'] = True; s['logins'] += 1; return say({'ok': True, 'csrfToken': 'c' * 32, 'kept': False})
      if path == '/api/session' and s['refuse']: return route.fulfill(status=401, content_type='application/json', body='{"error": "signed_out"}')
      if path == '/api/session': return say({'authenticated': True, 'kind': 'full', 'csrfToken': 'c' * 32, 'account': {'displayName': None, 'characterSlots': 1}, 'gm': False} if s['in'] else {'authenticated': False})
      if path == '/api/realms': return say({'realms': [{**REALM, 'slots': {'used': 0, 'max': 1}}]})
      return say({'realm': REALM, 'slots': {'used': 0, 'max': 1}, 'characters': [], 'deleted': [], 'beta': {'names': []}})
    pg.route('http://realm.test/', lambda r: r.fulfill(path=f, content_type='text/html')); pg.route('**/api/**', api)
    pg.goto('http://realm.test/'); pg.evaluate("window.told = []; window.SF_STEPS = { step() {}, error: (w, m) => told.push(w + ': ' + m) }; 0")
    pg.click('[data-c=online]'); pg.wait_for_selector('form[data-f=signin]')
    pg.fill('#on-email', 'a@example.com'); pg.fill('#on-pw', 'abcdefghijkl'); pg.click('form[data-f=signin] [type=submit]'); return pg, s
  text = lambda pg: pg.inner_text('#onpage')

  pg, s = visit(['/api/session', '/api/realms']); pg.wait_for_selector('[data-c=on-again]')
  check('do not need to do that again' in text(pg) and pg.locator('form[data-f=signin], form[data-f=register]').count() == 0, 'no answer after the sign-in: said so, and no sign-in form', text(pg))
  check(s['asked']['/api/session'] >= 4, 'the question was asked three times', s['asked'])
  check(any(t == 'request: No answer to GET /api/session' for t in pg.evaluate('told')), 'the server is told which request was lost', pg.evaluate('told'))
  pg.click('[data-c=on-again]'); pg.wait_for_timeout(300); pg.wait_for_selector('[data-c=on-again]'); check(pg.locator('form[data-f=signin], form[data-f=register]').count() == 0, 'Try again with the line still away: the same words')
  s['lost'] = set(); pg.click('[data-c=on-again]'); pg.wait_for_selector('[data-c=on-new]'); check(s['logins'] == 1, 'the line back: Try again leads to the characters, without another sign-in', s['logins']); pg.close()

  pg, s = visit(['/api/realms']); pg.wait_for_selector('.ccmenu [data-c=on-roster]'); check('Cannot reach' in text(pg), 'the characters did not load: said, with a way on', text(pg))
  s['lost'] = set(); pg.click('.ccmenu [data-c=on-roster]'); pg.wait_for_selector('[data-c=on-new]'); check(True, 'and Try again loads them'); pg.close()

  pg, s = visit([]); s['drop'] = 0; pg.wait_for_selector('[data-c=on-new]'); s['drop'] = 1; pg.click('[data-c=on-home]'); pg.click('[data-c=online]'); pg.wait_for_selector('[data-c=on-new]')
  check(s['drop'] == 0 and 'Cannot reach' not in text(pg) and not pg.evaluate('told'), 'one lost question is asked again and nobody notices', text(pg))
  s['refuse'] = True; pg.click('[data-c=on-home]'); pg.click('[data-c=online]'); pg.wait_for_selector('form[data-f=signin]'); check(True, 'a server that answers "not signed in" (401) has answered: the sign-in form'); pg.close(); b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % fails); sys.exit(1 if fails else 0)
