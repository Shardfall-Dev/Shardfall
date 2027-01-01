# A house played online by four real browsers on a real server and database: the owner builds, a friend (on a phone) is let in, a stranger
# is kept out, a crafter makes and sells a look deed; the server is killed in the middle; upkeep; the house is given away and pulled down.
#   CHROME=/usr/bin/google-chrome python3 tests/e2e/house_flow.py      (PostgreSQL as for tests/server; E2E_SHOTS=<folder> keeps pictures)
from realm import *
from playwright.async_api import async_playwright

HOUSE = '[...S.HSU.houses.values()][0]'
GOLD = "return P.pack.items.reduce((n, i) => n + (i.id === 'gold' ? i.qty : 0), 0)"
async def sid(p, item): await p.until(f"P.pack.items.some(i => i.id === '{item}' && i.sid)"); return await p.js('return P.pack.items.find(i => i.id === arg).sid', item)
async def nid(p, q):
    await p.until(f"[...O.world.remotes.values()].some(e => e.name === '{q.name}')")
    return await p.js('return [...O.world.remotes.values()].find(e => e.name === arg).nid', q.name)
async def sign(p):
    if await p.js('return S.PANEL'): await p.press('[data-a=close]')
    await p.press('#hssign:not([hidden])'); await p.until("S.PANEL === 'hsign' && S.HSU.sign")

