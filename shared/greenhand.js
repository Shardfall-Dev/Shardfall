/* Shardfall Greenhand standing (SF_GREENHAND): new-player protection, owner decision 2026-12-06 (docs/design/GREENHAND.md).
   Full loot is the rule of the world, except for a Greenhand: a new player's first 5 hours of play. One pure file (no DOM,
   no network, no clock of its own) shared by the game (build.sh puts it into the page) and the server.
   What a Greenhand is, in short (the design doc has the reasons and the classic rules it follows):
     · a green name with the tag "(Greenhand)", seen by everyone;
     · creatures that would attack on sight hold back (they still fight back when a Greenhand strikes first, and a quest's or a
       trap's creature is not held back); the Greenhand is told the first time one holds back;
     · death keeps the belongings (no body to loot) and the ghost is carried to the nearest healer or shrine;
     · no other player may harm a Greenhand, and a Greenhand may harm no other player (nor an innocent townsperson);
     · a Greenhand may not steal, and may not loot a kill someone else made until LOOT_WAIT seconds after it fell;
       nobody else may loot a Greenhand's kill;
     · may not help a criminal (grey) or a murderer (red): no heal, cure, boon, ward, bandage or return to life on them, no trade
       and no party with them (owner, 2026-12-17); the refusal tells how to give the standing up (aidRefusal, LINES.aid);
     · wakes whole when restored to life (RESTORED), where everyone else comes back at a quarter of their health;
     · leaves the world at once when logging out (no linger);
     · it ends for good after PLAY_S seconds of play, or at once when the player revokes it (say RENOUNCE_LINE twice).
   State: { s: seconds played as a Greenhand so far, end: null | 'time' | 'renounced' | 'veteran' }.
   Offline the state is the character's (the save); online it is the account's, so a new character of an old account is not
   a Greenhand. Characters and accounts from before this rule start as 'veteran'. */
