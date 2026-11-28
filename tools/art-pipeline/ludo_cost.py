#!/usr/bin/env python3
"""Dry-run price of a Ludo production plan. Spends nothing and calls nothing: it multiplies a plan by a price snapshot.

    python3 tools/art-pipeline/ludo_cost.py tools/art-pipeline/plans/stage2_proposal.json [--budget N] [--balance N]

A plan is {"name": ..., "items": [{"op": "createDirectionalSprites", "count": 8, "what": "orc walk, 8 directions"}, ...]}.
"op" is a key of unit_credits in the price file (ludo_prices_*.json, newest by name unless --prices). Free operations may be
listed with op "free:<name>". --budget is the number of credits the owner has authorised (default 0): the exit code is 2
when the plan costs more, so a script can refuse to start. --balance (from getAccount) adds what would be left."""
import argparse, glob, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('plan'); ap.add_argument('--prices'); ap.add_argument('--budget', type=float, default=0.0); ap.add_argument('--balance', type=float)
    a = ap.parse_args()
    pf = a.prices or sorted(glob.glob(os.path.join(HERE, 'ludo_prices_*.json')))[-1]
    prices = json.load(open(pf))['unit_credits']; plan = json.load(open(a.plan))
    total = 0.0; groups = {}; unknown = []
    print('%s  (prices: %s)' % (plan.get('name', a.plan), os.path.basename(pf)))
    for it in plan['items']:
        op, n = it['op'], it.get('count', 1)
        if op.startswith('free:'): cost = 0.0
        elif op in prices: cost = prices[op] * n
        else: unknown.append(op); continue
        total += cost; g = it.get('group', '-'); groups[g] = groups.get(g, 0) + cost
        print('  %7.1f  %3d x %-28s %s' % (cost, n, op, it.get('what', '')))
    for g, c in groups.items(): print('  group %-24s %7.1f' % (g, c))
    print('  TOTAL %.1f credits; authorised budget %.1f' % (total, a.budget))
    if a.balance is not None: print('  balance %.2f -> %.2f after the plan' % (a.balance, a.balance - total))
    if unknown: print('  unknown operations (add them to the price file): %s' % ', '.join(sorted(set(unknown)))); sys.exit(1)
    if total > a.budget: print('  NOT AUTHORISED: the plan costs more than the budget. Nothing was spent.'); sys.exit(2)


if __name__ == '__main__':
    main()
