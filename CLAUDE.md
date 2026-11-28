# Shardfall

@AGENTS.md

The browser game is assembled from src/ using build.sh. Consult README.md for the current build and test entry points. Fetch the assigned feature branch before integrating new assets. The bestiary handoff lives at assets/bestiary/v1/README.md.

## Working rules

- The repo wins. If an old chat, ZIP or handoff conflicts with the repo, follow the repo unless the owner explicitly asks for a change.
- Several tasks may run at the same time. Before starting, check open pull requests and branches so you don't duplicate or clash with work in progress.
- For implementation work, use a feature branch, run the relevant checks, and open a pull request. Leave merging to the owner unless they ask you to merge.
- Keep game code, assets and documentation in their existing folders. Generated art (for example from Ludo) goes under assets/art/, following the conventions in docs/art/.
- If you can't reach the repo or a tool you need, say what access is missing.
- Blender master .blend files are build products: rebuild them with tools/art-pipeline/blender/import_ludo_base.py and keep them in work/ (gitignored). Commit the inputs (GLB, configs, scripts). Only hand-made Blender work that no script can rebuild goes under assets/art/blender/<asset>/<version>/.
