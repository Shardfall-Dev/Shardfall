# Paperdoll v2 (classic doll pose)

Plan: https://claude.ai/artifact/V8W9ag7jvhKNc7VDdwgNxf. One shared doll pose per body (DollPose: arms angled out, forearms
bent, fists at hip height), every wearable rendered as its own layer for that pose from the HERO3D Blender models on the owner's PC.
Look (owner, 2026-12-18): hybrid. The two bare bodies are painted once in Ludo; item layers get a painterly pass in the pack step.

`source/`:
- `<m|f>-body-3d.png`: the bare body in DollPose (900 x 1260, Cycles), underclothes and bare feet, as rendered on the PC.
- `<m|f>-body-mask.png`: its silhouette (white), the mask for the paint pass.
- `<m|f>-body-painted.webp`: the painted body. Its alpha is the 3D render's own, so every layer lines up exactly.

## Ludo ledger

| Date | Tool | Credits | Notes |
|---|---|---|---|
| 2026-12-18 | `editImage`, masked to the silhouette, reference `creation/paperdoll-v1/source/<b>-base.webp`, n=4 per body | 4 | "hand-painted" prompt: still glossy, not used |
| 2026-12-18 | the same, "traditional oil painting, matte skin, softened anatomy" prompt, n=4 per body | 4 | picks: male job 7549b938 result 3, female job e814642c result 4 |
