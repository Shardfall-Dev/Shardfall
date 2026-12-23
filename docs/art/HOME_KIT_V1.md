# Home kit (home-v1): furnished homes, inns, shops and halls

Asmax approved the look on 2026-12-23. The layout is `src/homefurnish.js` (`homeFurnish`, the last step of the world's building), the pictures are the kit `home-v1`.

- **Pictures only.** Nothing placed here has a collider and no tile changes, so paths, saves, the server's map and the player's own houses stay as they were. Inn seats (`ANN.seatMap`) and upstairs beds keep their places; only the picture changes.
- **Houses differ.** `hmfTier` sorts them by size and place: poor (today's furniture plus a few plain things), plain (one new bed beside the old one, a bare table, one big piece), rich (new beds, a laid table on a rug, bookcase, cabinet, candles). The layout follows from the building's position, so it is the same in every game. L wings are a second bedroom.
- **Shops, workshops, temples, castle:** `hmfTrade` gives each room a trade, `HOMEF_TRADE` says what the trade gets: which of today's pieces are drawn anew, what stands by the walls and in the corners, what lies on the counter and hangs on the walls, the carpet and the lights. Forges, anvils, vats, stalls, armour stands, thrones and the decoration kit's pieces stay. Keepers outside Abeerdoom are kept clear by `HOMEF_KEEPERS`; the test names any that is missing.
- **Kept clear:** every doorway two tiles deep, the stair and its foot, the decoration kit's own pieces, the bar.
- **Switch:** `?homes=old` leaves every room as it was. **Test:** `tests/world-smoke/homes.py` compares the two worlds.

## Pictures

39 px a metre, the game camera and light of `tools/envkit/kit_blender.py`:

```
python tools/envkit/home_blender.py --out work/envkit/home-v1/raw --samples 48
python3 tools/envkit/kit_pack.py --kit home-v1 --raw work/envkit/home-v1/raw
```

The first needs a Python with `bpy` (or `blender -b -P tools/envkit/home_blender.py -- ...`); about 4 minutes on four cores without a graphics card. A piece's id ends in the wall it stands against (`_n`, `_w`), `hk_top_` pieces stand on a counter, a chair's in the way it faces, a table's or bench's in its axis. To add a piece, add its models to `assets/art/envkit/home-v1/models`, a line to `P` in the script and its floor size to `HOMEF_SIZE`.

## Source and licence

Models and textures: Fantasy Props MegaKit (standard, free) by Quaternius, https://quaternius.com, CC0 1.0 (public domain); `assets/art/envkit/home-v1/models/LICENSE.txt`. Textures reduced to 512 px. No Ludo credits.
