# Instructions for AI coding agents

Project: LoopEditor (https://github.com/CSIASIN/LoopEditor), MIT, Node.js (ESM), FFmpeg based, early stage.

Read first: `README.md`, `CODING_STANDARDS.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`.

Hard rules (details in `CODING_STANDARDS.md`):
1. No obfuscation. One statement per line. Full words for names.
2. No "optimizing" for fewer lines. Use `if / else`, not ternaries. Use long `if / else if` lists, not lookup tables.
3. Linear names: `composition_1.js` runs first, children are `scene_1.a.js` and function `scene_1_a()`.
4. Debug logging is on by default in every function (see `docs/DEBUGGING.md`).
5. Comment every built-in call with a short numbered step in simple English.
6. Authoring code never writes FFmpeg strings. Only the compiler does.
7. Every JSON field is documented with all allowed values and where it is read.

Commands: `npm test`, `npm run assets`, `node bin/vforge.js plan <project> ` (dry run).
Before finishing a change: tests pass, docs updated, `CHANGELOG.md` has a line.
Do not commit paid third-party assets. Record the license for every font, icon and graphic.
8. `misterhorse/` is read-only source data. Never edit anything inside it. Copy into `effects/` instead.
9. Do not write code to work around one developer's local FFmpeg build. Target FFmpeg 4.4 to 9.x (planner chooses option names by version).
10. After every change that can affect output, run `npm run verify -- all --note "what changed"` and report the result. MP4s are stored as `test-output/<template>/<NN>v<k>.mp4` and listed in `test-output/INDEX.md`.
