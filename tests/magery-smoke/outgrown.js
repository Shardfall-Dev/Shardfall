// a new mage starts at Magery 50.0 with circle I alone, which teaches to 20.0: the game says so once, names a circle that would teach, and the spellbook lists the circles that do
(async () => {
  const S = window.__SF, P = S.P, MG = S.SF.MAGERY, out = {}, said = () => S.LOG.filter(l => /too easy to teach/.test(l.t || '')).length;
  const step = sec => { for (let i = 0; i < Math.round(sec / .05); i++) S.update(.05); };
  const cast = id => { P.spellReadyAt = 0; P.held = null; S.castSlot(id); step(1.5); return !!P.held; };
  S.setRng(() => .1); P.mana = 40; P.skills.magery.v = 150; out.first = cast('magery.05'); out.quietWhileItTeaches = said() === 0;
  P.skills.magery.v = 500; for (let i = 0; i < 14; i++) { P.mana = 40; cast('magery.05'); } out.notAtOnce = said() === 0; P.mana = 40; cast('magery.05'); out.said = said(); out.names = /circle IV would/.test(S.LOG.map(l => l.t || '').join('|')); P.mana = 40; cast('magery.05'); out.once = said() === 1;
  S.openPanel('spells'); const t = document.querySelector('#panel').innerText; out.book = /Circle IV, V still teaches you Magery/.test(t);
  return out;
})()
