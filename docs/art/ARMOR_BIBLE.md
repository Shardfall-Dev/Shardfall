# Shardfall armor bible v1.0

Status: **approved for planning** (2026-11-28). This is the art direction and production contract for every piece of clothing and armour worn by humans: the player and the human NPCs. It is documentation only. It changes no game code, item, stat or save, and no art was generated for it.

Companion documents:

- `docs/art/NPC_COSTUME_MATRIX.md`: which family each kind of NPC wears.
- `docs/art/NPC_LOOK_ASSIGNMENTS.md`: the default look of each NPC role, and the production order.

What it builds on (the repo wins where this file disagrees with it):

| Source | What it already decides |
|---|---|
| `src/equipment.js` (`SF.EQ`) | The 18 equipment slots, armour families, materials, item ids, `RENDER_LAYERS` draw order |
| `src/gear.js` (`SF.GEAR`) | Material channels, helmet occlusion (`HEAD_COVER`), robe and cloak occlusion, two-handed rule, NPC presets |
| `src/wardrobe.js` (`SF.WARDROBE`) | Cloth dyes, regional guard uniforms by rank, 34 civilian recipes, hostile presets, cosmetic overlays and props |
| `docs/equipment/RENDERING.md` | R/G/B masks with a luminance-preserving recolour, paper-doll anchors, world rig contract |
| `docs/handoffs/npc-costume-design-v1.md` | Art direction, regional palette, rank rules, civilian recipes |
| `tools/sprites3d/`, `tools/art-pipeline/` | 3D → layered sprite pipeline, Blender layers named after slots, masks from the `sf` material property |
| `docs/art/ART_PRODUCTION_STAGE1.md` | Ludo cannot render equipment as separate layers, so layering is done in Blender |

Project rules this follows: only player characters and human NPCs get layered armour; creatures use colour variants only. Players and human NPCs share the same male and female base models (`assets/art/ludo/hero-male/v1.0.0`, and the female base from Stage 2, same 52-joint skeleton).

---

## 1. Principles

1. **One master silhouette per family.** Each family gets one 3D master per slot, fitted to both bodies. Materials and colours come from recolour masks, not from new meshes.
2. **Three tiers of variation, cheapest first.**
   1. *Colour*: a recolour mask maps any metal, hide, wood or dye onto the piece at runtime. Free.
   2. *Surface pattern*: the same mesh with a different texture set (smooth leather, studded, ring-sewn, scale, bone). Cheap: one texture, no fitting.
   3. *Silhouette*: a new mesh. Expensive: fitting on two bodies, skinning, 8 directions × every animation. Only when the shape must read differently at game scale.
3. **Silhouette first, colour second.** Two roles that must be told apart (guard and bandit, mage and priest) differ in outline at 72 px, then in colour. Colour alone is never the only cue (colour-blind players, night tint, grayscale check).
4. **The paper doll and the world are one source.** Doll pieces are rendered from the same Blender master, textures and masks as the world layers. Nothing is painted separately for the doll.
5. **Grounded, not flashy.** Classic hand-painted medieval isometric RPG: realistic proportions, muted natural dyes, matte metal, top-left light, visible layering (shirt under mail under tabard). No glowing trim, no oversized pauldrons, no spikes on ordinary gear, no gold on common pieces, no anime proportions, no plastic gradients.
6. **Production efficiency over variety.** A new look is first built from existing masters, patterns, dyes and overlays. A new mesh needs a reason written in its manifest.

---

## 2. Scale and readability

The layered contract renders the figure about **72 px tall** in a 128×128 cell (feet at 64,106), rows S SW W NW N NE E SE (`tools/sprites3d/README.md`). The world rig contract is 112×100, feet at (56,86). Which one ships is still an open integration decision; the rules below hold for both.

| At 72 px | Rule |
|---|---|
| Head ≈ 9–10 px | A helmet must change the head outline (dome, brim, nasal, crest, flat top). A helmet that only changes colour does not read. |
| Torso ≈ 22 px | One dominant mass per figure: the chest piece or the outer layer. Trim reads at 1–2 px; anything thinner disappears. |
| Hem line | The strongest class cue. Hip (leather, ringmail, work clothes), mid-thigh (chain, gambeson), knee (tabard, surcoat), ankle (robe). Keep these four lengths distinct. |
| Shoulders | Plate pauldrons and mantles widen the shoulder line by 2–3 px. Nothing else should. |
| Heraldry | A device about 6×7 px on a tabard, 8×10 px on a shield face. Designed as a flat two-colour shape that still reads at that size. |
| Value | At least 25 % luminance difference between the outer layer and the layer under it, so layering shows in grayscale. |

