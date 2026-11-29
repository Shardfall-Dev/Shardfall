# Hare: deferred

Model and clips are bought (concept 0.5, model 5, idle/attack/hit 1.5) and saved in assets/art/ludo/hare/v1.0.0.
Not in QUEUE.txt: the hare sits upright, so quadruped_rig_map.py reads its ears as legs (6 legs) and the lateral walk
that quadruped_keys.py keys would not look like a hare. It needs a hop gait (front pair and hind pair in sync, body
rising, a bound), i.e. a "gait": "hop" mode in quadruped_keys.py, and hand-set legs:
LF bone_7,bone_8 paw bone_9 · RF bone_10,bone_11 paw bone_12 · LH bone_13,bone_14 paw bone_15 · RH bone_16,bone_17 paw bone_18,
head bone_2, spine bone_1, tail bone_19.
