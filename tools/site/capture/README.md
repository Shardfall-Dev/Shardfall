# Website screenshot harness (task S4-2)

Genuine game footage for the official Anniabreen Online website: every image is a real frame of the built game, staged only through the
same `__SF` hooks the browser suites use. No brand text is drawn by the canvas; the browser bar and the build file name are never in frame.
Built on `tools/trailer/lib/capture.js` (virtual clock, HUD hide, `Cap`), so a shot is a recipe, not a lucky moment.

```sh
export NODE_PATH=$(npm root -g)                       # playwright; Chromium at /opt/pw-browsers/chromium (or CHROME=...)
./build.sh <current>                                  # the newest Shardfall_vX.Y.html in the repo root is filmed
node tools/site/capture/shoot.js --out /tmp/site-shots [--only id,id] [--list] [--preset qhd]
python3 tools/site/capture/finalize.py --src /tmp/site-shots --originals /mnt/project-files/website/shots
node tools/site/capture/atlas_data.js /tmp/atlas && python3 tools/site/atlas.py --data /tmp/atlas
```

- `shots.json`: one recipe per shot (`at`, `hour`, `zoom`, `hero` template and name, `loadout`, `spawn`, `war`, `hud`, `pre`/`post`/`post2` staging
  expressions, `settle`/`after`/`frames` virtual steps, `crop` for sprite figures, `alias` for an id that reuses another shot, `status`
  `retake`/`pending` for shots not captured, with the reason in `note`). `shoot.js` writes `shots/<id>.png` (2560x1440 originals, never deployed) and `records.json`.
- `loadouts/*.json`: the gear sets (trailer loadout format: real `SF.ITEMS` ids, `material`, hex `dye`, staged `stats.str` so heavy plate can be worn). Every hero shot wears one: iron, golden and mithril plate, bronze ringmail, iron chain with a tabard, studded, leather, bone, shadow-iron chain (the outlaw), dyed robes. Dyes must be hex strings; leather and cloaks take no dye in the renderer, so leather sets differ by cut and weapon, not colour.
- Presets: `qhd` 2562x1440 (the default; 2 px cropped), `deck` 1280x800 (Steam Deck screen), `phone3` 844x390 at device scale 3 (landscape phone, touch controls).
- `finalize.py`: WebP 1600/800/400 (figures 480/240) into `site/media/shots/`, merges the records into `site/content/screenshots.json`
  (id, file, title, place, caption, chapter, build, commit, captured_utc, method, staged, staging_note, hud, label, sizes, w, h),
  copies the originals to the project files and writes `STATUS.json` (what was not captured and why).
- Re-shooting on a later build is the same two commands. `staged: true` shots say how they were staged; the site caption must say
  "Staged in a test build" for combat set-pieces and bosses.
- `atlas_data.js` + `../atlas.py`: the world map from the game's own map image, turned 45 degrees (north up-right), sealed pockets painted out,
  the training island hidden unless `--with-quay`, lettering and cartouche layered on top, `atlas-hotspots.json` for the clickable page.
  No geography is invented or moved.

## Round 2 (v0.311): the shots that waited

- `combat-mage-cast`, `combat-archery`: retaken on v0.311 (the new spell effects and bow draw). Staging that matters: the spell must be in the
  spellbook with its reagents, the release must target the spawned creature (`window.__sp[0]`), and `waitFor` holds until the spell is prepared.
- `house-furnished`: `stage/house.js` (a `postFile` page expression) buys nothing and spends nothing: it grants a deed and furniture, then raises
  the house with the game's own housing code (`hoPlace`, `hoDown`), as `tests/housing-smoke/furniture.py` does.
- `law-red-encounter`, `banner-war-standard`: `online_shots.py`, two real accounts on the docker stack (`tools/trailer/online/srv.sh up`; it needs
  `dockerd &` first and `npm ci`). Staged and recorded as such: Greenhand ended in the database, five murder counts written to the character row,
  start positions written before entry; both banner characters really swore at their stones (the Pact one then waits out the 5-minute linger).
  Online characters wear the starter kit and the server clock sets the hour (these were shot at night).
- Gardens: the Gazebo and Lyre gardens are in the v0.310 train; none is in frame.