---

## 3. Equipment slots and layers

### 3.1 Slots (game)

The art pipeline uses the game's own slot ids as layer ids (`EQ.SLOTS`, also the collection names in `tools/art-pipeline/configs/hero_male.json`). No other slot names are used in art files.

| Slot id | Paper doll | World layer | Mesh kind | Notes |
|---|---|---|---|---|
| `shirt` | yes | yes | skinned | Under layer. Long sleeves; a rolled-sleeve shape key for work clothes. |
| `trousers` | yes | yes | skinned | Under layer. Tucked into boots. |
| `legs` | yes | yes | skinned (cloth, leather, mail), rigid parts (plate) | Leggings, chausses, cuisses and greaves. |
| `feet` | yes | yes | skinned | Shoes, boots. Drawn over trousers and soft leggings. |
| `chest` | yes | yes | skinned (soft), rigid (plate) | The family's main piece. |
| `neck` | yes | yes | rigid | Gorgets only. |
| `arms` | yes | yes | skinned (soft), rigid (plate) | Sleeves, vambraces, pauldrons. |
| `hands` | yes | yes | skinned | Gloves, gauntlets. One mesh for every soft glove. |
| `robe` | yes | yes | skinned with skirt bones | Covers chest armour and most of the legs (`GEAR.occlusion`). |
| `tunic` | yes | yes | skinned with skirt bones | Tabard and surcoat. Carries the heraldry decal. |
| `belt` | yes | yes | skinned | Belt, with an optional pouch overlay. |
| `head` | yes | yes | rigid | Helmets and caps. Hair and face rules in §3.4. |
| `cloak` | yes | yes | skinned with cape bones | Split into a far half (behind the body) and a near half. Hood up is a variant. |
| `weapon` | yes | yes | rigid, on the right hand bone | Main hand. |
| `shield` | yes | yes | rigid, on the left forearm | Off hand. Hidden under a two-handed weapon. |
| `ring`, `bracelet`, `necklace` | yes | **no** | doll only | Too small to read in the world. Never rendered in the 3D pass. |

### 3.2 Art-only layers (no game slot)

| Layer | Purpose | Source of truth |
|---|---|---|
| `body` | Base body, skin masked, underwear only, no hair | Ludo base models |
| `hair`, `beard` | Tintable hair and facial hair | `SF.CREATION` styles |
| `ov_apron`, `ov_vest`, `ov_skirt`, `ov_dress` | Civilian silhouette overlays | `SF.WARDROBE.OVERLAYS` |
| `ov_mantle`, `ov_sash`, `ov_pouch`, `ov_bracer` | Role overlays | same |
| `ov_hood`, `ov_hat` (straw hat, headscarf) | Head overlays, only when the head slot is empty | same |
| `ov_heraldry` | Regional device decal on tabard, shield and cloak back | same (`heraldry`) |
| `ov_trim`, `ov_crest` | Rank trim and officer crest | same |
| `ov_wear` | Dirt, patches and fading, on top of any cloth or leather | same |
| `prop` | Held work props (hammer, rod, book, staff) | `SF.WARDROBE.PROPS` |

