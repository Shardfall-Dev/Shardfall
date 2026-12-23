/* The trees-v1 species: an ez-tree preset, a seed and what we change. Shape only: no texture of the tool's is used.
   radius[0] is the trunk; radius[1] is a branch as a share of the trunk, so a thicker trunk needs a smaller radius[1]. */
const oak = { branch: { radius: { 0: 3.1, 1: .5 }, taper: { 0: .5 } } };
const ash = { branch: { radius: { 0: 2.9, 1: .5 }, start: { 1: .34 } } };
const aspen = { branch: { radius: { 0: 1.0 } } };
export const SPECIES = {
  tree_nspruce_a: { preset: 'pine_medium', seed: 11 },
  tree_nspruce_b: { preset: 'pine_medium', seed: 47 },
  tree_nspruce_c: { preset: 'pine_large', seed: 5 },
  tree_nspruce_d: { preset: 'pine_medium', seed: 128, set: { branch: { length: { 1: 17 }, angle: { 1: 118 }, start: { 1: .16 } } } },   // slim, branches hanging
  tree_nspruce_e: { preset: 'pine_medium', seed: 73, set: { branch: { length: { 1: 27 }, children: { 0: 70 }, start: { 1: .1 } } } },      // young and broad, green to the ground
  tree_noak_a: { preset: 'oak_medium', seed: 21, set: oak },
  tree_noak_b: { preset: 'oak_medium', seed: 88, set: oak },
  tree_noak_c: { preset: 'oak_medium', seed: 402, set: { branch: { radius: { 0: 3.4, 1: .5 }, taper: { 0: .5 }, length: { 1: 14 } } } },
  tree_nash_a: { preset: 'ash_medium', seed: 9, set: ash },
  tree_nash_b: { preset: 'ash_medium', seed: 314, set: ash },
  tree_naspen_a: { preset: 'aspen_medium', seed: 33, set: aspen },
  tree_naspen_b: { preset: 'aspen_medium', seed: 57, set: aspen },
  tree_naspen_c: { preset: 'aspen_medium', seed: 210, set: aspen },
  tree_nbog_a: { preset: 'ash_medium', seed: 71, set: { branch: { radius: { 0: 2.4, 1: .5 }, gnarliness: { 0: .09, 1: .3 }, start: { 1: .4 } }, leaves: { count: 9 } } },
  tree_nbog_b: { preset: 'oak_medium', seed: 133, set: { branch: { radius: { 0: 2.6, 1: .5 }, gnarliness: { 0: .12, 1: .2 } }, leaves: { count: 9 } } },
  tree_nwillow_a: { preset: 'oak_medium', seed: 19, set: { branch: { radius: { 0: 3.4, 1: .5 }, taper: { 0: .5 }, length: { 1: 15, 2: 13, 3: 17 }, sections: { 3: 7 }, force: { strength: -.075 } }, leaves: { count: 30, size: 2.4 } } },
  tree_ndead_a: { preset: 'oak_medium', seed: 61, bare: true, set: { branch: { radius: { 0: 2.6, 1: .55 } } } },
  tree_ndead_b: { preset: 'ash_medium', seed: 205, bare: true, set: { branch: { radius: { 0: 2.2, 1: .55 }, gnarliness: { 0: .1, 1: .3 } } } }
};
