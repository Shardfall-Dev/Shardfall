"""Playing before signing up (docs/server/GUESTS.md), as a stranger on a phone and on a computer: tick, Play now, in the world; the
quiet Keep button; the e-mail typed over the running game and opened in the same browser; the same character, still in the game.
Called by online_flow.py on its server (GUEST_PLAY=true). Alone: python3 tests/e2e/guest_flow.py (needs E2E_BASE)."""
import asyncio, os, secrets, sys
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

HOSTED = "window.SF_PACK = window.SF_PACK || {};"   # the realm's own title, also without the packed build (src/artload.js: remote)

async def guest(b, base, check, shot, email_link, phone):
    tag = 'G_phone' if phone else 'G_desk'
    c = await b.new_context(**(dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True) if phone else dict(viewport={'width': 1280, 'height': 800})))
    errors = []; await c.add_init_script(HOSTED); p = await c.new_page(); p.on('pageerror', lambda e: errors.append(str(e)))
    await p.goto(base + '/'); await p.wait_for_selector('.gstart')
    name = await p.input_value('#gu-name'); await p.click('[data-c=gu-name]'); again = await p.input_value('#gu-name')
    check(len(name) > 3 and len(again) > 3, f'{tag}: a name is suggested ({name}, {again})')
    await shot(p, tag + '_1_title')
    await p.click('.gstart [type=submit]'); await p.wait_for_selector('.gstart .onerr')
    check(not (await p.evaluate("__ONLINE.state.session")), f'{tag}: without the tick nothing is made')
    if phone:
        mine = 'Gu' + secrets.token_hex(3).translate(str.maketrans('0123456789', 'abcdefghij')); await p.fill('#gu-name', mine)
    await p.check('#gu-ok'); await p.click('.gstart [type=submit]')
    await p.wait_for_function('!!(window.__ONLINE && __ONLINE.world && __ONLINE.player)', timeout=90000)
    who = await p.evaluate('__ONLINE.player.name'); check(who == mine if phone else len(who) > 3, f'{tag}: one press and in the world as {who}')
    check(await p.evaluate("[...document.querySelectorAll('#log *')].length > 0 && document.getElementById('log').textContent.includes('playing as a guest')"), f'{tag}: told once on arrival')
    check(await p.evaluate("Object.keys(localStorage).every(k => !/name|guest|email/i.test(k))"), f'{tag}: nothing about the guest is stored in the browser')
    await p.wait_for_selector('#owbar [data-ow=keep]'); await p.wait_for_timeout(1500); await shot(p, tag + '_2_world')
    if phone:   # out to the characters, where it is said again, and the form there
        await p.click('[data-ow=leave]'); await p.wait_for_selector('.gkeep'); await shot(p, tag + '_3_roster')
        check(await p.locator('[data-c=on-logout]').count() == 0, f'{tag}: no Sign out that would lose the character')
        await p.click('.gkeep [data-c=on-keep]'); await p.wait_for_selector('form[data-f=register]'); await shot(p, tag + '_4_keep')
        await p.click('[data-c=on-roster]'); await p.click('[data-c=on-play]'); await p.wait_for_function('!!(__ONLINE.world && __ONLINE.player)', timeout=90000)
    email = f'g.{secrets.token_hex(4)}@shardfall.test'; await p.click('#owbar [data-ow=keep]'); await p.wait_for_selector('#gkeepw form')
    await shot(p, tag + '_5_keep_in_game'); await p.fill('#gkeepw #on-email', email); await p.fill('#gkeepw #on-pw', 'correct-horse-battery-7'); await p.click('#gkeepw [type=submit]')
    await p.wait_for_function("/Check your email/.test(document.getElementById('gkeepw').textContent)"); await shot(p, tag + '_6_sent'); await p.click('#gkeepw [data-g=close]')
    q = await c.new_page(); await q.goto(await asyncio.to_thread(email_link, email)); await q.wait_for_selector('.oncard')
    check('yours to keep' in await q.inner_text('#onpage') and who in await q.inner_text('#onpage'), f'{tag}: the link says the character is kept'); await shot(q, tag + '_7_kept')
    check(await q.locator('.gkeep').count() == 0, f'{tag}: no guest any more')
    await p.wait_for_function("!document.querySelector('#owbar [data-ow=keep]')", timeout=10000)
    check(await p.evaluate("__ONLINE.world && __ONLINE.state.lobby.status === 'connected'"), f'{tag}: the game went on'); await shot(p, tag + '_8_still_playing')
    if not phone:   # signed out, this browser is offered the sign-in before a second, empty guest
        await p.click('[data-ow=leave]'); await p.click('[data-c=on-logout]'); await p.wait_for_selector('form[data-f=signin]')
        await p.goto(base + '/'); await p.wait_for_selector('.gstart'); check(await p.inner_text('.ccmode .ccb >> nth=0') == 'Sign in', f'{tag}: coming back, Sign in stands first'); await shot(p, tag + '_9_back')
        await p.click('.ccmode [data-c=online]'); await p.wait_for_selector('form[data-f=signin]'); check(True, f'{tag}: and opens the sign-in form')
    check(not errors, f'{tag}: no page errors {errors[:2]}'); await c.close()

async def run(b, base, check, shot, email_link):
    for phone in (False, True): await guest(b, base, check, shot, email_link, phone)

if __name__ == '__main__':
    import online_flow as O
    async def main():
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=O.CHROME, args=['--no-sandbox']); await run(b, O.BASE, O.check, O.shot, O.email_link); await b.close()
        sys.exit(1 if O.fails else 0)
    asyncio.run(main())
