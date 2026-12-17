// GA2-01 (gameplay audit II): offline Stealing weighs the actual item (src/game.js TASKS.steal, SF.unitWt): a golden ringmail
// tunic (13 stones) and an iron plate chest (14) are too heavy; a mithril plate chest (6.3) and an iron ringmail tunic (exactly 10)
// may be taken. At Stealing 100 a 6.3-stone item always lands (SK.stealWindow 47.5–97.5).
(() => {
  const S = window.__SF, P = S.P, SF = S.SF, out = {};
  P.skills.stealing.v = 1000; P.skills.snooping.v = 1000; S.setRng(() => .01);   // a sure roll: every allowed steal lands
  for (const [id, mat] of [['ringmail_tunic', 'golden'], ['plate_chest', 'mithril'], ['ringmail_tunic', 'iron'], ['plate_chest', 'iron']]) {
    const e = S.spawnMon('orc', P.x + 1, P.y); e.pacified = 1e12; e.x = P.x + 1; e.y = P.y; e.hidden = false;
    const pack = S.npcPack(e); pack.items.length = 0;
    const it = SF.EQ.make(id, { material: mat, origin: 'crafted' }); pack.items.push(it);
    const last = S.LOG[S.LOG.length - 1]; S.TASKS.steal({ e, uid: it.uid });   // the log is oldest first, at most 300 lines
    const lines = S.LOG.slice(S.LOG.lastIndexOf(last) + 1).map(l => l.t), got = P.pack.items.find(i => i.uid === it.uid);
    out[mat + '_' + id] = { stones: Math.round(SF.unitWt(it) * 10) / 10, heavy: lines.includes('That is too heavy to steal.'), stolen: !!got, once: !!got !== pack.items.includes(it) };
    if (got) P.pack.items.splice(P.pack.items.indexOf(got), 1);
    S.rmEnt(e);
  }
  return out;
})();
