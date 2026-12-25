# Roadmap

Status: `done` · `partial` · `planned` · `later`

## Request list and status

| # | Item | Status | Doc |
|---|---|---|---|
| 1 | Fix: `backface-visibility` for 3D previews | planned, in our own previewer/renderer (`misterhorse/` is read-only) | [CHANGELOG](../CHANGELOG.md) |
| 2 | Debug mode for the whole project, easy logs | **partial**: logger + CLI done; modules adopt it as they are rewritten | [DEBUGGING.md](DEBUGGING.md) |
| 3 | Audio concatenation and overlapping (templates, `example.js` CLI option) | **done** (`src/shared_audio_concat.js`, `audio-only` profile, `templates/13-audio-concat.json`, `example.js audio-concat`) | [AUDIO.md](AUDIO.md) |
| 4 | Text/background contrast check and suggested colour | **done** (`src/shared_color.js`, `src/plugins/text.js`, `test/text.test.js`) | [TEXT_AND_FONTS.md](TEXT_AND_FONTS.md) |
| 5 | Multiple text layers with full attributes | **done** (rich SVG attributes + `templates/09-text-layers.json`; fonts and SVG path animation are in rows 6, 7, 10) | [TEXT_AND_FONTS.md](TEXT_AND_FONTS.md) |
| 6 | Google Fonts | **done** (`src/shared_fonts.js`, `vforge fonts search / add-google`) | [TEXT_AND_FONTS.md](TEXT_AND_FONTS.md) |
| 7 | User-installed fonts (personal use) | **done** (`src/shared_fonts.js`, `vforge fonts install`, `personalOnly` tracking; `.ttf`/`.otf` supported) | [TEXT_AND_FONTS.md](TEXT_AND_FONTS.md) |
| 8 | Watermark (text, SVG, image, icon) | **done** (`src/shared_watermark.js`, `templates/11-watermark.json`) | [EXPORT_AND_WATERMARK.md](EXPORT_AND_WATERMARK.md) |
| 9 | Landscape and portrait export from one project, fit and scroll position | **done** (`src/shared_exports.js`, `--export`, `overrides`, `focalX`/`focalY`, `templates/12-multi-export.json`) | [EXPORT_AND_WATERMARK.md](EXPORT_AND_WATERMARK.md) |
| 10 | Text to SVG paths, animated draw/sketch | **done** (`src/shared_text_svg.js`, `opentype.js`, `templates/10-text-svg-draw.json`) | [TEXT_AND_FONTS.md](TEXT_AND_FONTS.md) |
| 11 | HTTP access for network rendering (desktop only) | planned | [NETWORK_AND_API.md](NETWORK_AND_API.md) |
| 12 | Adapters, connections, REST API | planned | [NETWORK_AND_API.md](NETWORK_AND_API.md) |
| 13 | Shared library: icons, graphics | planned | [NETWORK_AND_API.md](NETWORK_AND_API.md) |
| 14 | Effects as plugins (19-pack canonical catalog + 108-item pilot) | **partial (Phase 1 done)**: 11,127-row canonical catalog, 108-item pilot across all 19 packs, standalone `js-engine/` + 5 HTML demos + Verification Workbench, standalone `ae-plugin/`, LoopEditor `effects/` + `templates/14-effects-pilot.json`, 5-gate `verify:catalog`. Deferred: `animated-fonts/3314`, `essential-sound-effects/3263`. | [EFFECTS_PLUGINS.md](EFFECTS_PLUGINS.md) |
| 15 | Transition JSON documentation (all fields, all valid values) | **done (first version)** | [EFFECTS_JSON.md](EFFECTS_JSON.md) |
| 16 | `llms.txt` and agent files | **done** | [llms.txt](../llms.txt) |
| 17 | Coding standards, rewrite | standards **done**, rewrite planned | [CODING_STANDARDS.md](../CODING_STANDARDS.md) |
| 18 | X/Y chart for in/out values, overflow-marked stage, graph-paper grid | **ignored for now** (as requested) | - |

## Known engine issues

Development and testing machines are Windows and Linux (macOS FFmpeg builds may lack `drawtext`). The engine targets FFmpeg 4.4 to 9.x.

## Rewrite progress (linear naming + debug + comments)

| Module | State |
|---|---|
| `shared_debug.js` | done |
| `cli_1.js` (+ thin `bin/vforge.js`) | done |
| `runner_4.js` | done |
| `planner_2.js` | done (dry-run output proven identical to the old planner for all templates) |
| `compiler_3.js` | done (filter graphs proven identical for all templates) |
| `shared_color.js` | done (WCAG 2.1 contrast check) |
| `shared_fonts.js` | done (Google Fonts + user fonts library, `personalOnly` warnings) |
| `shared_text_svg.js` | done (text-to-SVG glyph outlines + draw/sketch frame generator) |
| `shared_watermark.js` | done (composition-level watermark: image, svg, text, icon, `perExport`) |
| `shared_exports.js` | done (multi-target `exports`, `--export`, layer `overrides`, `focalX`/`focalY` scroll) |
| `shared_audio_concat.js` | done (audio concat, `overlap`/`crossfade`, `audio-only` profile, `example.js audio-concat`) |
| `plugins/text.js` | done (rich attributes, contrast check, font library resolution, linear naming `text_a` ... `text_f`) |
| `composition`, `schema`, `timeline`, remaining plugins | to do, one at a time |

## Build order

1. **Milestone 1: Foundation.** Debug logger, linear-naming rewrite of the core (module by module), tests stay green.
2. **Milestone 2: Text.** Text layer attributes, multiple text layers, contrast check, fonts (Google + user), text to SVG.
3. **Milestone 3: Output.** Watermark, landscape/portrait export, audio concatenation/overlap template and `example.js` option.
4. **Milestone 4: Effects.** Phase 1 **done** (`catalog/` 11,127-row base + 108-item pilot across all 19 packs, `js-engine/` + 5 demos, `ae-plugin/`, LoopEditor `effects/`, `templates/14-effects-pilot.json`, `verify:catalog`). Next: scale remaining items via Verification Workbench; decide `animated-fonts` and `essential-sound-effects` strategy.
5. **Milestone 5: Network.** REST API, HTTP rendering, adapters/connections, shared library service.
6. **Milestone 6: Web UI** (the old Phase 2), then desktop and mobile apps (the old Phase 3).

## Open questions (decide before Milestone 2 and 4)

- Text to SVG: use `opentype.js` / `fontkit` (pure JS, no native build) for glyph outlines? Recommended.
- Frame rendering for 3D effects: headless Chromium (accurate, heavy) vs `@napi-rs/canvas` (light, no CSS 3D). Recommended: Chromium, optional install.
- Google Fonts: download on demand and cache locally (needs internet once per font). Recommended.
- Zod for validation (the old plan had a hand-written mini validator).
