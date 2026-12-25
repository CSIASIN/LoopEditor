# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/). Versioning: [SemVer](https://semver.org/).

## Unreleased

### Notes
- `misterhorse/` is read-only source data. Never edit it (including `motion_presets_previewer.html`).
- The 3D backface issue is a known issue of that previewer. It will be handled in our own new previewer and renderer
  (`backface-visibility: hidden` unless `has_backside_color` is true), not in the source folder.

### Changed
- `README.md`: updated top video grid to display the top 6 verified renders (`docs/examples/example-video-1.mp4` to `example-video-6.mp4`) with clickable PNG poster thumbnails in a 3×2 grid.
- Project renamed from *videoforge* to **LoopEditor**; MIT license added; `package.json` points to https://github.com/CSIASIN/LoopEditor.
- The old hand-off document moved to `docs/legacy/videoforge-project-reference.md`.

### Added
- `src/shared_env.js` & `.env.example`: zero-dependency `.env` loader (never logs secret values, does not overwrite `process.env`) and added `library/core-assets/` to `.gitignore` so commercial downloads stay private.
- `src/shared_magnific.js` & `scripts/fetch_magnific_assets_1.js` (`npm run assets:magnific` / `node example.js fetch-assets`): Magnific API (`api.magnific.com/v1`) core testing media fetcher storing private videos, photos, and icons in `library/core-assets/` with commercial local-only license tracking and automatic fallback to built-in `assets/`.
- `src/shared_effects_demo.js` & `example.js effects`: live showcase builder and CLI (`--list`, `--group`, `--pack`, `--ids`, `--all`, `--limit`, `--offset`, `--scene-duration`, `--backdrop`, `--ratio`) rendering pilot effects composited over real video/photo backdrops with caption badges.
- `js-engine/scripts/serve_1.js` & `js-engine/demos/*`: added HTTP `Range` (`206 Partial Content`) + video/image MIME support and a Backdrop Media Selector with automatic Magnific core-asset detection across the demo hub, Verification Workbench, hero animations, and page scroll demos.
- `test/magnific-and-demo.test.js`: offline unit tests covering `.env` loading, Magnific API client/manifest privacy flags, fallback manifest, effects showcase builder, and `example.js effects` CLI.
- Trifurcated 19-pack effect catalog (`catalog/`): `catalog/scripts/build_base_1.py` generates `catalog/misterhorse-catalog-canonical.xlsx` (11,127 rows with `catalog_id`, `category_group`, `display_name`, `variant_tag`, `level_4`, `level_5`, `easing_hint`), 19 normalized base JSON files (`catalog/base/01-*.json`..`19-*.json`), `catalog/base/master-index.json`, and `catalog/schemas/effect.schema.json`.
- 108-item horizontal-slice pilot (`catalog/scripts/build_pilot_2.js` -> `catalog/pilot/pilot-effects.json`, `catalog/verification-ledger.json`, `js-engine/demos/pilot-data.js`) spanning all 19 packs and 3 groups (`animation-presets`: 21, `motion-templates`: 36, `visual-assets`: 51) with unique non-duplicated procedural parameters and MIT provenance.
- Standalone `js-engine/`: zero-dependency ESM animation engine (`engine_1.js` + `engine_1.a.js`..`engine_1.d.js`) enforcing `backface-visibility: hidden` on 3D effects, local server (`scripts/serve_1.js`), unit tests (`test/engine.test.js`), and 5 HTML/JS demo pages (`index.html`, `verification-workbench.html`, `hero-animations.html`, `page-animations.html`, `web-ui-animations.html`).
- Standalone `ae-plugin/`: After Effects ExtendScript (`.jsx`) compiler (`ae_compiler_1.js` + `ae_compiler_1.a.js`..`ae_compiler_1.c.js`) with 3D backface-culling opacity expressions, live `Source Text` expressions for timers/counters, and unit tests (`test/ae_compiler.test.js`).
- LoopEditor effects integration (`effects/effects_1.js` + `effects_1.a.js`..`effects_1.c.js`, wired in `src/schema.js` and `src/index.js`): supports `{ type: "effect", catalogId }`, layer `effect`, and `scene.effectTransition` with zero FFmpeg strings in authoring/effects code.
- `templates/14-effects-pilot.json`, `test/catalog.test.js`, and 5-gate Layer 3 auditor (`catalog/scripts/audit_catalog_1.js` + `npm run build:catalog` / `npm run verify:catalog` -> `catalog/COVERAGE.md`).
- `src/shared_audio_concat.js`: audio concatenation (`concat=n=N:v=0:a=1`), overlap crossfade (`acrossfade=d=...:c1=...:c2=...` with `tri`/`qsin`/`esin`/`log`), gap silence insertion, `stitchAudioChains()`, and `buildAudioConcatProject()`.
- `src/plugins/audio.js`, `src/timeline.js`, `src/compiler_3.js`, `src/audio.js`: added `overlap` & `crossfade` validation, chained global audio timeline math (`total = sum - overlaps`), and auto-expansion of a single `duration: "auto"` scene.
- `src/profiles.js` & `src/planner_2.js`: added `audio-only` render profile (`audioEncodeArgs` for `.m4a`, `.mp3`, `.wav`).
- `example.js`: added `audio-concat` CLI command with `--audio`, `--overlap`, `--crossfade`, and `--loudnorm`.
- `templates/13-audio-concat.json` and `test/audio-concat.test.js`.
- `src/shared_exports.js`: multi-target export support (`validateExports`, `selectExports`, `applyLayerOverrides`, `resolveExportOutputPath`) with specificity layering (orientation → computed ratio → explicit ratio → export name).
- `src/cli_1.js` & `src/composition.js`: added `--export <names|all>` CLI flag, `Composition.exportTarget()`, and `Composition.renderExports()`.
- `src/animation.js`, `src/compiler_3.js`, `src/fit.js`, `src/plugins/image.js`, `src/plugins/video.js`, `src/schema.js`: added animated `focalX`/`focalY` scroll position keyframes for `cover` and `blur-fill`.
- `templates/12-multi-export.json` and `test/exports.test.js`.
- `src/shared_watermark.js`: composition-level `watermark` option supporting `image`, `svg` (file or inline), `text` (forwards all text style fields), and `icon` (10 built-in icons + `library/icons/` lookup), plus `position` (all 9 spots including `middle-left`/`middle-right`), `margin`, `width`/`height`, `opacity`, `safe`, `from`/`to`, `animation` (`none`/`fade`/object), and `perExport` overrides.
- `src/schema.js`, `src/project.js`, `src/composition.js`, `src/units.js`: integrated watermark expansion into IR normalization, added `Composition.watermark()`, and added `middle-left`/`middle-right` anchor aliases.
- `templates/11-watermark.json` and `test/watermark.test.js`.
- `src/shared_text_svg.js`: text-to-SVG path extraction and draw/sketch animation powered by `opentype.js` (`outline`, `fill-after`, `sketch`; `left-to-right`, `right-to-left`, `bottom-to-top`, `top-to-bottom`, `path-order`; `all`, `lines`, `words`, `characters`).
- `src/plugins/text.js`: added `draw` validation and PNG sequence rendering (`frame_%05d.png` with `tpad` hold) for animated SVG text outlines.
- `templates/10-text-svg-draw.json`: example showcasing `path-order` draw, `bottom-to-top` reveal, and `sketch` word animation.
- `test/text-svg.test.js`: unit tests for path length estimation, glyph extraction, SVG frame generation, validation, and planning.
- `src/shared_fonts.js`: font library supporting an offline Google Fonts catalog (`searchGoogleFonts`), Google Fonts CSS2 download and caching (`addGoogleFont`, `parseGoogleFontsCss`), user-installed `.ttf`/`.otf` fonts with license & `personalOnly` tracking (`installUserFont`), `listFonts`, `removeFont`, `resolveFont`, and `checkFontSharingWarnings`.
- `src/cli_1.js`: added `vforge fonts` subcommands (`list`, `search`, `add-google`, `install`, `remove`) and `--fonts-dir`, `--weights`, `--italic`, `--family`, `--weight`, `--style`, `--license` flags.
- `src/plugins/text.js`, `src/planner_2.js`, `src/rasterize.js`: integrated font library lookup for `drawtext` (`fontfile=...`) and SVG rendering (`@font-face` + `resvg` `fontDirs` / temporary `FONTCONFIG_FILE` only when library fonts exist).
- `test/fonts.test.js`: offline unit tests for the font library and CLI commands.
- `library/fonts/` added to `.gitignore` so personal-use fonts are never committed.
- `src/shared_color.js`: WCAG 2.1 contrast check helper (`parseColor`, `toHex`, `flatten`, `relativeLuminance`, `contrastRatio`, `minimumRatioFor`, `checkContrast`).
- `src/plugins/text.js` rewritten with linear naming (`text_a` ... `text_f`), rich text attributes (`case`, `maxLines`, `overflowText`, `fontStyle`/`italic`, `wordSpacing`, `indent`, `direction`, `padding`, `verticalAlign`, `gradient`, multiple `shadow`s, `glow`, `underline`/`strikethrough`/`overline`, `contrast`/`contrastMin`), and contrast checking against the scene/layer backdrop.
- `templates/09-text-layers.json`: example showcasing multiple rich text layers and contrast modes (`warn`, `auto-fix`).
- `test/text.test.js`: unit tests for colour/contrast and the text layer plugin.
- `src/compiler_3.js` replaces `compiler.js` (filter graphs identical for all templates; children `compiler_3_a` ... `compiler_3_d`). Old export names still work. `test/compiler.test.js`.
- `src/planner_2.js` replaces `planner.js` (same output, linear names `planner_2_a` to `planner_2_j`, debug logging, numbered comments). `createPlan()` and `serializePlan()` names still work.
- `scripts/verify_1.js` / `npm run verify`: renders templates to versioned MP4s in `test-output/` with an `INDEX.md`.
- Planner uses `-/filter_complex` on FFmpeg 8+ (old `-filter_complex_script` kept for 4.4 to 7.x).
- `src/shared_debug.js`: debug logger (on by default), masks secrets, text + JSON-lines files, run summary. CLI flags `--no-debug`, `--debug-level`, `--debug-only`, `--debug-dir`.
- `src/cli_1.js` and `src/runner_4.js`: first modules rewritten to the coding standards (old `execute()` name still exported). `src/runner.js` was renamed to `runner_4.js`.
- `test/debug.test.js`.
- Documentation set: README, CODING_STANDARDS, CONTRIBUTING, ARCHITECTURE, ROADMAP, DEBUGGING, AUDIO,
  TEXT_AND_FONTS, EXPORT_AND_WATERMARK, EFFECTS_JSON, EFFECTS_PLUGINS, NETWORK_AND_API, `llms.txt`, `AGENTS.md`.

## 0.1.0 (as videoforge)
- First working core and CLI. See the legacy reference for details.
