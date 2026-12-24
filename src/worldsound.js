/* ================= CREATURE VOICES (src/worldsound.js): who sounds like what =================
   The sound pack holds some twenty voices (<voice>.alert, .attack, .death; animals have .call instead of .alert). Every creature kind
   names one, with a pitch (below 1 is deeper and slower: bigger) and a loudness. A new creature needs one row here; without one it
   borrows from its family (FAMILY_VOICE), and only then stays silent apart from the plain warning cue of its attack.
   Rules that decide when a voice is heard are in the sound section of src/game.js (monSound, deathSound) and in src/ecology.js. */
const CREATURE_VOICE = {
  rat: ['rat', 1, 1], hare: ['rat', 1.25, .6], boar: ['boar', 1, 1], hound: ['hound', 1, 1],
  dire_wolf: ['wolf', .92, 1], timber_wolf: ['wolf', 1.08, .95], grey_wolf: ['wolf', 1.02, .95],
  bear: ['bear', 1, 1], black_bear: ['bear', 1.12, .95], grizzly_bear: ['bear', .88, 1.05], cougar: ['beast', 1.18, .9],
  deer: ['deer', 1, 1], great_hart: ['deer', .85, 1.1], cow: ['cow', 1, 1], sheep: ['sheep', 1, 1],
  horse: ['horse', 1, 1], pack_horse: ['horse', .95, 1], pack_mule: ['horse', 1.12, .9],
  snapper: ['crab', 1, 1], wreckcrab: ['crab', .9, 1], spider: ['spider', 1, 1], giant_spider: ['spider', .75, 1.1], dread_spider: ['spider', .62, 1.2],
  wisp: ['wisp', 1, 1], slime: ['slime', 1, 1],
  skeleton: ['skeleton', 1, 1], skeletal_knight: ['skeleton', .88, 1.05], skeletal_mage: ['skeleton', 1.06, 1], grave_knight: ['skeleton', .84, 1.05], risen_knight: ['skeleton', .86, 1.05],
  zombie: ['undead', 1, 1], ghoul: ['undead', 1.18, 1], mummy: ['undead', .84, 1], headless_one: ['undead', .92, .8], false_king: ['undead', .7, 1.15], kings_reflection: ['undead', .78, 1],
  wraith: ['ghost', 1, 1], pale_wraith: ['ghost', 1.08, 1], hollow_mother: ['ghost', .7, 1.2],
  lich: ['ghost', .85, 1], elder_lich: ['ghost', .78, 1.05], lich_lord: ['ghost', .72, 1.1], sorrow_lich: ['ghost', .66, 1.15],
  orc: ['orc', 1, 1], orcish_mage: ['orc', 1.1, .95], orcish_lord: ['orc', .9, 1.05], orc_captain: ['orc', .86, 1.05],
  ratman: ['ratman', 1, 1], lizardman: ['serpent', .85, 1], alligator: ['serpent', .7, 1.05], giant_serpent: ['serpent', .8, 1.05],
  gilded_wyrm: ['serpent', .55, 1.2], wyrm_brood: ['serpent', .95, 1],
  harpy: ['harpy', 1, 1], stone_harpy: ['harpy', .84, 1], gargoyle: ['stone', 1.15, 1], stone_gargoyle: ['stone', 1, 1], earth_elemental: ['stone', .82, 1.1], sentinel: ['stone', 1.25, .9], bellkeeper: ['stone', .7, 1.15],
  troll: ['ogre', 1.12, 1], ogre: ['ogre', 1, 1], ettin: ['ogre', .88, 1.05], cyclops: ['ogre', .8, 1.1],
  daemon: ['daemon', 1, 1], bound_daemon: ['daemon', 1.08, 1], archdaemon: ['daemon', .82, 1.15], mimic: ['beast', .8, 1],
  altar_thornback: ['ogre', .78, 1.15], altar_cairnking: ['ogre', .68, 1.2], altar_mirewarden: ['serpent', .6, 1.2], altar_grudmaw: ['ogre', .72, 1.2],
  wb_ghrusk: ['orc', .76, 1.2], wb_gorrel: ['ogre', .7, 1.2], wb_issrik: ['serpent', .66, 1.2],   // the warband's chiefs (src/warband.js): their kind's voice, deeper and louder
  smuggler: ['human', 1, 1], captain: ['human', .85, 1.05], bandit: ['human', 1.03, 1], footpad: ['human', 1.1, .95]
};
const FAMILY_VOICE = [[/drag|drake|wyvern/, ['daemon', .9, 1.1]], [/^tithe_/, ['human', .95, 1]], [/wolf|hound/, ['wolf', 1, 1]], [/skelet|bone/, ['skeleton', 1, 1]], [/lich|wraith|spect|ghost/, ['ghost', 1, 1]], [/spider/, ['spider', 1, 1]], [/serpent|snake/, ['serpent', 1, 1]], [/daemon|demon/, ['daemon', 1, 1]], [/orc/, ['orc', 1, 1]]];
/* fills CRE (the voice of each kind) and VOICE (its pitch and loudness); called at the end of ecoSpecies(), when every kind is in MON */
function creatureVoices() {
  for (const id in MON) {
    const fam = FAMILY_VOICE.find(f => f[0].test(id)), v = CREATURE_VOICE[id] || (fam && fam[1]); if (!v) continue;
    CRE[id] = v[0]; VOICE[id] = [v[1], v[2]]; if (ECO[id]) { ECO[id].snd = v[0]; delete ECO[id].sndNote; }
  }
}
/* every frame from sndTick(): online, the creatures around you call now and then as they do offline (there ecoTick does it) */
function worldSoundTick() {
  if (!ONW || GT < (SND.callAt || 0)) return; SND.callAt = GT + .5;
  for (const e of ents) if (e.kind === 'mon' && e.hp > 0 && (e.state === 'idle' || !e.state)) ecoSoundTick(e);
}
/* online: the blow you see land, from the server's word (p.w: the attacker's weapon family) */
function onlineBlowSound(p, a, t) {
  if (p.why || p.spell !== undefined) return;   // a trap, a flask or a spell has a sound of its own
  if (a && a !== P && a.kind !== 'mon' && a.kind !== 'pet' && p.w) sndAt('swing.' + String(p.w).toLowerCase(), a, { gain: .7, key: 'sw' + a.id });
  if (!t || p.k === 'whiff' || p.k === 'miss') return;
  if (p.k === 'parry') return sndAt('parry.steel', t, { key: 'imp' + t.id });
  if (p.dmg > 0) hitSound(t, 'phys', a, { w: p.w ? { fam: p.w } : null, drawn: true }, true);   // drawn: owCombat shows the sparks and blood itself; true: your own hurt voice is played by owCombat
}
if (window.__SF) window.__SF.onlineBlowSound = onlineBlowSound;   // tests
