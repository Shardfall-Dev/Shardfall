# The banner war played by real browsers on a real server and database: two sworn to the Crown's Oath (one on a phone), two to the Scarlet
# Pact, and one outside the war. Swearing, a standard stolen, planted, turned and brought home, the election, a hired guard, the server
# killed while a standard is carried, an ambush, death, the healer, and what the outsider sees of it all.
#   CHROME=/usr/bin/google-chrome python3 tests/e2e/war_flow.py      (PostgreSQL as for tests/server; E2E_SHOTS=<folder> keeps pictures)
from realm import *
from playwright.async_api import async_playwright

OATH, PACT = (1144.5, 608.2), (1584.5, 994.2)            # beside the banner stones
PLINTH, MYNOC, VESPAR = (1150.5, 610.2), (1394.5, 395.2), (1879.5, 810.2)
HOUR, DAY = 3600000, 86400000
BB = "const B = W.bannerOf('anniabreen');"

async def use(p, *buttons):
    """E beside a stone, a standard or a plinth, then these buttons of its window"""
    if await p.js('return S.PANEL'): await p.press('[data-a=close]')
    await p.page.keyboard.press('e')
    for q in buttons: await p.press(f'[data-a={q}]')
def names(p): return p.js("return Object.fromEntries([...O.world.remotes.values()].filter(e => e.kind === 'remote').map(e => [e.name, e.bs || '']))")

