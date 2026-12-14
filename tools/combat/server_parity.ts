/* QA III (issue #506, campaign 2): does the server's swing (server/src/world/combat.ts playerSwing for PvE, characterSwing for PvP) give the
   same numbers as the offline rules the weapon matrix measures (tools/combat/weapon_matrix.js attackRun, game.js applyBlow order)?
   Learning (SF.SK.use / check) draws from the same random stream as the swing, so a seeded trace cannot line up draw for draw; the check is
   statistical instead: per weapon, N swings each side on fixed seeds, comparing hit rate, primary damage per landed hit and proc fires per
   landed hit with two-sample z-scores. Primary damage only: what a fired proc does next is World's (world.ts procHit / pvpProc).
     node --import tsx tools/combat/server_parity.ts Shardfall_vX.html [N=10000] [--json out.json] */
import fs = require('node:fs');
import adapter = require('../../shared/game-rules-adapter');
import { playerSwing, characterSwing, playerFighter } from '../../server/src/world/combat';
const M = require('./weapon_matrix.js');

const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const P = SF.PROC;
const args = process.argv.slice(2), N = +(args[1] || 10000) || 10000;
function character(stats = { str: 60, dex: 10, int: 10 }) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), ...stats, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); if (!v.ok) throw new Error(JSON.stringify(v.errors));
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i)));
  for (const s of ['str', 'dex', 'int']) ch[s] = 100; ch.eqDex = 0; ch.equip = {};
  for (const k of ['swordsmanship', 'fencing', 'macefighting', 'archery', 'wrestling', 'tactics', 'anatomy', 'parrying']) ch.skills[k] = { v: 1000, lock: 'lock' };
  return ch;
}
/* learning may raise a skill or a stat mid-run; put both characters back after every swing so all N swings meet the same numbers */
const keep = (ch: any) => { const s = JSON.stringify(ch.skills); return () => { ch.skills = JSON.parse(s); ch.str = 100; ch.dex = 100; ch.int = 100; }; };
const z2 = (a: number, na: number, b: number, nb: number, va: number, vb: number) => (a - b) / Math.sqrt(Math.max(1e-12, va / na + vb / nb));
const out: any = { N, node: process.version, weapons: {} };
const ids = SF.WEAPON_ROWS.map((r: any) => r[0]);
ids.forEach((id: string, wi: number) => {
  const w = SF.WEAPONS[id], mat = M.legalMaterials(SF, id)[0], res: any = {};
  for (const mode of ['pve', 'pvp']) {
    const att = character(), def = character(); att.equip.weapon = SF.newItem(id, 1, Object.assign({ cond: 100, maxc: 100 }, mat ? { material: mat } : {}));
    def.equip.weapon = SF.newItem('sword', 1, { cond: 100, maxc: 100 }); def.equip.shield = SF.newItem('buckler', 1, { cond: 100, maxc: 100 });
    const A = playerFighter(SF, att), D = playerFighter(SF, def), resetA = keep(att), resetD = keep(def);
    const species = { def: 70, ar: 20, hp: 200, dmg: [14, 22], boss: false };
    const rng = P.rng(506900 + wi * 1000 + (mode === 'pvp' ? 1 : 0)), cd = P.newCd(), fx: any = { wfx: {} };   // fx: the struck side's statuses (Armour Dent, Shield Disruption), as World keeps them
    let now = 0, last = -1e9, hits = 0, fires = 0, sum = 0, sq = 0;
    for (let i = 0; i < N; i++) {
      att.equip.weapon.cond = 100; def.equip.shield.cond = 100;
      const interval = SF.swingDelay(100, w, 100, 100), opening = () => { const o = now - last > P.OPENING; last = now; return o; };   // SF.PROC.openingHit: asked on a landed blow, records it
      const r: any = mode === 'pve' ? playerSwing(SF, att, species as any, 0, rng, now, 'troll', { cd, interval, fx, fxNow: now }, { hpFrac: 1, opening })
        : characterSwing(SF, att, def, rng, now, 'def', { cd, interval, fx, fxNow: now }, { hpFrac: 1, opening, fx });
      if (r.proc === 'armourdent' || r.proc === 'shielddisrupt') { const d = P.DEFS[r.proc]; P.setStatus(fx, r.proc === 'armourdent' ? 'dent' : 'shield', P.magOf(d, mode === 'pvp'), P.durOf(d, mode === 'pvp'), now); }   // what World does with them
      if (r.hit) { hits++; sum += r.dmg; sq += r.dmg * r.dmg; if (r.proc) fires++; }
      resetA(); resetD();
      now += interval;
    }
    // the offline kernel on the same defender: its def, parry, buckler and the sword's shield-friendly parry; no armour piece (region AR 0)
    const T = mode === 'pve' ? { def: 70, armorAR: 20, cls: 'none' } : { def: D.def, armorAR: 0, cls: 'none', player: true, parry: D.parry, shieldAR: D.shieldAR, parryShield: (SF.WEAPONS.sword.inn.parryShield || 0) };
    const k = M.attackRun(SF, w, { n: N, mat, quality: 'normal', cond: 100, maxc: 100, atk: { skill: A.atk - ((w.inn && w.inn.atk) || 0), tactics: A.tactics, anatomy: A.anatomy, str: A.str }, pinStam: 100 }, T, 506800 + wi * 1000 + (mode === 'pvp' ? 1 : 0));
    const sm = hits ? sum / hits : 0, sv = hits > 1 ? (sq - hits * sm * sm) / (hits - 1) : 0, hr = hits / N, kh = k.hitRate, kf = k.procPerEligible, sf = fires / Math.max(1, hits);
    res[mode] = { server: { hit: hr, perHit: sm, procPerHit: sf, hits }, offline: { hit: kh, perHit: k.perHit.mean, procPerHit: kf, hits: k.hits },
      z: { hit: z2(hr, N, kh, N, hr * (1 - hr), kh * (1 - kh)), perHit: z2(sm, hits, k.perHit.mean, k.hits, sv, k.perHit.sd ** 2), proc: z2(sf, hits, kf, k.hits, sf * (1 - sf), kf * (1 - kf)) } };
  }
  out.weapons[id] = res;
});
const flags: string[] = []; for (const id of ids) for (const m of ['pve', 'pvp']) for (const k of ['hit', 'perHit', 'proc']) if (Math.abs(out.weapons[id][m].z[k]) > 3.5) flags.push(`${id} ${m} ${k} z=${out.weapons[id][m].z[k].toFixed(2)}`);
out.flags = flags;
const ji = args.indexOf('--json'); if (ji >= 0) fs.writeFileSync(args[ji + 1], JSON.stringify(out, null, 1));
console.log(`server parity: ${ids.length} weapons × PvE/PvP × ${N} swings; |z| > 3.5: ${flags.length ? flags.join('; ') : 'none'}`);