(function (root, factory) {
  const G = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = G; else root.SF_GREENHAND = G;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const G = { VERSION: '1.1.0' };
  G.PLAY_S = 5 * 3600;        // owner, 2026-12-06: "first 5hrs of gameplay"
  G.LOOT_WAIT = 120;          // seconds before a Greenhand may loot a kill someone else made
  /* a little more coin on what a new player can kill (owner, 2026-12-31: "Yeah more gold dropped"): a Greenhand's own kill of a creature below
     PURSE.diff that carries coin at all leaves this much more. Only a Greenhand's, so it is no farm for anyone older */
  G.PURSE = { diff: 50, gold: [6, 12] };
  G.purse = (d, rng) => d && !d.boss && d.diff < G.PURSE.diff && d.loot && d.loot.gold ? G.PURSE.gold[0] + Math.floor(rng() * (G.PURSE.gold[1] - G.PURSE.gold[0] + 1)) : 0;
  G.CONFIRM_S = 30;           // the renouncing line must be said again within this many seconds
  G.COLOR = '#3fd46a';        // the green name
  G.TAG = '(Greenhand)';
  /* A ghost is never carried across water (PL-08-01): the nearest shrine in a straight line may stand on an island, a ferry ride
     from where the player fell. islands(stand, spots): for each spot {x, y} the set of its island's tiles (y * 4096 + x), or null
     on the mainland (more than cap tiles walkable from it). sameLand(spots, isles, x, y): the spots a ghost at (x, y) may be
     carried to: those of its own island, else the mainland's. stand(x, y): may a body stand there. */
  const near = (set, x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (set.has((Math.floor(y) + dy) * 4096 + Math.floor(x) + dx)) return true; return false; };
  G.islands = (stand, spots, cap = 220000) => {
    const big = [];
    return spots.map(p => {
      if (big.some(set => near(set, p.x, p.y))) return null;   // already walked over: the same mainland
      const seen = new Set(), queue = [];
      const visit = (x, y) => { const k = y * 4096 + x; if (x < 0 || y < 0 || seen.has(k) || !stand(x + .5, y + .5)) return; seen.add(k); queue.push(k); };
      for (const [dx, dy] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [0, 2]]) if (!queue.length) visit(Math.floor(p.x) + dx, Math.floor(p.y) + dy);
      for (let i = 0; i < queue.length && queue.length <= cap; i++) { const x = queue[i] % 4096, y = Math.floor(queue[i] / 4096); visit(x + 1, y); visit(x - 1, y); visit(x, y + 1); visit(x, y - 1); }
      if (queue.length <= cap) return seen;
      big.push(seen); return null;
    });
  };
  G.sameLand = (spots, isles, x, y) => { const here = spots.filter((p, i) => isles[i] && near(isles[i], x, y)); return here.length ? here : spots.filter((p, i) => !isles[i]); };
  G.sameSide = (isles, ax, ay, bx, by) => { const of = (x, y) => isles.findIndex(set => set && near(set, x, y)); return of(ax, ay) === of(bx, by); };   // a healer too
  G.RENOUNCE_LINE = 'I WANT TO REVOKE MY GREENHAND STATUS';   // owner's words, 2026-12-17 (was "I renounce my Greenhand standing")
  G.AID_NOTO = ['criminal', 'murderer'];   // whom a Greenhand may not help (owner, 2026-12-17)
  G.ENDS = ['time', 'renounced', 'veteran'];

  G.fresh = () => ({ s: 0, end: null });
  G.veteran = () => ({ s: 0, end: 'veteran' });
  /* a stored value made safe: anything unreadable is a veteran (never hands protection to a damaged or forged record) */
  G.clean = g => {
    if (!g || typeof g !== 'object') return G.veteran();
    const s = Number.isFinite(g.s) ? Math.max(0, Math.min(G.PLAY_S, Math.floor(g.s))) : 0;
    const end = g.end === null || g.end === undefined ? null : G.ENDS.includes(g.end) ? g.end : 'veteran';
    return { s, end: end === null && s >= G.PLAY_S ? 'time' : end };
  };
  G.active = g => !!g && !g.end && (g.s || 0) < G.PLAY_S;
  /* the share of full health a character comes back with: played for a full hour (2026-12-25), a newcomer's first death cost three minutes
     of standing still, since wounds close slowly and beginners' bandages mostly fail */
  G.RESTORED = 1;
  G.restored = g => G.active(g) ? G.RESTORED : .25;
  /* Time to walk away (2027-01-02): whoever is restored to life at a shrine or by a healer, Greenhand or not, is left alone by creatures and outlaws
     for SPARE_S seconds. It ends at once when they, or a pet of theirs, attack anyone: arm on a target, begin a spell that fights (spareEnds),
     send a pet in, steal, provoke, or hurt anything in any other way. Players are not held back by it. */
  G.SPARE_S = 8;
  const FIGHTS = { living: 1, adjacent: 1, summon: 1 };
  G.spareEnds = sp => !!sp && (!!FIGHTS[sp.tgt] || ((sp.tgt === 'ground' || sp.tgt === 'anchor' || sp.effect === 'area_percent_hit') && !G.SPARE_OK.includes(sp.n)));
  G.SPARE_OK = ['Blink Step', 'Circle of Cure', 'Circle of Protection', 'Unveil'];
  G.left = g => G.active(g) ? Math.max(0, G.PLAY_S - (g.s || 0)) : 0;
  /* dt seconds of play: true exactly when this tick ended the standing */
  G.tick = (g, dt) => {
    if (!G.active(g) || !(dt > 0)) return false;
    g.s = Math.min(G.PLAY_S, (g.s || 0) + Math.min(dt, 60));   // a stalled tab or a long tick never counts more than a minute at once
    if (g.s >= G.PLAY_S) { g.end = 'time'; return true; }
    return false;
  };
  /* "3 h 12 min", "8 min", "under a minute" */
  G.leftText = g => { const m = Math.ceil(G.left(g) / 60); if (m <= 1) return 'under a minute'; const h = Math.floor(m / 60), r = m % 60; return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min'; };

  /* the revoking line (owner, 2026-12-17: "I WANT TO REVOKE MY GREENHAND STATUS", said twice), forgiving of case, spacing and a
     trailing stop; nothing else counts, the old renouncing line included */
  G.isRenounce = text => /^\s*i\s+want\s+to\s+revoke\s+my\s+greenhand\s+status\s*[.!]*\s*$/i.test(String(text || ''));
  /* the two-step renouncing: the first line arms it, the same line within CONFIRM_S ends the standing.
     Returns 'armed' | 'renounced' | null (not a Greenhand). pending: the time the first line was said, kept by the caller. */
  G.renounce = (g, now, pending) => {
    if (!G.active(g)) return null;
    if (Number.isFinite(pending) && now - pending <= G.CONFIRM_S) { g.end = 'renounced'; return 'renounced'; }
    return 'armed';
  };

  /* may an attacker harm a victim, both players (or a player and an innocent person)? null when yes, else the reason */
  G.harmRefusal = (attackerGh, victimGh) => {
    if (attackerGh) return 'A Greenhand may not harm another player.';
    if (victimGh) return 'That is a Greenhand: they are under the realm\'s protection.';
    return null;
  };
  /* may this looter take from a creature's remains? o: { looter, looterGh, killer, killerGh, ago } where looter and killer
     are ids (killer null: no one in particular, such as the wild) and ago the seconds since it fell. null when yes. */
  G.lootRefusal = o => {
    if (!o || !o.killer || o.killer === o.looter) return null;
    if (o.killerGh) return 'A Greenhand made that kill; only they may loot it.';
    if (o.looterGh && !(o.ago >= G.LOOT_WAIT)) return 'As a Greenhand you may loot another\'s kill only after two minutes.';
    return null;
  };
  /* may a helper help someone (heal, cure, boon, ward, bandage, return to life, trade, party)? helperGh: the helper is a Greenhand;
     noto: the other's notoriety ('innocent' | 'criminal' | 'murderer'). null when yes, else the prompt that says how to give the
     standing up. otherGh/helperNoto: the same seen from the other side (a grey or red asking a Greenhand), for a two-way act */
  G.aidRefusal = (helperGh, noto) => helperGh && G.AID_NOTO.includes(noto) ? G.LINES.aid : null;
  G.dealRefusal = (o) => {
    if (!o) return null;
    if (o.meGh && G.AID_NOTO.includes(o.themNoto)) return G.LINES.aid;
    if (o.themGh && G.AID_NOTO.includes(o.meNoto)) return G.LINES.aidThem;
    return null;
  };
  /* may a Greenhand steal? never (classic rule: no stealing from players or townsfolk) */
  G.stealRefusal = gh => gh ? 'A Greenhand may not steal.' : null;

  G.LINES = {
    welcome: 'You are a Greenhand for 5 hours of play: wild creatures leave you be, players cannot harm you, and you keep your things if you die. The Character page says how to end it early.',
    held: n => 'The ' + n.replace(/^the /, '') + ' eyes you, but leaves a Greenhand be.',
    death: 'As a Greenhand you keep your belongings. Your spirit is carried to the nearest healer or shrine.',
    armed: 'Say it once more within 30 seconds to give up your Greenhand status for good.',
    renounced: 'You have revoked your Greenhand status for good. The realm will treat you as any other now.',
    aid: 'A Greenhand may not help criminals or murderers. To do it you must give up your Greenhand status for good: say "' + G.RENOUNCE_LINE + '" twice.',
    aidThem: 'That is a Greenhand: they may not deal with criminals or murderers.',
    ended: 'Your time as a Greenhand is over. The realm will treat you as any other now.',
    spared: 'Creatures leave you be for ' + G.SPARE_S + ' seconds, or until you attack. Walk away from danger.',
    sparedOver: 'You attack: creatures no longer leave you be.',
    notOne: 'You are not a Greenhand.'
  };
  return G;
});