async def main():
    R = Realm(int(os.environ.get('PORT', 8840))); await asyncio.to_thread(R.start); ck = R.check
    def scene(): R.do(BB + 'B.clock = () => Date.now() + (globalThis.ahead || 0); B.noteAddress = () => {}; B.seen.clear(); for (const m of B.members.values()) m.ad = [];')   # five browsers of one house: the war's one-address rules would void every kill
    def later(ms): R.do('globalThis.ahead = (globalThis.ahead || 0) + ms; W.bannerStep();', ms=ms)
    async def again(p, button, done):
        """a button of the war's windows answers once a second at most: press until it took"""
        for _ in range(15):
            await p.press(f'[data-a={button}]')
            if await p.until(done, 1.5): return True
        return False
    async def steal(p, town, at):
        await p.at(*at); R.do('globalThis.luck = W.rng; W.rng = () => .01; W.thiefCds.clear();')   # a thief of 110 is not always lucky: this one is
        await use(p, 'bwsteal'); ok = await p.until(f"O.world.standards.some(s => s.town === '{town}' && s.state === 'carried')"); R.do('W.rng = globalThis.luck;'); return ok
    std = lambda town: f"O.world.standards.find(s => s.town === '{town}')"
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        try:
            war = dict(skills=dict(swordsmanship=1000, tactics=1000, stealing=1100), stats=[90, 80, 20])
            o1, o2, p1, p2, out = await asyncio.gather(
                Player().make(R, b, tag='Aldric', x=OATH[0], y=OATH[1], look=dict(clothingColor='slate', hairColor='black', cloak='none'), **war), Player().make(R, b, phone=True, tag='Bryn', x=OATH[0] + 1, y=OATH[1], look=dict(hairColor='brown', cloak='none'), **war),
                Player().make(R, b, tag='Corvin', x=PACT[0], y=PACT[1], **war), Player().make(R, b, tag='Dagna', x=PACT[0] + 1, y=PACT[1], look=dict(clothingColor='forest', cloak='none'), **war),
                Player().make(R, b, tag='Nomad', x=MYNOC[0] + 1.5, y=MYNOC[1] + 2))
            every = (o1, o2, p1, p2, out); scene()

            # ---- the oaths
            for p in (o1, o2, p1, p2): await use(p, 'bwswear')
            ck(all([await p.until(f"O.world.banner && O.world.banner.side === '{s}'") for p, s in ((o1, 'oath'), (o2, 'oath'), (p1, 'pact'), (p2, 'pact'))]), 'two swear to each side')

            # ---- Mynoc's standard: stolen, planted, turned, brought home
            ck(await steal(o1, 'mynoc', MYNOC), "Aldric steals Mynoc's standard")
            ck(await o1.until("document.querySelector('[data-a=bwplace]') && S.owStdCarrier(P) === 'mynoc'"), 'its thief is told, and offered to set it down')
            ck(await out.until(f"[...O.world.remotes.values()].some(e => e.name === '{o1.name}' && e.bs === 'oath' && e.sc === 'mynoc')"), 'someone outside the war sees who carries it')
            await o1.press('[data-a=close]'); await out.shot('war_stolen')
            await o1.at(*PLINTH); await use(o1); ck(await again(o1, 'bwplace', f"{std('mynoc')}.state === 'plinth'") and await o1.until("!document.querySelector('[data-a=bwplace]')"), 'he sets it on the plinth, and carries it no more')
            later(DAY + 1000); await use(o1); await o1.until(f"{std('mynoc')}.turned")
            ck(await again(o1, 'bwtake', "O.world.banner.carry === 'mynoc'"), 'a day later it has turned and he takes it up'); await o1.at(*MYNOC); await use(o1)
            ck(await again(o1, 'bwplace', f"{std('mynoc')}.holder === 'oath'") and all([await p.until(f"{std('mynoc')}.holder === 'oath'") for p in every]), "home on its pedestal: the Crown's Oath holds Mynoc, and all five know")
            ck(not await o1.js("return / 60 min/.test(document.querySelector('#panel').innerText)"), 'no clock reads "60 min"'); await o1.shot('war_captured')

            # ---- a commander, and a guard
            R.do(BB + 'for (const m of B.members.values()) m.at -= 4 * day;', day=DAY)
            await o1.at(*OATH); await o2.at(OATH[0] + 1, OATH[1])
            while R.do(BB + 'return B.offices.oath.elect.ph') != 'stand': later(DAY + 1000)   # a stone nobody stood at asks again a day later
            await use(o1); ck(await again(o1, 'bwstand', 'O.world.banner.office.elect.stood'), 'Aldric stands for commander'); later(DAY + 1000)
            await use(o2); ck(await again(o2, 'bwvote', 'O.world.banner.office.elect.voted'), 'Bryn votes from the phone'); later(DAY + 1000)
            ck(await o1.until('O.world.banner.office.me'), 'Aldric is commander'); await use(o1)
            ck(await again(o1, 'bwhire', 'O.world.banner.office.towns[0].guards === 1'), "a guard is hired for Mynoc from the side's treasury"); await o1.press('[data-a=close]')

            # ---- the server dies while a standard is on the road
            ck(await steal(o1, 'vespar', VESPAR), "Aldric steals Vespar's standard")
            await asyncio.to_thread(R.crash); await o1.until("O.state.lobby.status !== 'connected'"); await asyncio.to_thread(R.start); await asyncio.gather(*[p.back() for p in every]); scene()
            ck(await o1.until(f"{std('vespar')}.state === 'home' && !O.world.banner.carry"), 'killed and started again: the standard on the road is back where it came from')
            ck(await o1.until("O.world.banner.side === 'oath' && O.world.banner.office.me && O.world.banner.office.towns[0].guards === 1") and await p1.until("O.world.banner.side === 'pact'"), 'the oaths, the commander, Mynoc and its guard are kept')

            # ---- an ambush on the road
            ck(await steal(o1, 'vespar', VESPAR), 'he takes it again'); await o1.press('[data-a=close]')
            x, y = R.do('for (let y = 616; y < 800; y += 2) for (let x = 1140; x < 1200; x += 2) { let ok = true; for (let i = -6; i <= 6 && ok; i++) for (let j = -6; j <= 6 && ok; j++) ok = COL.canStand(T.world, x + i, y + j); if (ok) return [x, y]; }')
            await o1.at(x, y); await o2.at(x + 3, y - 1); await out.at(x + 2, y + 5)
            await p1.at(x - 1.2, y); await p2.at(x - .3, y + 1.6)
            seen = await names(out); ck([seen.get(p.name) for p in (o1, o2, p1, p2)] == ['oath', 'oath', 'pact', 'pact'], "the outsider sees whose each one is")
            see = lambda p, q: p.js('return S.owGuildStanding([...O.world.remotes.values()].find(e => e.name === arg)) || ""', q.name)
            ck([await see(p1, o1), await see(p1, p2), await see(out, o1), await see(p1, out)] == ['enemy', 'ally', '', ''], 'the enemy orange, your own green, and neither for or from the outsider')
            for p in (p1, p2):
                if await p.js('return S.PANEL'): await p.press('[data-a=close]')
                await p.page.keyboard.press('Tab'); await p.until('P.war'); await p.js('P.sel = [...O.world.remotes.values()].find(e => e.name === arg)', o1.name)
            await p1.shot('war_ambush'); await out.shot('war_ambush_outsider')
            for p in (p1, p2): await p.page.keyboard.press('Space')
            ck(await o1.said('is attacking you'), 'they strike')
            for _ in range(40):
                R.do('const a = act(id); if (!a.ghost) a.hp = 1;', id=o1.id)
                if await o1.until('P.ghost', 1): break
            ck(await o1.until('P.ghost') and await p2.said('has fallen to the ground'), 'Aldric dies and the standard falls')
            ck(await o1.said('war-weary') and await o1.said('Tactics −') and not await o1.js("return S.LOG.some(l => /Tactics −.*set to Lower/.test(l.t))"), 'he is war-weary, and is not told that his skills are "set to Lower"')
            ck(await p1.js('return P.noto !== "criminal" && P.noto !== "murderer"') and await R.sees("return W.notoOf(act(id)) !== 'criminal'", id=p1.id), 'killing an enemy is no crime')
            await out.shot('war_fallen')

            # ---- his friend takes it up; the healer
            await o2.at(x + .6, y); await use(o2); ck(await again(o2, 'bwtake', "O.world.banner.carry === 'vespar'"), 'Bryn takes the standard up'); await o2.shot('war_phone')
            await o1.at(*OATH); await use(o1); ck(await again(o1, 'bwheal', '!P.ghost'), "the side's healer restores Aldric"); await o1.press('[data-a=close]')

            # ---- the guard at Mynoc
            later(5 * 60000)   # guards leave whoever has just come into the world alone for a while
            await p1.at(MYNOC[0] + 3, MYNOC[1] + 2); ck(await p1.until('P.ghost', 120), 'the hired guard cuts down an enemy at the standard')
            ck(await out.js('return P.hp > 0 && !P.ghost'), 'and leaves the outsider be')
            R.do("for (const g of W.bannerGuards.values()) for (const x of g.w.list) x.hp = 1; const a = act(id); globalThis.whole = setInterval(() => { a.hp = 95; }, 20);", id=p2.id)
            gx, gy, gn = R.do('const g = [...W.bannerGuards.values()][0].w.list[0]; return [g.s.x, g.s.y, g.nid];')
            await p2.at(gx + .9, gy + .3); await p2.until(f'[...O.world.remotes.values()].some(e => e.nid === {gn})')
            for _ in range(30):
                R.do('const g = [...W.bannerGuards.values()][0]; if (g) for (const x of g.w.list) x.hp = 1;')
                await p2.js('const g = [...O.world.remotes.values()].find(e => e.nid === arg); if (g && P.sel !== g) P.sel = g;', gn)
                if not await p2.js('return !!P.armed'): await p2.page.keyboard.press('Space')
                if await p2.until("S.LOG.some(l => /guard.*(slain|died)/i.test(l.t))", 1): break
            R.do('clearInterval(globalThis.whole);')
            ck(await p2.said(f'has been slain by {p2.name}'), f'a guard slain is slain by name {await p2.logs(2)}')
            ck(await o1.said('the sheriff may hire another'), 'and the side hears that its sheriff may hire another')
        finally:
            await b.close()
            if R.p.poll() is None and sys.exc_info()[0]: R.close()
    R.done()

asyncio.run(main())
