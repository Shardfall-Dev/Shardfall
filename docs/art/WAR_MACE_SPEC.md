# War mace and paperdoll look: design spec

Owner request, 2026-11-28: the war mace is the owner's favourite weapon from classic-era sandbox MMOs and "has to be 100% like this".
The owner shared reference pictures. They are someone else's copyrighted art, so they stay out of this repo. They live only in
the project's private files. This spec describes the look in words and numbers, and our own model and renders are built
from it.

## War mace

The model is built by `tools/art-pipeline/blender/build_war_mace.py`, which outputs
`assets/art/blender/war-mace/v1.0.0/war_mace.glb`. It costs 0 Ludo credits.

| Part (bottom to top) | Shape | Colour | Size |
|---|---|---|---|
| Pommel | heavy banded cylinder, a steel cap below and a steel band around it | dark iron, steel bands | 0.07 m tall, radius 3.4 cm |
| Lower collar | short steel ring | steel | 2.6 cm |
| Grip | straight shaft wrapped in yellow cord, with raised bands every ~5 cm | yellow-ochre (#b8942e) | 0.29 m, radius 1.8 cm |
| Upper collar | four stacked steel rings, alternating wide and narrow | steel | 7.6 cm |
| Head | squat cylinder with bevelled caps and four thick flanges standing out on the diagonals | dark iron (#3d3e42) | 0.175 m tall, radius 6.8 cm, flanges to 11 cm |
| Side spikes | one cone out of each flange, horizontal | bright steel | 7.5 cm long |
| Top spike | tall cone on a small steel base | bright steel | 0.18 m |

- Overall length is 0.86 m, about half the body height, so the mace reads big in the hand.
- The hand closes at 0.26 m from the bottom, which is the middle of the yellow grip.
- For recolouring, the metal is mask R and takes the item's metal material. The yellow wrap is mask B (fixed paint), so a
  dyed or material-tinted mace keeps its yellow grip.

### In the game (v0.91)

- Backpack, Character slots, shops and tooltips: `assets/backpack-icons/v1.0.2/icons_64/warmace.png`, rendered from the GLB above with
  `tools/art-pipeline/icons/` (three.js in headless Chromium, head to the upper right, lit from the upper left; 0 credits).
- 3D player: the `war_mace` weapon sheets of `assets/art/blender/hero3d/v1.0.0/` (idle, walk, run, war idle, war walk, Bash1h).
- Paper doll ("New art") and older sprite rig: the `warmace` geometry in `src/human-rig.js`.
- Still to do: the standing pose holds the mace hanging low; the target below is upright at shoulder height. That needs the
  `aim` of the war mace's `ludo_items` entry changed and the war mace sheets re-rendered on the owner's PC.

### How it is held (target poses)

1. **Standing (peace).** The arm hangs relaxed at the side, the elbow slightly bent, and the hand makes a closed fist around the grip.
   The mace stands upright with the head at about shoulder height, tilted a little forward and out from the body.
2. **Combat stance (war mode).** The knees are bent and the weight is low. The mace is raised in front of the body with the head up
   at head height, and the off hand is a fist held low.
3. **Swing.** An overhead one-handed bash. The mace goes back over the shoulder, then comes forward and down, and the body
   twists into the blow.

These need weapon-holding animation clips with a gripping hand. The current Ludo clips have an open hand, a boxing guard
and a swinging walk. See the clip plan in [ARMOR_PRODUCTION_STAGE1.md](ARMOR_PRODUCTION_STAGE1.md#stage-1c-weapon-clips).
`make_armor_set.py` aims a held weapon with the `aim` field of its `ludo_items` entry (action, frame, world direction), so it
points the way the standing pose above shows.

## Paperdoll figure

- One full-body figure, front facing, standing in a relaxed contrapposto stance:
  - the weapon arm is bent, with the weapon held upright beside the body;
  - the off hand is a loose fist at the hip;
  - the feet are a shoulder width apart.
- The figure is painted and lit from the upper left, with soft shading in muted greys. The cloth is near white, the trousers
  dark grey and the boots almost black. The skin is a desaturated warm grey.
- The background is a flat dark warm grey. The figure fills about 85 % of the panel height.
- Equipment is drawn on the figure in the same pose and lighting, so it reads as one picture.
- It is rendered from the same 3D body and equipment layers as the world sprites, from the front camera, at paperdoll size, in a
  dedicated paperdoll pose. A paperdoll still needs one pose clip (see the clip plan).
