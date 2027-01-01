// SBX-4 contracts offline: the board at a bank lists the townsfolk's work for the day; a hunt is taken up, kills of its kind count (only
// after it is taken), the reward is claimed; a delivery takes the goods from the pack and pays; done jobs leave the board.
(async () => {
  const S = window.__SF, P = S.P, SF = S.SF, C = SF.CONTRACT, out = {};
  const click = (a, sel) => { const b = document.querySelector(`#panel [data-a="${a}"]${sel || ''}`); if (b) b.click(); return !!b; };
  const html = () => document.getElementById('panel').innerHTML;
  const banker = S.ents.find(e => e.kind === 'npc' && e.role === 'banker' && SF.BOARD.townOf({ role: e.role, town: e.town, name: e.name }));
  const town = SF.BOARD.townOf({ role: banker.role, town: banker.town, name: banker.name });
  P.x = banker.x + .8; P.y = banker.y + .8; P.talkTo = banker;
  S.openPanel('bank'); click('bdopen');
  const jobs = C.townsfolk(town, Date.now()); out.three = jobs.length === 3;
  out.listed = jobs.every(c => html().includes(C.title(c).replace(/&/g, '&amp;')));
  out.noPostForm = !html().includes('data-a="ctpost"');
  const hunt = jobs.find(c => c.kind === 'hunt'), dlv = jobs.find(c => c.kind === 'deliver');
  S.bdTfKill(hunt.mon); out.notBefore = !S.bdTfState().taken[hunt.id];
  out.take = click('cttake', `[data-id="${hunt.id}"]`); out.taken = S.bdTfState().taken[hunt.id] === 0;
  S.bdTfKill('no_such_beast'); { const kill = o => S.questEvent(Object.assign({ type: 'kill', mon: hunt.mon, practice: null, wskill: '', ranged: true }, o)), got = () => S.bdTfState().taken[hunt.id]; out.ownWeapon = /by weapon, by spell or by a pet/.test(html()); kill({ by: 'spell', practice: 'x' }); out.ownWeapon = out.ownWeapon && got() === 0; for (const by of ['spell', 'pet', 'wound']) { S.bdTfState().taken[hunt.id] = 0; kill({ by }); out[by] = got() === 1; } }   // whatever ended it counts, never a practice creature
  for (let i = 1; i < hunt.n; i++) S.bdTfKill(hunt.mon);
  out.counted = S.bdTfState().taken[hunt.id] === hunt.n;
  S.openPanel('board'); let g0 = SF.count(P.pack, 'gold');
  out.claim = click('ctclaim', `[data-id="${hunt.id}"]`); out.huntPaid = SF.count(P.pack, 'gold') - g0 === hunt.reward;
  out.huntGone = !html().includes(`data-id="${hunt.id}"`);
  out.refused = click('ctdeliver', `[data-id="${dlv.id}"]`) && /wanted in your backpack/.test(html());
  SF.addItem(P.pack, SF.newItem(dlv.item, dlv.qty + 2)); g0 = SF.count(P.pack, 'gold');
  out.deliver = click('ctdeliver', `[data-id="${dlv.id}"]`); out.dlvPaid = SF.count(P.pack, 'gold') - g0 === dlv.reward && SF.count(P.pack, dlv.item) >= 2;
  out.kept = !!(P.cx.ctr && P.cx.ctr.done[dlv.id] && P.cx.ctr.done[hunt.id]);
  { const st = S.bdTfState(), y = C.townsfolk(town, Date.now() - 86400000).filter(c => c.kind === 'hunt'); st.taken = {}; for (const c of y) st.taken[c.id] = 0; st.taken['tf.mynoc.' + y[0].id.split('.')[2] + '.0'] = 0; S.bdTfKill(y[0].mon); out.lapsed = st.taken[y[0].id] === 0;   // three hunts left over from yesterday
    S.openPanel('board'); const h = C.townsfolk(town, Date.now()).find(c => c.kind === 'hunt' && !st.done[c.id]); out.freed = click('cttake', `[data-id="${h.id}"]`) && Object.keys(st.taken).join() === h.id; }
  S.closePanel();
  return out;
})();
