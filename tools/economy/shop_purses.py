#!/usr/bin/env python3
# Shop gold limits online (owner decision D-03, decided 2026-12-06): the model behind the numbers in docs/server/SHOP_PURSES.md.
# Reads the committed exports (server/data/population.json, server/data/economy.json) and prints:
#   1. what one player earns an hour by hunting (gold the creatures carry) and by selling raw ore, today's unlimited faucet;
#   2. the purse numbers that follow from the three constraints in the doc, and what they mean per shop, per town and per realm
#      at 1 to 200 players online.
# usage: python3 tools/economy/shop_purses.py            (prints the tables; exits 1 if the committed numbers break a constraint)
import json, math, os, sys
from collections import Counter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
pop = json.load(open(os.path.join(ROOT, 'server', 'data', 'population.json')))
eco = json.load(open(os.path.join(ROOT, 'server', 'data', 'economy.json')))
P, S = eco['prices'], pop['species']
SELL = .4            # server/src/world/economy.ts ECONOMY.sellRate
GEAR_CAP = 2         # SF.GEAR_SELL.cap: the best material and quality pay at most twice
mid = lambda v: (v[0] + v[1]) / 2 if isinstance(v, list) else v

# ---- 1. income an hour --------------------------------------------------------------------------------------------------
# A kill cycle: the fight (hp / dps) plus finding, reaching and looting the next one. dps: a fighter with 50-80 in the weapon
# skill and a mid weapon lands ~12 damage per 2.5 s swing three times in four (about 3.6 hp/s); a well-armed one about 6 hp/s.
# Respawn is not the limit in a busy area: SEARCH is the walking and looting between kills.
SEARCH = 30.0
GROUNDS = {
  'wilds (orcs, bandits, skeletons, zombies)': (['orc', 'bandit', 'skeleton', 'zombie', 'lizardman', 'headless_one'], 3.6),
  'dungeon tiers 1-3 (ghouls, wraiths, gargoyles, trolls)': (['ghoul', 'wraith', 'skeletal_mage', 'skeletal_knight', 'gargoyle', 'troll', 'mummy', 'orcish_mage'], 6.0),
  'deep dungeon (grave knights, pale wraiths, daemons, liches)': (['grave_knight', 'pale_wraith', 'daemon', 'lich', 'tithe_priest', 'tithe_flayer'], 6.0),
}
def ground(kinds, dps):
  gold = items = secs = 0.0
  for k in kinds:
    L = S[k].get('loot') or {}
    gold += mid(L.get('gold', [0, 0])); items += sum(mid(v) * P.get(i, 0) * SELL for i, v in L.items() if i != 'gold')
    secs += S[k]['hp'] / dps + SEARCH
  n = len(kinds); per_h = 3600 / (secs / n)
  return per_h, gold / n * per_h, items / n * per_h

print('1. One player, one hour\n')
print('  %-60s %7s %9s %11s' % ('hunting ground', 'kills', 'gold', 'loot sold'))
hunt = {}
for name, (kinds, dps) in GROUNDS.items():
  k, g, i = ground(kinds, dps); hunt[name] = g + i
  print('  %-60s %7.0f %9.0f %11.0f' % (name, k, g, i))
H_MID, H_HIGH = list(hunt.values())[1], list(hunt.values())[2]
# Mining: SF.GATHER_TIME.mining 2 s a stroke, SF.STROKE_YIELD.mining 3 ore, a face holds 8-16 strokes (SF.REGIONS) then the
# miner walks to the next. Say 70 % of strokes yield and a face of 12 strokes plus 10 s of walking: 36 s for 25 ore.
ore_h = 3600 / (12 * 2 + 10) * 12 * .7 * 3
print('\n  %-60s %7.0f ore  -> %5.0f gold raw (%.1f each), %5.0f smelted (3 ore = 1 ingot at %.1f)' % (
  'a miner selling everything to shops (unlimited today)', ore_h, ore_h * P['ore'] * SELL, P['ore'] * SELL, ore_h / 3 * P['ingot_bronze'] * SELL, P['ingot_bronze'] * SELL))
MINER = ore_h / 3 * P['ingot_bronze'] * SELL