async def main():
    R = Realm(int(os.environ.get('PORT', 8830))); await asyncio.to_thread(R.start); ck = R.check
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        try:
            s = R.do("return site('cottage_timber')"); X, Y, DX, DY = s['x'], s['y'], s['door']['x'], s['door']['y']
            own, fr, st, cr = await asyncio.gather(
                Player().make(R, b, tag='Owen', x=DX, y=DY + 2, items=[['deed_cottage_timber', 1], ['sword', 1], ['lockbox', 1], ['gold', 3000], ['vendor_contract', 1], ['arrow', 7]], bank=20000),
                Player().make(R, b, phone=True, tag='Fenna', x=DX + 2, y=DY + 3, items=[['bandage', 5]]),
                Player().make(R, b, tag='Stig', x=DX - 3, y=DY + 3),
                Player().make(R, b, tag='Crafty', x=64.5, y=327.6, skills={'carpentry': 1000}, items=[['pine', 32], ['ironshard', 24], ['knife', 1]]))

            # ---- building it (Esc puts the plan away, as the bar says: online the key used to be held back)
            await own.js("S.ACT.hsuse({ u: P.pack.items.find(i => i.id === 'deed_cottage_timber').uid })"); await own.until('S.HSU.on'); await own.page.keyboard.press('Escape')
            ck(await own.until('!S.HSU.on'), 'Esc puts the house plan away')
            await own.js("S.ACT.hsuse({ u: P.pack.items.find(i => i.id === 'deed_cottage_timber').uid }); S.HSU.pin = { x: arg[0] + 2.5, y: arg[1] + 3 }", [X, Y])
            ck(await own.until('S.HSU.ans && S.HSU.ans.ok'), 'the survey says the land is free'); await own.press('[data-hs=place]')
            ck(all(await asyncio.gather(*[p.until(HOUSE) for p in (own, fr, st)])), 'the house stands for the owner, the friend and the stranger')
            hid = await own.js(f'return {HOUSE}.v.id')

            # ---- who gets in
            await st.at(DX, DY); await st.page.keyboard.press('e'); ck(await st.said('locked'), 'the stranger finds the door locked')
            await st.at(DX - 3, DY + 3); await sign(own); await own.press(f'[data-a=hslist][data-l=friends][data-n="{await nid(own, fr)}"]')
            ck(await fr.said('friend'), 'the friend is told'); await fr.at(DX, DY); await fr.page.keyboard.press('e')
            ck(await st.until(f'{HOUSE}.v.door === 1'), 'the friend opens the door, and the stranger sees it open')
            await fr.at(DX, DY - 3)

            # ---- things in it. Two presses at once: both count (the second used to be lost, "A moment…")
            await own.at(DX + .5, DY - 2.5); await own.press('[data-a=hsstore]'); await own.until("S.PANEL === 'hstore' && S.HSU.store")
            sw, lb = await sid(own, 'sword'), await sid(own, 'lockbox')
            await own.page.evaluate('s => { for (const q of s) document.querySelector(q).click(); }', [f'[data-a=hsdown][data-s="{sw}"]', f'[data-a=hssecure][data-s="{lb}"]'])
            ck(await own.until('S.HSU.store.down === 1 && S.HSU.store.secure === 1'), 'a sword is locked down and a box secured, pressed one right after the other')
            await own.press('[data-a=hsacc][data-x=friend]'); ck(await own.until("S.HSU.store.boxes[0].acc === 'friend'"), 'friends may use the box')
            await sign(fr); await fr.press('[data-a=hsstore]'); await fr.until('S.HSU.store && S.HSU.store.boxes.length'); await fr.press(f'[data-a=hsput][data-s="{await sid(fr, "bandage")}"]')
            ck(await fr.until('S.HSU.store.boxes[0].n === 1'), 'the friend puts bandages in it'); await fr.press('[data-a=close]')
            await st.at(DX - .8, DY + .5); await sign(st); ck(await st.until('S.HSU.sign') and await st.js("return S.HSU.sign.role !== 'owner'") and not await st.js("return !!document.querySelector('#panel [data-a=hslist],#panel [data-a=hsgive],#panel [data-a=hsdemolish]')"), "the stranger's sign offers nothing of the owner's"); await st.press('[data-a=close]')
            await own.press(f'[data-a=hsrelease][data-s="{sw}"]'); ck(await own.until('S.HSU.store.down === 0 && P.pack.items.some(i => i.id === "sword")'), 'the sword is released into the bag')
            await own.press(f'[data-a=hsdown][data-s="{await sid(own, "sword")}"]'); await own.until('S.HSU.store.down === 1')

            # ---- a look, from the workbench to the roof
            await cr.page.keyboard.press('e'); await cr.press('[data-a=ccat][data-c="House looks"]'); await cr.press('[data-a=crec][data-r=look_roof]')
            for _ in range(2):   # wood and iron for two, should the first be spoilt
                await cr.press('[data-a=cmake][data-n="1"]')
                if await cr.until("P.pack.items.some(i => i.id === 'look_roof')", 12): break
            ck(await cr.js("return P.pack.items.some(i => i.id === 'look_roof')"), 'the crafter makes a roofing deed'); await cr.press('[data-a=close]')
            await cr.at(DX - .5, DY - 2.5); await nid(own, cr); await own.press('[data-a=close]')
            await own.js('P.sel = [...O.world.remotes.values()].find(e => e.name === arg)', cr.name); await own.press('[data-a=tropen]')
            await asyncio.gather(*[p.until("S.PANEL === 'trade'") for p in (own, cr)])
            await own.page.fill('#trgold', '25'); await cr.press(f'[data-a=tradd][data-s="{await sid(cr, "knife")}"]'); await own.until('O.world.trade.theirs.items.length === 1')
            ck(await own.until("document.querySelector('#trgold').value === '25'"), 'gold typed but not Set is still there when the other side changes its offer')
            await own.page.click('#trgold'); await own.page.keyboard.press('End'); await cr.press('[data-a=trrem]'); await own.until('O.world.trade.theirs.items.length === 0'); await own.page.keyboard.type('0'); ck(await own.js("return document.querySelector('#trgold').value") == '250', 'and the next digit goes behind it')
            row = '[data-a=tradd][data-s="' + await sid(cr, 'knife') + '"]'; R.do("const a = act(id); a.ch.pack.items = a.ch.pack.items.filter(i => i.id !== 'knife'); W.inventoryChanged(a, true);", id=cr.id)
            ck(await cr.until(f"!document.querySelector('{row}')"), 'what a thief took from the pack is no longer there to offer')
            await own.page.fill('#trgold', '0'); await own.page.click('#trgold'); await cr.press(f'[data-a=tradd][data-s="{await sid(cr, "look_roof")}"]'); await own.until('O.world.trade.theirs.items.length === 1')
            await own.page.keyboard.type('300'); await own.press('[data-a=trgold]')
            ck(await cr.until('O.world.trade.theirs.gold === 300'), f'300 typed while the other side changes its offer is 300 ({await cr.js("return O.world.trade.theirs.gold")})')
            await own.shot('house_trade'); had = await cr.js(GOLD)
            for p in (cr, own): await p.until('O.world.trade'); await accept(p)
            ck(await own.until("P.pack.items.some(i => i.id === 'look_roof')") and await cr.until(GOLD[7:] + f' === {had + 300}'), 'the deed is sold for 300 gold')

            # ---- a hired vendor: hiring one opens its window (it came before the vendor was in view and was dropped), and a sale shows in the hirer's open window
            await own.press('[data-a=close]'); await own.js("S.ACT.vnplace({ u: P.pack.items.find(i => i.id === 'vendor_contract').uid })")
            ck(await own.until("S.PANEL === 'vendor' && S.VND.view.mine") and await own.said('is hired'), 'the contract hires a vendor, and its window opens by itself')
            ap = await sid(own, 'arrow'); await own.press(f'[data-a=vnpick][data-s="{ap}"]'); await own.until("document.querySelector('#vnprice')"); await own.page.fill('#vnprice', '40'); await own.press('[data-a=vnstock]')
            ck(await own.until('S.VND.view.goods.length === 1'), 'seven arrows are put up for 40 gold'); await own.page.evaluate('document.activeElement.blur()')
            R.do('W.actors.get(id).ch.pack.items.push(W.SF.newItem("gold", 60)); W.inventoryChanged(act(id), true)', id=fr.id) if not await fr.js(GOLD) >= 40 else None
            vx, vy = await own.js('return [P.x, P.y]'); await fr.at(vx, vy); await fr.js("S.vnOpen([...O.world.remotes.values()].find(e => e.counter === 'vendor'))"); await fr.until("S.PANEL === 'vendor'"); await asyncio.sleep(.4)   # presses under a quarter of a second apart are refused
            await fr.press(f'[data-a=vnbuy][data-s="{ap}"]')
            ck(await fr.until("P.pack.items.some(i => i.id === 'arrow' && i.qty >= 7)"), 'the friend buys them on a phone')
            ck(await own.until("S.VND.view.goods.length === 0 && S.VND.view.gold === 40 && !document.querySelector('#panel [data-a=vntake]')"), "the hirer's open window shows them gone and the 40 gold there")
            await own.press('[data-a=vndismiss]'); await own.press('[data-a=vndismiss]'); ck(await own.said('packs up'), 'two presses send the vendor away with the gold'); await fr.press('[data-a=close]') if await fr.js('return S.PANEL') else None
            await sign(own); await own.press('[data-a=hllookopen]'); await own.press('[data-a=hllook][data-k=roof][data-c=russet]'); await own.press('[data-a=hluse]')
            russet = f"({HOUSE}.v.look || {{}}).roof === 'russet'"
            ck(all([await p.until(russet) for p in (own, fr, st)]) and await own.until("!P.pack.items.some(i => i.id === 'look_roof')"), 'the new roof is seen by all three, and the deed is spent')
            await own.press('[data-a=close]'); await own.at(X + 1, DY + 4); await own.shot('house_look')

            # ---- the server dies and comes back
            await R.sees("return (await q('select 1 from game.houses where id = $1 and flags::text like $2', [id, '%russet%'])).length === 1", id=hid)
            await asyncio.to_thread(R.crash); await own.until("O.state.lobby.status !== 'connected'"); await asyncio.to_thread(R.start)
            await asyncio.gather(*[p.back() for p in (own, fr, st, cr)])
            ck(all([await p.until(HOUSE) and await p.until(russet) for p in (own, fr, st)]), 'killed and started again: the house and its look are there')
            await own.at(DX + .5, DY - 2.5); await sign(own); await own.press('[data-a=hsstore]')
            ck(await own.until("S.PANEL === 'hstore' && S.HSU.store && S.HSU.store.down === 1 && S.HSU.store.boxes[0].n === 1"), 'and so are the sword and the bandages')

            # ---- upkeep: a week from the purse, then unpaid weeks, then paid up
            await sign(own); await own.press('[data-a=hsprepay][data-g="1200"]'); ck(await own.until('S.HSU.sign.up.purse === 1200'), 'a week is paid ahead')
            weeks = "const h = W.housesOf('anniabreen').get(id), t = h.up.due + n * H.WEEK + 10; W.houseWall = () => (t + W.houseClockOff('anniabreen')) * 1000; await S.app.gateway.housePassNow();"
            R.do(weeks, id=hid, n=0); ck(await own.until('S.HSU.sign.up.purse === 0 && !S.HSU.sign.up.unpaid'), 'the week falls due and the purse pays it')
            R.do("const a = act(o); a.ch.bank.items = a.ch.bank.items.filter(i => i.id !== 'gold'); W.inventoryChanged(a, true);", o=own.id); R.do(weeks, id=hid, n=1)
            ck(await own.until('S.HSU.sign.up.unpaid === 2'), 'with no gold two weeks stand unpaid on the sign')
            R.do("const a = act(o); a.ch.pack.items.push(W.SF.newItem('gold', 4000, null)); W.inventoryChanged(a, true);", o=own.id); await own.until("P.pack.items.some(i => i.id === 'gold' && i.qty >= 2400)")
            await own.press('[data-a=hspay]'); ck(await own.until('!S.HSU.sign.up.unpaid'), 'and are paid')

            # ---- given to the friend, who pulls it down
            await own.until('Date.now() > S.HSU.lastOp + 300'); await fr.at(DX + .5, DY - 1.5); give = f'[data-a=hsgive][data-n="{await nid(own, fr)}"]'
            await own.press(give); await own.until('S.HSU.giveArm !== null'); await own.press(give)
            await fr.until("document.querySelector('#hsoffer:not([hidden])')"); await fr.js("S.HSU.lastOp = Date.now(); document.querySelector('#hsoffer [data-hso=\"1\"]').click()")   # the page asked something itself a moment before: the answer waits its turn (it was lost, and the offer ran out)
            ck(all([await p.until(f"{HOUSE}.v.owner === '{fr.name}'") for p in (own, fr, st)]), 'the friend takes the house, and all three read the new name')
            ck(await own.until("S.HSU.sign.role !== 'owner'") and not await own.js("return !!document.querySelector('#panel [data-a=hsgive],#panel [data-a=hsdemolish]')"), "the old owner's open sign no longer says the house is theirs"); await own.shot('house_given')
            if await fr.js('return S.PANEL'): await fr.press('[data-a=close]')
            ck(await fr.until(f"!document.querySelector('#hssign').hidden && document.querySelector('#hssign').textContent === 'House sign: ' + {HOUSE}.v.name && {HOUSE}.v.name.includes('{fr.name}')"), 'the sign button by the door has the new name too')
            await fr.press('#hdopen:not([hidden])'); await fr.until("document.querySelector('#hdbar:not([hidden])')")
            box = await fr.page.evaluate("(() => { const r = document.querySelector('#hdbar').getBoundingClientRect(); return [r.left, r.right, r.width, r.height]; })()"); await fr.shot('house_decorate_phone')
            ck(box[0] >= 0 and box[1] <= 390 and box[2] > 300 and box[3] < 260, f'the decorator is a low, wide bar on a phone, not a column over the house ({[round(v) for v in box]})'); await fr.press('#hdbar [data-dec=done]')
            await fr.press('#hdopen:not([hidden])'); await fr.until("document.querySelector('#hdbar:not([hidden])')"); await fr.page.keyboard.press('Escape')
            ck(await fr.until("document.querySelector('#hdbar').hidden"), 'Esc ends the decorating')
            await sign(fr); await fr.until("S.HSU.sign.role === 'owner'"); await pull(fr); ck(await fr.until('S.HSU.signErr') and await fr.js(f'return !!{HOUSE}'), 'a house with things in it is not pulled down')
            await fr.press('[data-a=hsstore]'); await fr.until("S.PANEL === 'hstore' && S.HSU.store")
            await fr.press('[data-a=hstake]'); await fr.until('S.HSU.store.boxes[0].n === 0')
            for left in (1, 0): await fr.press('[data-a=hsrelease]'); await fr.until(f'S.HSU.store.down + S.HSU.store.secure === {left}')
            await sign(fr); await pull(fr)
            ck(all([await p.until('S.HSU.houses.size === 0') for p in (own, fr, st)]) and await fr.until("P.pack.items.some(i => i.id === 'deed_cottage_timber')"), 'empty, it comes down and is a deed again')
            ck(await R.sees("return (await q('select 1 from game.houses where id = $1', [id])).length === 0", id=hid), 'nothing of it is left in the database')

            # ---- a press that comes to nothing always says why (bug hunt 2026-12-27: an empty contract form answered nothing at all)
            bank = R.do("const p = W.eco.posts.find(p => p.kind === 'bank'); return { x: p.x + .3, y: p.y + 1.2 }"); await cr.at(bank['x'], bank['y'])
            if await cr.js('return S.PANEL'): await cr.press('[data-a=close]')
            await cr.page.keyboard.press('e'); await cr.press('[data-a=bdopen]'); await cr.press('[data-a=ctpost]')
            ck(await cr.said('Offer a reward from'), 'a contract with nothing filled in says what is missing')
        finally:
            await b.close()
            if R.p.poll() is None and sys.exc_info()[0]: R.close()
    R.done()

async def accept(p):
    """Accept unlocks a moment after the offer last changed"""
    for _ in range(20):
        await p.press('[data-a=tracc]')
        if await p.until("!O.world.trade || O.world.trade.mine.ok", 1): return
async def pull(p):
    await p.press('[data-a=hsdemolish]'); await p.until('S.HSU.demolishArm'); await p.press('[data-a=hsdemolish]')

asyncio.run(main())
