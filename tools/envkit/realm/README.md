# Realm kit (realm-v1): town props that were code-drawn boxes

Modelled with [prop-forge](https://github.com/ChaitanyaKis/prop-forge) (MIT), pinned at
`fda98ba5c6edbaf0b3f37ba8c03702f09c2db708`, cloned outside this repository. Photo textures are CC0 from Poly Haven
(list and sources in `textures.json`); they are build inputs kept in `work/`, not committed.

    python <prop-forge>/skills/prop-forge/scripts/fetch_cc0.py texture <id> --res 1k --out work/realm/textures
    PROP_FORGE=<prop-forge>/skills/prop-forge/scripts blender -b --factory-startup -P tools/envkit/realm/build.py
    blender -b --factory-startup -P tools/envkit/realm/render.py
    python tools/envkit/kit_pack.py --kit realm-v1 --raw work/realm/raw

Fire props are modelled cold: the flame is added by the effects layer.