Overlays never occupy a game slot and never give armour (the wardrobe's rule). They exist so one master can serve a clean noble and a dirty bandit.

### 3.3 Draw order

Back to front, following `EQ.RENDER_LAYERS` (`body, under, legs, feet, torso, arms, hands, outer, head, cloak, main, off`). Numbers leave gaps for inserts.

| z | Layers |
|---|---|
| −10 | cloak far half (when facing the viewer) |
| 0 | body |
| 10 | shirt |
| 20 | trousers |
| 25 | ov_skirt, ov_dress |
| 30 | legs |
| 40 | feet |
| 50 | chest |
| 55 | ov_vest |
| 60 | arms |
| 65 | ov_bracer |
| 70 | hands |
| 80 | robe |
| 90 | tunic |
| 92 | ov_heraldry (tabard) |
| 95 | ov_apron |
| 100 | belt |
| 102 | ov_sash, ov_pouch |
| 105 | ov_mantle, ov_trim |
| 110 | neck |
| 120 | hair |
| 125 | beard |
| 130 | head, ov_hood, ov_hat |
| 135 | ov_crest |
| 140 | cloak near half |
| 145 | ov_wear |
| 150 | weapon, prop |
| 160 | shield |

The near arm, its glove and the held item change sides with the facing. The Blender check (`layer_check.py`, PR #70) writes one order per direction (`z_by_dir`) and measures the wrong-layer-on-top rate; its order wins over this table where they differ.

**Two differences to reconcile in `tools/art-pipeline/configs/hero_male.json`:** it puts `robe` (z 5) under `chest` (z 6), but `SF.GEAR` and `RENDERING.md` draw the robe over torso armour; and it puts `feet` (z 1) under `trousers`, where `EQ.RENDER_LAYERS` puts feet above legs. This bible follows the game code.

### 3.4 Head and hair occlusion

Three classes, matching `GEAR.HEAD_COVER`:

| Class | Items | Hair | Face and beard |
|---|---|---|---|
| Open | cloth_cap, leather_cap, bascinet, open_helm, norse_helm | Trimmed: short hair shows at the nape and sides; long styles, buns and braids are cut | Visible |
| Hooded | chain_coif, ov_hood | Hidden | Visible |
| Closed | closed_helm, plate_helm, great_helm, bone_helm, dragon_helm | Hidden | Hidden |

Each hair style needs a `trim` variant (a cut-down mesh or a mask) for the open class.

### 3.5 Bodies

Every master is fitted to **both** the male and the female base. The female fit narrows shoulders and waist and shapes the chest; it never makes a piece more revealing or less protective. No piece is locked to one body. Plate gets a shaped breastplate on the female body, the same coverage. `ov_dress` and `ov_skirt` are civilian choices open to either body in data, used by the female body by default (as in `SF.WARDROBE.ROLES`).

---

## 4. Material families and recolour masks

### 4.1 Channels

Every piece ships a mask with the same layout as the existing pipeline (`RENDERING.md`, `sf_render.py`):

- **R = primary** material: the piece's own metal, hide, wood or dye.
- **G = secondary** material: studs, trim, a shield boss, a weapon grip.
- **B = fixed** paint: never recoloured (buckles, laces, gems, rope, straps of another material, heraldry backing).
- Unmasked (black) pixels: skin or empty.

Rules:

1. **Pure masks.** Every opaque pixel belongs to exactly one channel. Antialiased edges go to the channel with the larger share. In Blender this comes from the material custom property `sf` = `primary`, `secondary` or `fixed`.
2. **At most two recolourable channels per piece.** A third material is fixed paint.
3. **Paint in the reference material.** The recolour maps a material's colour onto the mean brightness of the channel and keeps the painted shading. Where the target is the reference material, the paint is kept exactly. So:
   - metal is painted as **iron**, a neutral grey steel;
   - leather as **regular hide** (`#9a6a40`);
   - cloth as **undyed linen** (`#c8bca0`, `GEAR.CLOTH_HEX`);
   - wood as **pine**.
4. **Masked areas stay low in saturation** (under about 15 %) with a full value range, roughly 15 % to 90 % luminance. Highlights are value, not hue.
5. **No baked dirt or wear on masters.** Weathering is the `ov_wear` overlay, so the same chest piece serves a captain and a deserter.
6. **Matte look.** Metal is matte with soft highlights (`"look": {"matte": true}`), and layered renders use shadowless or very soft lighting: shadows that pieces cast on each other exist only in a combined render (PR #70 measured about 11 % of pixels).

### 4.2 Material families

Colours always come from the live game tables, never from a palette baked into art.

| Family | Values | Colour source | Used by |
|---|---|---|---|
| Metal | iron, dull copper, shadow iron, copper, bronze, golden, agapite, verite, valorite, mithril | `SF.METAL[m].col` through `EQ.matColor` | ringmail, chain, plate, helmets, metal shields, studs, weapon heads |
| Hide | regular, thick, wolf, spined, horned, troll, barbed, dragon | `EQ.HIDES[m].col` | leather, studded, boots, shoes, belts, gloves |
| Wood | pine and the other `SF.WOOD` woods | `SF.WOOD[m].col` | shafts, grips, wooden shields, bows |
| Cloth dye | about 50 muted dyes | `SF.WARDROBE.DYES`; player clothing and cloak colours from `SF.CREATION` | shirts, trousers, robes, tabards, cloaks, caps, overlays |
| Fixed | cloth, bone, dragon scale | `EQ.FIXED[m].col` | bone armour, dragon armour |

Two rules carry over from the wardrobe and stay:

- **NPC metal is iron by default.** Rank and wealth show through silhouette, coverage, trim and cloth, never by implying a rare metal. A rare metal on an NPC must come from a real item.
- **Dye is cloth only.** A silver-grey dye never makes a piece look like silver metal; heraldry and trim are cloth.

### 4.3 Channel table per family

| Family | R (primary) | G (secondary) | B (fixed) |
|---|---|---|---|
| Common and work clothes | dye | trim and lining (reserved, see note) | buttons, laces, stitching |
| Robe, surcoat, tabard | dye | trim (reserved) | cord belt, clasp |
| Cloak | cloak dye | hood lining (reserved) | clasp |
| Gambeson (padded) | dye (quilted linen) | none | laces, edge binding |
| Leather | hide | none | buckles, laces |
| Studded leather | hide | stud metal (`it.sec`) | buckles |
| Ringmail | metal (rings) | none | leather backing and edging |
| Chainmail | metal | none | arming-coat hem and collar |
| Scale / lamellar | the scale material (fixed for bone and dragon) | none, or metal rivets for iron scale | lacing, leather backing |
| Plate | metal | none (reserved for brass edging) | straps, rivets, padding |
| Helmets | metal | none | padding, chin strap |
| Shields | body: wood or metal | boss and rim metal | grip, straps; heraldry is a decal layer |
| Weapons | head or blade metal | grip or shaft wood | wraps, gems |
| Gloves, boots, belts | hide | metal fittings | laces |

Note: on cloth pieces `SF.GEAR` uses one cloth colour today, so G pixels on cloth keep their paint until a second cloth dye is supported. Paint them in a neutral darker linen, so they look right either way.

---

## 5. The master kit

The smallest set of meshes that covers every family below. "Pattern" means a texture set on an existing mesh.

| Master | Slots | Kind | Serves |
|---|---|---|---|
| **M01 Shirt** | shirt | skinned | common and work clothes, the layer under every armour |
| **M02 Trousers** | trousers | skinned | every outfit |
| **M03 Shoes / M04 Boots** | feet | skinned | every outfit (boots for workers, soldiers, travellers) |
| **M05 Soft glove** | hands | skinned | cloth, leather, studded, ringmail, bone patterns |
| **M06 Cap** | head | rigid | cloth cap and leather cap |
| **M07 Belt** | belt | skinned | every outfit; pouch overlay |
| **M08 Robe** | robe | skinned + skirt bones | common robe, mage, priest, scholar, healer, noble coat, cultist |
| **M09 Surcoat** | tunic | skinned + skirt bones | guard tabard, officer and noble surcoat |
| **M10 Cloak** | cloak | skinned + cape bones | travel cloak, ranger, noble, captain; hood-up variant |
| **M11 Gambeson** | chest, arms | skinned | padded armour; its hem shows under mail |
| **M12 Fitted leather** | chest, arms, legs, neck | skinned | leather; studded and ringmail as patterns |
| **M13 Mail** | chest (hauberk with sleeves), legs, head (coif) | skinned | chainmail |
| **M14 Scale** | chest, arms, legs, hands, head | skinned + rigid plates | bone and dragon now; iron scale later |
| **M15 Plate** | chest, arms, hands, legs, neck | rigid on bones | plate |
| **M16 Helmets** | head | rigid | bascinet, open helm, norse helm, closed helm, plate helm, great helm |
| **M17 Shields** | shield | rigid | buckler, wooden, metal, kite, heater |
| **Overlays** | none | skinned or rigid | apron, vest, skirt, dress, mantle, sash, hood, straw hat, headscarf, bracer, pouch |

That is 17 master groups (about 40 meshes counting each slot piece, before weapons and overlays) for every item that exists in the game today, plus the two proposed families.

---

## 6. Families

Each family lists: silhouette, materials, tone, usage, compatible helmets and weapons. The masters are those in §5. "Game items" are the ids in `src/equipment.js`.

### 6.1 Civilian

#### Common clothes
- **Silhouette:** loose hip-length shirt with long sleeves, straight trousers, low shoes, belt. Soft, slightly baggy, no stiff shapes.
- **Masters:** M01, M02, M03, M07. Female option: `ov_skirt` or `ov_dress` instead of visible trousers.
- **Materials:** linen and wool, dyed (R). Undyed linen for the poorest.
- **Tone:** village everyday wear. Two dyes and one accent at most.
- **Usage:** every new player character (shirt, trousers, shoes), villagers, townsfolk off duty, prisoners, beggars (with `ov_wear`).
- **Game items:** shirt, trousers, shoes, belt.
- **Helmets:** none, cloth cap, straw hat or headscarf overlay.
- **Weapons:** unarmed, knife, dagger; work tools.

#### Work clothes
- **Silhouette:** common clothes with **rolled sleeves** (shape key on M01), boots, a vest or a short tunic, a cap. Sturdier and darker than common clothes.
- **Masters:** M01 (rolled), M02, M04, M06, M07, `ov_vest`, `ov_wear`.
- **Materials:** coarse wool, canvas (dye, earthy range), hide boots and belt.
- **Tone:** labour: miners, woodcutters, dockworkers, farmers, stablehands.
- **Game items:** shirt, trousers, boots, belt, cloth cap.
- **Helmets:** cloth cap, leather cap (miners), straw hat.
- **Weapons:** pickaxe, hatchet, knife, as props or real tools.

#### Robe
- **Silhouette:** ankle-length, wide sleeves, a slight A-line from the hips. The ankle hem is the robe's signature; nothing else is that long.
- **Master:** M08. Variants come from overlays and colour only.
- **Materials:** wool, linen, finer cloth for wealth (dye; trim in G when supported).
- **Tone:** sober, scholarly, devotional.
- **Usage:** healers, scholars, students, reagent vendors, bankers. The base for mage robes, priest vestments and the noble coat.
- **Game items:** robe.
- **Helmets:** none, `ov_hood`. Metal helmets with a robe are wrong for civilians.
- **Weapons:** staff (prop), book (prop), dagger.

#### Apron / craftsman outfit
- **Silhouette:** work clothes plus a **long apron** (chest to knee, smiths, tanners, tailors, cooks) or a **short apron** (waist to mid-thigh, tinkers, fishmongers, innkeepers, woodworkers). One apron mesh with two lengths.
- **Masters:** work clothes + `ov_apron`, M05 gloves for smiths and tanners.
- **Materials:** thick leather apron (hide, fixed brown for now) or canvas (dye accent).
- **Tone:** the busy town. The apron shows only while working (`workOnly` in the wardrobe).
- **Game items:** shirt, trousers, boots, leather gloves, belt; apron is a cosmetic overlay.
- **Helmets:** none, cloth cap, headscarf.
- **Weapons:** smith hammer, tongs, knife, saw (props).

#### Travel cloak
- **Silhouette:** knee-to-calf cloak over any outfit, hood down by default, hood up in rain or for rogues. From the front it hangs behind the shoulders; from the back it is the main mass.
- **Master:** M10, plus the hood-up variant.
- **Materials:** heavy wool (cloak dye), clasp fixed.
- **Tone:** the road: travellers, traders, rangers, adventurers, beggars.
- **Game items:** cloak.
- **Helmets:** any open helmet; hood up hides hair.
- **Weapons:** any.

### 6.2 Combat

#### Padded / gambeson *(proposed game family)*
- **Silhouette:** quilted coat to **mid-thigh**, vertical quilting lines, high collar, slightly puffed. Arms as quilted sleeves.
- **Master:** M11. Also drawn as the hem and collar under ringmail and chain (B channel of those pieces), so the mesh is needed anyway.
- **Materials:** quilted linen (dye: undyed, faded red, ochre, dusty blue), laces fixed.
- **Tone:** the cheapest soldier's armour: militia, recruits, poor mercenaries, crossbowmen.
- **Game items:** **none yet.** Proposed `padded_tunic` (chest) and `padded_sleeves` (arms) in the cloth family with AR between cloth and leather, repaired by tailoring. Adding them is a separate gameplay PR. Until then militia wear leather (see the costume matrix).
- **Helmets:** cloth cap, leather cap, bascinet, open helm.
- **Weapons:** spear, glaive or crossbow (two-handed, no shield), or a mace with a wooden shield.

#### Leather
- **Silhouette:** fitted jerkin to the **hip**, separate sleeves, leggings, gorget; close to the body, clean edges, laced sides.
- **Master:** M12 (chest, arms, legs, neck), M05 gloves, M06 cap.
- **Materials:** hide (R), all eight hides recolour it; buckles and laces fixed.
- **Tone:** hunters, scouts, thieves, outlaws, light players.
- **Game items:** leather_cap, leather_gorget, leather_tunic, leather_sleeves, leather_gloves, leather_leggings.
- **Helmets:** leather cap, hood, bascinet.
- **Weapons:** bow, crossbow, dagger, kryss, sword, knife; buckler.

#### Studded leather
- **Silhouette:** identical to leather. The studs add a dotted texture that reads as a speckle at game scale.
- **Master:** M12 with the **studded pattern**. No new mesh.
- **Materials:** hide (R) + stud metal (G, `it.sec`).
- **Tone:** the professional light fighter: veteran scouts, Brackenwold guards, bandit veterans, trainers.
- **Game items:** studded_gorget, studded_tunic, studded_sleeves, studded_gloves, studded_leggings.
- **Helmets:** leather cap, bascinet, open helm.
- **Weapons:** as leather, plus mace and war axe.

#### Ringmail
- **Silhouette:** the leather cut (hip length) with **rings sewn on in rows**: a coarse, horizontal banded texture and leather edging. Reads as "leather with metal", between studded and chain.
- **Master:** M12 with the **ring pattern**. No new mesh.
- **Materials:** metal (R), leather backing and edging fixed (B).
- **Tone:** affordable metal: recruits, Saltmarsh guards, marauders, mercenaries.
- **Game items:** ringmail_tunic, ringmail_sleeves, ringmail_gloves, ringmail_leggings.
- **Helmets:** bascinet, open helm, norse helm, cloth cap (recruits).
- **Weapons:** spear, sword, mace, war axe; wooden or metal shield.

#### Chainmail
- **Silhouette:** a long-sleeved hauberk to **mid-thigh**, split skirt, coif over the head and shoulders, chausses. The gambeson hem shows below. Heavier and longer than ringmail, softer outline than plate.
- **Master:** M13 (chest with sleeves, legs, coif).
- **Materials:** metal (R) as fine mail; arming-coat hem and collar fixed (B).
- **Tone:** the standard soldier and town guard.
- **Game items:** chain_coif, chain_tunic, chain_leggings. There is no chain sleeves item; the hauberk carries its own sleeves and any `arms` piece draws over them.
- **Helmets:** coif, bascinet, open helm, norse helm, closed helm.
- **Weapons:** sword, mace, spear, glaive, war axe; any shield.

#### Scale / lamellar *(proposed game family for iron; existing for bone and dragon)*
- **Silhouette:** a coat to **mid-thigh** covered in overlapping small plates, a slightly flared skirt, short shoulder guards. Reads as a coarse, downward-pointing texture, rougher than mail.
- **Master:** M14, shared by three patterns:
  - **bone**: lashed bone plates, fixed bone colour (`EQ.FIXED.bone`), primitive and monster-derived;
  - **dragon scale**: fine overlapping scales, fixed dragon red, rare;
  - **iron scale** (future): metal (R), for foreign or elite soldiers.
- **Materials:** fixed for bone and dragon; metal for iron scale; lacing and backing fixed.
- **Tone:** bone: savage, necromantic, outlaw chiefs. Dragon: a rare trophy, never worn by ordinary NPCs. Iron scale: elite or foreign.
- **Game items:** bone_helm, bone_chest, bone_arms, bone_gloves, bone_legs; dragon_helm, dragon_chest, dragon_arms, dragon_gloves, dragon_legs. Iron scale: none yet, proposed `scale_tunic` in a later gameplay PR.
- **Helmets:** its own helm, norse helm, closed helm.
- **Weapons:** war axe, battle axe, spear, mace.

#### Plate
- **Silhouette:** rigid breastplate with a fauld over the hips, pauldrons that widen the shoulders by 2–3 px, vambraces, gauntlets, cuisses and greaves, gorget. The hard, faceted outline and bright highlights are its signature.
- **Master:** M15 (rigid pieces on bones, no bending).
- **Materials:** metal (R); straps and padding fixed (B); G reserved for brass edging on officer pieces.
- **Tone:** wealthy knights, captains, elite guards, high-level players. Restrained: no flutes, spikes or engraving at game scale.
- **Game items:** plate_gorget, plate_chest, plate_arms, plate_gauntlets, plate_leggings.
- **Helmets:** plate helm, closed helm, great helm, bascinet, open helm.
- **Weapons:** sword, mace, war hammer, battle axe, glaive; kite or heater shield.

### 6.3 Special

These are **combinations of the masters above** with overlays and colour rules, not new meshes.

#### Mage robes
- **Build:** M08 robe + `ov_mantle` (short shoulder cape), optional `ov_hood`, belt with pouch.
- **Silhouette cue:** the mantle widens the shoulders softly over an ankle hem.
- **Colours:** cool and deep: violet, indigo, muted blue, ash blue; stone or ivory trim. Never black (that is the cultist).
- **Usage:** mages, Moonglen casters, rogue mages (with `ov_wear`), player mages.
- **Helmets:** none or hood. **Weapons:** staff (prop) or none; dagger.

#### Priest / cult vestments
- **Build:** M08 robe + `ov_sash` worn as a stole (a vertical stripe down the front), cord belt; cultists add `ov_hood` up.
- **Silhouette cue:** the vertical stole for priests; the pointed hood for cultists.
- **Colours:** priests warm and light (ivory, oatmeal, ochre, brown); cultists soot black or plum with bone trim.
- **Usage:** priests, monks, healers of the temple; cultists and necromancers.
- **Helmets:** none, hood. **Weapons:** mace or staff for priests (prop), staff or dagger for cultists. Holy symbol prop.

#### Noble / officer surcoat
- **Build, noble:** M08 robe in the long-coat cut (same mesh, belted) + M10 cloak or `ov_mantle`, fine boots, `ov_trim`.
- **Build, officer:** any armour + M09 surcoat (knee-length, side slits) in the regional colour, `ov_trim`, `ov_crest` on the helm.
- **Silhouette cue:** knee hem (surcoat) or ankle hem plus cloak (noble).
- **Colours:** the richest dyes: wine, indigo, ivory; gold-brown accent as cloth only. Officers use the regional primary.
- **Usage:** nobles, officials, guild masters, guard sergeants and captains.
- **Helmets:** none (noble); closed or plate helm with crest (officer). **Weapons:** sword (both), none for officials.

#### Ranger / hunter outfit
- **Build:** M12 leather (or studded) chest and leggings over shirt and trousers, boots, `ov_bracer`, M10 cloak (often hood up outdoors), belt with pouch; quiver overlay when its art exists.
- **Silhouette cue:** the cloak over a slim leather body, the bow.
- **Colours:** forest green, moss, tan, dark brown; regular or wolf hide.
- **Usage:** rangers, hunters, Brackenwold scouts, bandit archers (worn, with `ov_wear`).
- **Helmets:** hood, leather cap. **Weapons:** shortbow, crossbow, knife, dagger, sword.

#### Bandit mixed set
- **Build:** a **rule**, not a mesh: mix pieces of two adjacent families on one figure (for example leather chest with ringmail sleeves, or a chain tunic with leather leggings), add `ov_wear`, `ov_headscarf` or `ov_hood`, and drop one piece (bare arms, no helmet).
- **Rules:**
  1. Never a full matching set. At least one slot from a different family or missing.
  2. Never plate chest on an ordinary bandit; a single plate arm is allowed for veterans.
  3. Faded, dirty dyes (brown, charcoal, faded red, dirt); one scarlet or rust accent scrap.
  4. Metal is iron (rusty look comes from `ov_wear`, not from a rust material).
  5. No heraldry, or heraldry removed (deserters).
- **Usage:** road bandits, highwaymen, marauders, bandit chiefs, smugglers, deserters.
- **Helmets:** none, headscarf, hood, leather cap, norse helm for chiefs. **Weapons:** sword, dagger, war axe, mace, spear, shortbow; wooden shield or buckler.

---

## 7. Helmets

| Helmet | Class | Silhouette at game scale | Families it suits |
|---|---|---|---|
| cloth_cap | open | soft round cap, no brim | civilian, militia, recruits |
| leather_cap | open | close cap with ear flaps | leather, studded, workers |
| chain_coif | hooded | rounded hood that runs into the shoulders | chain, ringmail |
| bascinet | open | tall rounded dome, a slight point | ringmail, chain, studded |
| open_helm | open | rounded skullcap with a nasal | chain, plate, ringmail |
| norse_helm | open | conical helm with nasal and cheek guards | ringmail, chain, scale, bandit chiefs |
| closed_helm | closed | rounded helm with a face guard and eye slit | chain, plate, elite guards |
| plate_helm | closed | armet-style helm with a visor, smooth | plate, captains |
| great_helm | closed | flat-topped cylinder; the bulkiest head | plate, knights; rare |
| bone_helm | closed | skull-like, horned crown | bone |
| dragon_helm | closed | scaled, crested | dragon |

Helmet hierarchy for NPCs, lowest to highest: none → cloth cap → leather cap → coif → bascinet / open helm → norse helm → closed helm → plate helm → great helm.

**Remodel (owner request 2026-12-02: the Ludo helmets read as "a pot with no holes to look through").** Every metal helmet above, plus bone_helm and dragon_helm, is a Blender shell built from the rig (`tools/art-pipeline/blender/helm_shapes.py`, no Ludo): it must read as a classic medieval helm at 72 px. Open helmets leave the face visible (open helm: brow band and nasal; norse helm: conical with a spectacle guard; bascinet: tall pointed skull, open face, mail aventail). Closed helmets cover the face and show a dark eye slit (closed helm: face guard, one slit under a brow plate, breaths; plate helm and great helm: flat-topped great helm with two slits split by a cross and vertical breaths; bone and dragon helm: a skull with dark sockets and horns, the dragon with a crest). Item ids and the `helmets` table keys stay as they were (great_helm still draws the plate_helm sheets). Bone and dragon armour are per-piece sets of their own (`make_scale_set.py`): ivory bone plates lashed over leather, and the same geometry in red scale for dragon until dragon gets its own art.

**No hair under helmets on NPCs (2026-12-03).** NPCs wear whole-outfit sheets whose head carries the Ludo figure's painted hair. Each set (common, work, leather, chain, plate, tabard, cloak) is also rendered as `outfit_<set>_helmed`: `tools/art-pipeline/blender/strip_hair.py` deletes the hair faces of the outfit's head piece and keeps the face. Hair and face share one mesh and one texture, so the split is by texture colour (a two-colour k-means per head, seeded from the cheeks and the crown, smoothed over neighbouring faces) plus position (everything in front of the head's centre and below the brow stays: eyes, brows, beard). One variant serves open and closed helms alike: a closed helm covers the face. `src/npc3d.js` picks it whenever an NPC wears a helmet with a model; players stack per-piece sheets and hide hair in `src/game.js` (`h3HairMode`).

## 8. Shields and weapons

**Shields** (M17; R = body, G = boss and rim, heraldry decal on the face): buckler (small round, fist-held), wooden_shield (round planks), metal_shield (round metal), kite_shield (long, rounded top), heater_shield (flat-topped heater, the heraldic shield). Hierarchy: buckler → wooden → metal → kite → heater.

**Weapons** are the 16 `SF.WEAPONS` ids with the attack animations of `GEAR.WEAPON_RIG`. Two-handed weapons (`SF.WEAPONS[id].two`: glaive, battle axe, hatchet, war hammer, spear, bows, crossbows; plus the staff prop) hide the off hand, so they never pair with a shield. Work tools (hatchet, pickaxe, knife) are weapons when real items and props when cosmetic.

| Family | Typical main hand | Typical off hand |
|---|---|---|
| Civilian | none, knife, work prop | none, prop |
| Gambeson | spear, glaive, crossbow (two-handed); mace | none with two-handed; wooden shield with mace |
| Leather / studded | shortbow (two-handed), dagger, kryss, sword | buckler with one-handed |
| Ringmail | spear, sword, mace | wooden or metal shield |
| Chain | sword, mace, spear, glaive | metal, kite or heater shield |
| Scale | war axe, battle axe, spear | metal shield |
| Plate | sword, mace, war hammer, battle axe | kite or heater shield |
| Robes | staff (prop), dagger | book (prop) |

## 9. Production rules

1. **Master first, both bodies.** A family is done when its neutral master is fitted to both bodies and passes `layer_check.py` in 8 directions on idle and walk.
2. **Neutral, then patterns.** Ship the reference-material version first (iron, regular hide, linen). Patterns (studded, ring, bone, scale) follow on the same mesh.
3. **Doll from the master.** Render doll pieces from the same master with the doll camera and anchors (`DOLL_PLACE`, `docs/handoffs/paperdoll-v1.md`). Never repaint.
4. **Naming.** Art files under `assets/art/` per `docs/art/`, versioned folders. Masters: `<family>_<slot>` (for example `leather_chest`, `plate_arms`, `robe_robe`); patterns: `<family>_<slot>__<pattern>` (`leather_chest__studded`). Game item ids map to a master plus a pattern in the pack manifest, not by file name.
5. **Manifest per piece:** master, pattern, slot, z, mask channels used, which bodies, which animations, and the reason if it is a new mesh.
6. **Ludo's part:** the base bodies, animation clips and rigid items (weapons, shields, helmets) can come from Ludo. Skinned clothing and armour, layer holdouts and masks come from Blender. Ludo generation always needs the owner's approval first.
7. **Acceptance per family:** reads at native size in every direction; layering visible in grayscale; same piece on doll and world; recolours through every material of its kind without banding; no hair or skin poking through on either body; corpse pose clean.
