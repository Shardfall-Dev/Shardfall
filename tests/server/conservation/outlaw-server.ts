/* The server with a busy band of outlaws, for the conservation harness's --outlaws (docs/server/NPC_CUSTODY.md): server/src/index.ts
   as it is, with NPC_CUSTODY on, and before each world step a chance that somebody's body with marked daggers appears by a bot, an
   outlaw robs one, a bot takes from one, an outlaw dies, or a dead one walks back for its things. Every move is the server's own;
   only the moment is ours. Not a server to run for anyone. */
import crypto = require('node:crypto');
import { World } from '../../../server/src/world/world';
import { CUSTODY } from '../../../server/src/world/custody';

process.env.NPC_CUSTODY = 'on';
const P = World.prototype as any, step = P.step, REALM = 'anniabreen', pick = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)];
P.step = function (this: any) {
  const A = this.advsOf(REALM), players = [...this.actors.values()].filter((a: any) => a.ch && !a.ghost) as any[];
  if (A && players.length && Math.random() < .3) {
    const bad = A.list.filter((a: any) => a.d.crim), m = pick<any>(bad), bodies = [...this.remains.values()].filter((r: any) => r.owner && r.cont.items.length) as any[], r = pick(bodies), dice = Math.random();
    const beside = (b: any) => { m.f.s.x = b.s.x + .4; m.f.s.y = b.s.y; this.place(m.f); };
    if (dice < .25 && bodies.length < 40) {
      const a = pick(players), items = [1, 2].map(() => this.SF.EQ.make('dagger', { quality: 'exceptional', creatorId: 'harness', creatorName: 'Corin', origin: 'crafted' }));
      this.addRemains(REALM, { name: "Owl's body", items, x: a.s.x, y: a.s.y, sect: a.s.sect || 0, life: 3600, owner: crypto.randomUUID(), ownerName: 'Owl', killer: 'a wolf' }).at = this.now;
    } else if (r && dice < .6) { if (m.fr.dead === null && this.npcs.list(REALM, m.d.id).length < CUSTODY.perNpc) { beside(r); m.pack = []; m.rob = true; A.take(m, r.id); } }
    else if (r && dice < .7) {
      const a = players.find(p => Math.hypot(p.s.x - r.s.x, p.s.y - r.s.y) < 1.5), it = pick(r.cont.items) as any;
      if (a) { a.gh = { s: 0, end: 'veteran' }; this.item(a.characterId, { op: 'take', from: r.nid, item: it.sid }); }
    } else if (dice < .85) { if (m.fr.dead === null) this.folkFighter(REALM, m.f.nid).m.hurt(m.fr, 1e6, null); }
    else if (m.fr.dead !== null) { m.fr.dead = null; m.fr.hp = m.fr.max; const b = m.body && this.remainsById(REALM, m.body); if (b) { beside(b); this.advReclaim(REALM, m, b.id); } }
  }
  return step.apply(this, arguments);
};
require('../../../server/src/index');