# ---- 2. the purse numbers ----------------------------------------------------------------------------------------------
shops = [p for p in eco['posts'] if p['kind'] == 'shop']; N = len(shops)
town = Counter(p['town'] or 'quay' for p in shops); BUSIEST, NB = town.most_common(1)[0]
# Housing and ships (v0.285+) added priced items no shop's purse ever pays for: house deeds and ship deeds are sold and bought back by
# the architect and the shipwright outside the keeper's purse (server/src/world/economy.ts sellPrice: no shop buys a deed; deedBack),
# and the vendor contract is no gear, so it gets no material/quality premium. Only the rest is the dearest piece a purse must cover.
OFF_PURSE = lambda k: k.startswith('deed_') or k.startswith('shipdeed_')
CONTRACT = 'vendor_contract'
# What a shop pays from (CRAFT-16a, src/pricing.js): the hand price (a crafted good's list price is now its reference price, but
# shops buy back from SF.BASE_PRICES), and nothing marked nosell (furniture, bank notes) is ever bought. Both from the generated
# crafting manifests (docs/crafting/manifests/, node tools/crafting/registry.js).
_MAN = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'crafting', 'manifests')
_ITEMS = {i['id']: i for i in json.load(open(os.path.join(_MAN, 'items.json')))['items']}
_BASE = {r['out']: r['basePrice'] for r in json.load(open(os.path.join(_MAN, 'recipes.json')))['recipes'] if r.get('basePrice') is not None}
BOUGHT = lambda k: k in _ITEMS and _ITEMS[k]['trade'] and not _ITEMS[k]['nosell']
max_item = max(_BASE.get(k, v) for k, v in P.items() if k != 'gold' and not OFF_PURSE(k) and k != CONTRACT and BOUGHT(k))
contract_back = P.get(CONTRACT, 0) * SELL

# C1 a full purse buys any single piece at its best (GEAR_SELL x2) price, twice over (a vendor contract: its plain 40 %, twice over), and a mid hunter's hour of loot sold
need_b = max(2 * max_item * SELL * GEAR_CAP, 2 * contract_back, ground(*GROUNDS[list(GROUNDS)[1]])[2])
# C2 the realm's faucet from refills, at the alpha population (ALPHA players online), is at most the share the owner accepted
#    offline (the open-market fallback: ~35 % of daily gold growth, memory 2026-12-04): F / (F + ALPHA * H_MID) <= 0.35
ALPHA, SHARE = 10, .35
f_max = SHARE / (1 - SHARE) * ALPHA * H_MID
# C3 one player who walks the busiest town selling to every shop earns no more from refills than a deep-dungeon hunter
r_c2, r_c3 = f_max / N, H_HIGH / NB
# C4 the loot the alpha population's mid hunters sell (not their gold, which never passes a shop) fits in the realm's refills,
#    so honest hunters selling their pickings do not find every shop empty
LOOT_MID = ground(*GROUNDS[list(GROUNDS)[1]])[2]; r_c4 = ALPHA * LOOT_MID / N
# the hunting figures are estimates good to about a factor of two, so the refill is the upper bounds halved (rounded down to
# 50 gold), and must still meet C4
r_pick = math.floor(min(r_c2, r_c3) / 2 / 50) * 50

PURSE, CAP, REFILL = 1000, 3000, 150      # the decision: server/src/world/purses.ts PURSES
print('\n2. The numbers\n')
print('  shops online: %d (busiest town %s: %d); dearest single piece %d gold, its best buy-back %d; vendor contract buy-back %d' % (N, BUSIEST, NB, max_item, max_item * SELL * GEAR_CAP, contract_back))
print('  C1 purse >= %.0f      -> purse %d' % (need_b, PURSE))
print('  C2 refill <= %.0f / h  (realm faucet <= %.0f / h at %d online)' % (r_c2, f_max, ALPHA))
print('  C3 refill <= %.0f / h  (%d shops x refill <= deep hunter %.0f / h)' % (r_c3, NB, H_HIGH))
print('  C4 refill >= %.0f / h  (%d mid hunters selling %.0f / h of loot each)' % (r_c4, ALPHA, LOOT_MID))
print('  upper bounds halved for a factor-of-two error in the estimates, rounded down to 50: %d' % r_pick)
print('  -> refill %d gold an hour per shop (a drained purse is full again in %.1f h); purchases top it up to %d' % (REFILL, PURSE / REFILL, CAP))
F = N * REFILL
print('\n  realm faucet from refills: %d / h, %d / day, the same whether 1 or 1,000 play' % (F, F * 24))
print('  %-10s %14s %16s %18s' % ('online', 'hunting / h', 'shop refills / h', 'refill share'))
for n in (1, 5, 10, 25, 50, 100, 200):
  h = n * H_MID; print('  %-10d %14.0f %16.0f %17.0f%%' % (n, h, F, 100 * F / (F + h)))
print('\n  one player emptying every shop of %s once: %d gold, then at most %d / h; a miner today: %.0f / h' % (BUSIEST, NB * PURSE, NB * REFILL, MINER))

ok = PURSE >= need_b and r_c4 <= REFILL <= r_pick and CAP >= PURSE
print('\nconstraints hold' if ok else '\nA CONSTRAINT IS BROKEN'); sys.exit(0 if ok else 1)
