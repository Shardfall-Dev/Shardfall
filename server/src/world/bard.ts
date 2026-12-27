/* MP-05-08c — the bard's skills online (docs/server/BARD.md): Musicianship, Peacemaking, Enticement and Provocation. The rules are
   the offline game's (src/game.js bardReady, playMusic, peaceUse, enticeUse, provokeStart / provokeUse, damageMon, aiMon;
   src/skills.js SK.BARD, SK.bardWindow); this file holds the pure parts, World (world.ts) and Population (creatures.ts) apply them.
     · bard { op: 'play' }: a tune. Musicianship is checked across 0-120; nothing else happens. 5 s apart.
     · bard { op: 'peace' }: every wild creature within SK.BARD.range(Peacemaking) of the bard (bosses excepted) is calmed for
       SK.BARD.peaceFor(Peacemaking) seconds: it drops whatever it was after, goes for nobody on sight and picks no fight; a blow or a
       spell that reaches it ends the calm. The bard's own pets that were set on something follow again. Musicianship first, then
       Peacemaking in SK.bardWindow(the hardest creature there), or across 0-100 when no creature is near.
     · bard { op: 'entice', nid }: a wild creature within range and in sight walks to where the bard stood for SK.BARD.enticeFor
       seconds (the Herding lure: a blow ends it). On a failed Enticement it turns on the bard, if it is the kind that would and is
       after nobody else.
     · bard { op: 'provoke', nid, nid2 }: two wild creatures within range and in sight of the bard, and of each other, fight each other
       for SK.BARD.provokeFor seconds; nothing else draws them off meanwhile. A failed Provocation turns them both on the bard.
     · Peacemaking, Enticement and Provocation are 10 s apart each (5 s after a failed song) and take the bard a second to play, during
       which no other song starts. Every song needs a reed lute in the pack. Playing reveals a hidden bard.
     · bard { op: 'discord', nid } (SBX-15, Discordance, after the era: played with the Enticement skill, its own 10 s cool-down): a
       wild creature within reach and in sight, a boss too, fights worse for SK.BARD.discordFor(Enticement) seconds: its attack,
       defence, armour and blows fall by SK.BARD.discordPct(Enticement) (4% at 0, 28% from 100). Once at a time on one creature. A
       failed Discordance turns it on the bard as a failed Enticement does.
   Not here: the bard skills at characters or their pets (the game aims them at creatures only). Pure: no I/O, no timers. */

export const BARD_OPS = ['play', 'peace', 'entice', 'provoke', 'discord'] as const;
export type BardOp = typeof BARD_OPS[number];
/* the game's numbers that live in game.js rather than in SK.BARD: Musicianship's own cool-down, the second the bard is busy */
export const BARD = { playCd: 5, busy: 1, reachLag: .5 };
export const SKILL_OF: Record<BardOp, string> = { play: 'musicianship', peace: 'peacemaking', entice: 'enticement', provoke: 'provocation', discord: 'enticement' };   // SBX-15: Discordance is Enticement's second song

/* the lines the game logs (src/game.js), the bard hears them in combat { k: 'bard', msg } */
const bare = (n: string) => n.replace(/^the /, '');   // 'the Bellkeeper' is a whole name
export const BARD_LINES = {
  instrument: 'You need an instrument (a reed lute from the provisioner).',
  playing: 'You are still playing.',
  poor: 'You play poorly, and there is no effect.',
  tune: 'You play a pleasant tune.',
  peaceFail: 'You attempt to calm everyone, but fail.',
  calm: (n: number) => n ? `You play hypnotic music, calming ${n} creature${n > 1 ? 's' : ''} around you.` : 'You play hypnotic music. All is calm.',
  enticeFail: 'Your music fails to attract the creature, and it notices you.',
  enticed: (n: string) => `The ${bare(n)} is drawn to your music.`,
  provokeFail: 'Your music fails to incite enough anger. They turn on you!',
  provoked: (a: string, b: string) => `You play your music and the ${bare(a)} turns on the ${bare(b)}.`,
  discordFail: 'Your music fails to unsettle the creature, and it notices you.',
  discorded: (n: string) => `Your jarring music unsettles the ${bare(n)}: it fights worse.`,
  already: (n: string) => `The ${bare(n)} is already in discord.`,
  boss: (n: string) => `${n.charAt(0).toUpperCase() + n.slice(1)} cannot be swayed by music.`,
  apart: 'Those two are too far apart.',
  same: 'Choose two different creatures.',
  notReady: (n: string, s: number) => `${n} is not ready (${Math.ceil(s)} s).` };

/* game.js hasInstrument: a reed lute in the pack */
export const hasInstrument = (SF: any, ch: any) => SF.count(ch.pack, 'lute') > 0;
/* game.js monDiff: the creature's difficulty, 30 when the species gives none */
export const bardDiff = (d: { diff?: number }) => d.diff || 30;
/* the window of one bardic check: the hardest creature's difficulty ±25, or 0-100 for an empty field (Peacemaking only) */
export function bardWindow(SF: any, diffs: number[]): [number, number] {
  if (!diffs.length) return [0, 100];
  const w = SF.SK.bardWindow(Math.max(...diffs)); return [w[0], w[1]];
}
/* the skill's reach in metres (SK.BARD.range: 8 + skill/15 classic tiles, ×1.5) */
export const bardRange = (SF: any, skill: number) => SF.SK.BARD.range(skill);
/* the cool-downs of one character's songs (World clock seconds) */
export interface BardCd { play: number; peace: number; entice: number; provoke: number; discord: number; busy: number }
export const freshCd = (): BardCd => ({ play: -1e9, peace: -1e9, entice: -1e9, provoke: -1e9, discord: -1e9, busy: -1e9 });
export const DISPLAY: Record<BardOp, string> = { play: 'Musicianship', peace: 'Peacemaking', entice: 'Enticement', provoke: 'Provocation', discord: 'Discordance' };
/* SBX-15: a species row as its blows read it under Discordance (SK.discordStats: attack, defence, armour, damage range) */
export function discordSpecies<T extends { atk?: number; def?: number; ar?: number; armor?: number; dmg?: number[] }>(SF: any, d: T, pct: number): T {
  const ar = d.ar !== undefined ? d.ar : Math.round((d.armor || 0) * .4);   // combat.ts monT2A
  return Object.assign({}, d, SF.SK.discordStats(d, pct, ar));
}
