/* A town cemetery's first loot, online (game.js killMon -> src/cemeteries.js cemLoot): a creature of a cemetery spawner leaves its
   own table plus these extra chances; a lich always leaves one enchanted weapon. The table mirrors CEM_LOOT in src/cemeteries.js
   (tests/server/unit/cemetery-loot.test.ts fails if the two drift). [item, chance, min, max] */
import { lootItem } from './items';

export const CEM_LOOT: Record<string, [string, number, number?, number?][]> = {
  skeleton: [['bone_helm', .04], ['bone_gloves', .04], ['bone_arms', .03], ['bone_legs', .03], ['dagger', .03], ['club', .03], ['garlic', .25, 1, 2], ['bandage', .2, 1, 3]],
  zombie: [['bandage', .25, 1, 3], ['garlic', .25, 1, 2], ['club', .04], ['knife', .04]],
  ghoul: [['bandage', .3, 1, 4], ['nightshade', .3, 1, 2], ['bone_gloves', .05], ['mace', .04]],
  skeletal_knight: [['bone_chest', .12], ['bone_legs', .15], ['bone_arms', .15], ['bone_helm', .15], ['broadsword', .1], ['mace', .1], ['bandage', .4, 2, 5]],
  lich: [['black_pearl', .8, 2, 5], ['nightshade', .8, 2, 5], ['garlic', .8, 2, 5], ['bone_chest', .3]],
};

/* the extra items for one kill of `type` (cemeteries only: the caller checks the spawner's region) */
export function cemeteryLoot(SF: any, type: string, rng: () => number): any[] {
  const L = CEM_LOOT[type]; if (!L) return [];
  const rnd = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1)), out: any[] = [];
  for (const [id, ch, a, b] of L) if (SF.ITEMS[id] && rng() < ch) out.push(lootItem(SF, id, a ? rnd(a, b as number) : 1, a ? 100 : rnd(45, 85)));
  if (type === 'lich') { const w = lootItem(SF, rng() < .5 ? 'broadsword' : 'mace', 1, rnd(70, 100)); SF.MAGIC_LOOT.enchant(w, 3, rng); out.push(w); }
  return out;
}
