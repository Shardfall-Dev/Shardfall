/* The waiting line of a full realm in a real browser, on a computer and a phone, against the real server with one free place
   (docs/server/WAITING_LINE.md). A developer harness, not part of CI: tests/server/waiting-line.test.ts is. It needs the services of
   server/dev/docker-compose.yml and Playwright.
   Run: node --import tsx tests/e2e/line_flow.ts [--shots dir] */
import assert from 'node:assert/strict';
import path = require('node:path');
import WebSocket = require('ws');
import { startServer, signUp, creation, sleep, currentRelease } from '../server/helpers';
import P = require('../../shared/protocol');
const { chromium, devices } = require('playwright');
const at = process.argv.indexOf('--shots'), shots = at > 0 ? process.argv[at + 1] : null;

async function main() {
  const srv = await startServer({ WS_MAX_CONNECTIONS: '2', WS_RESERVED_PLACES: '1', WS_RESERVED_GM: '0' }), line = srv.app.gateway.line;
  const person = async (name: string) => { const u = await signUp(srv); const r = await u.c.post('/api/realms/anniabreen/characters', creation(name)); assert.equal(r.status, 201, r.text); return { ...u, id: r.json.character.id as string }; };
  const [first, desk, phone] = await Promise.all(['Osric Vane', 'Maren Holt', 'Tobiah Reed'].map(person));
  const inside = new WebSocket(srv.base.replace(/^http/, 'ws') + '/ws', { headers: { origin: srv.origin, cookie: first.c.cookieHeader() } });
  inside.on('open', () => inside.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hello', id: 'hello', p: { characterId: first.id, release: currentRelease() } }))); await sleep(1500);
  const ahead = Array.from({ length: 36 }, (_, i) => line.join('waiting-' + i, 's' + i, 'a' + i)!), browser = await chromium.launch(), errors: string[] = [], titles: string[] = [];
  const page = async (who: typeof desk, o: object) => {
    const ctx = await browser.newContext(o); await ctx.addCookies([...who.c.cookies].map(([name, value]) => ({ name, value, url: srv.base })));
    const p = await ctx.newPage(); titles.push(''); p.on('pageerror', (e: Error) => errors.push(e.message)); await p.goto(srv.base + '/?online=roster'); await p.waitForSelector('[data-c=on-play]', { timeout: 20_000 }); titles[titles.length - 1] = await p.title(); await p.click('[data-c=on-play]'); await p.waitForSelector('.onlplace', { timeout: 20_000 }); return p;
  };
  const place = (p: any) => p.$eval('.onlplace b', (e: Element) => Number(e.textContent)), shot = async (p: any, name: string) => { if (shots) await p.screenshot({ path: path.join(shots, name) }); };
  const wake = (p: any) => p.evaluate(() => (globalThis as any).dispatchEvent(new Event('online')));   // asks now, as a page back on the network does
  const d = await page(desk, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }), m = await page(phone, devices['iPhone 13']);
  assert.equal(await place(d), 37); assert.equal(await place(m), 38); assert.equal(await d.title(), '(37) ' + titles[0]);
  /* 25 went in while they waited */
  await sleep(300); (line as any).since -= 9 * 60_000; for (let i = 0; i < 25; i++) { line.opened('waiting-' + i); line.entered('waiting-' + i); } for (const t of ahead.slice(25)) line.ask(t, 0, () => true);
  await wake(d); await wake(m); await d.waitForFunction(() => document.querySelector('.onlplace b')!.textContent === '12'); await m.waitForFunction(() => document.querySelector('.onlplace b')!.textContent === '13'); await sleep(1000);
  await shot(d, 'waiting-line-computer.png'); await shot(m, 'waiting-line-phone.png');
  const wide = async (p: any) => p.evaluate(() => { const e = document.querySelector('#onpage')!; return e.scrollWidth - e.clientWidth; }); assert.ok(await wide(m) <= 0, 'fits the phone'); 
  await m.setViewportSize({ width: 750, height: 342 }); await sleep(300); await shot(m, 'waiting-line-phone-sideways.png'); assert.ok(await wide(m) <= 0);
  /* a reload finds the same place */
  await m.goto(srv.base + '/?online=roster'); await m.click('[data-c=on-play]', { timeout: 20_000 }); await m.waitForSelector('.onlplace'); assert.equal(await place(m), 13);
  /* the rest leave, the realm frees a place: the computer goes in by itself, the phone is next */
  for (const t of ahead.slice(25)) line.leave(t); await wake(d); await wake(m); await sleep(500); assert.equal(await place(d), 1);
  const t0 = Date.now(); inside.close(1000, 'leave'); const inWorld = `!!(window.__ONLINE && __ONLINE.world) && document.querySelector('#cc').hidden`; await d.waitForFunction(inWorld, null, { timeout: 30_000 }); console.log('in the world by itself after ' + (Date.now() - t0) + ' ms');
  assert.equal(line.size, 1); assert.equal(await d.title(), titles[0]); assert.equal(await d.$('#owline'), null);
  /* in the world, dropped long enough to have left it, and the realm is full again: the line over the game */
  await wake(m); await sleep(300); for (const c of (srv.app.gateway as any).conns) if (c.characterId === desk.id) c.socket.terminate(); await sleep(100); srv.app.gateway.gmKick(desk.id); await m.waitForFunction(inWorld, null, { timeout: 30_000 });
  await d.waitForSelector('#owline .onlplace', { timeout: 20_000 }); assert.equal(await place(d), 1); await sleep(500); await shot(d, 'waiting-line-over-the-game.png');
  /* leaving the line gives the place up */
  await d.click('#owline [data-ow=leave]'); await d.waitForSelector('[data-c=on-play]', { timeout: 20_000 }); assert.equal(line.size, 0);
  assert.deepEqual(errors, []); await browser.close(); await srv.close(); console.log('ALL PASS'); process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
