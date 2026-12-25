# Effects as Plugins (Trifurcated 19-Pack Architecture)

LoopEditor's effects library is built from a **single canonical source of truth** (`catalog/`) shared across three repo-ready targets:

1. **`catalog/`** — Canonical Excel copy (`misterhorse-catalog-canonical.xlsx`), 19 normalized base JSON files (11,127 rows, IDs `1..11127`), unified schema v2.0, 108-item horizontal pilot, verification ledger, and 5-gate CLI auditor (`npm run verify:catalog`).
2. **`js-engine/`** — Standalone zero-dependency JS/SVG animation engine + 5 interactive HTML/JS showcases (including the out-of-system **Verification Workbench**).
3. **`ae-plugin/`** — Standalone Adobe After Effects ExtendScript (`.jsx`) compiler consuming the exact same canonical JSON specs.
4. **`effects/`** — LoopEditor plugin loader & expander turning declarative `{ type: "effect", catalogId }`, `layer.effect`, and `scene.effectTransition` entries into standard validated LoopEditor IR objects (**never writes FFmpeg strings**).

> Legal note: `misterhorse/` is strictly read-only source metadata. Every pilot spec and visual asset in `catalog/pilot/`, `js-engine/`, `ae-plugin/`, and `effects/` is a 100% original MIT-licensed procedural re-implementation (`source: "own-reimplementation"`).

## 3 Category Groups (All 19 Scraped Packs)

| Group | Label | Sheets | Base Rows | Pilot Specs |
|---|---|---|---|---|
| `animation-presets` | Animation Presets | 01–03 | 4,376 | 21 |
| `motion-templates` | Motion Templates | 04, 05, 09, 11, 12, 13 | 1,802 | 36 |
| `visual-assets` | Visual Asset Packs | 06–08, 10, 14–19 | 4,949 | 51 |

Total: **11,127 base items** across **19 packs**; **108 horizontal pilot specs** covering every pack end-to-end. See [catalog/COVERAGE.md](../catalog/COVERAGE.md) for the live per-pack table.

Deferred packs (not yet scraped/planned): `animated-fonts/3314` and `essential-sound-effects/3263`.

## Using Pilot Effects in a LoopEditor Project

```json
{
  "id": "scene-2",
  "duration": 3.0,
  "effectTransition": { "catalogId": "mh_00270", "duration": 0.65 },
  "layers": [
    { "type": "effect", "catalogId": "mh_08723", "duration": 3.0 },
    { "type": "effect", "catalogId": "mh_04377", "duration": 3.0 },
    { "type": "effect", "catalogId": "mh_09831", "effect": { "catalogId": "mh_01067", "duration": 1.1 } }
  ]
}
```

See `templates/14-effects-pilot.json` for a complete 3-scene example covering all 3 category groups.

## Commands

```bash
npm run build:catalog     # Rebuild canonical Excel, 19 base JSONs, pilot pack, and demo data bundle
npm run verify:catalog    # Run all 5 audit gates (IDs, duplicate-math SHA-256, schema, parity, COVERAGE.md)
npm run assets:magnific   # Download private commercial testing media via MAGNIFIC_API_KEY in .env
npm --prefix js-engine test
npm --prefix ae-plugin test
```

## Live Effects Showcase (`example.js effects`)

Preview and render any subset of the 108 pilot effects composited over real video/photo backdrops:

```bash
node example.js effects --list
node example.js effects -p draft-480p-fast                                       # 19-pack highlight reel
node example.js effects --pack essential-typography -p draft-480p-fast
node example.js effects --pack filmmakers-transitions -p draft-480p-fast
node example.js effects --group motion-templates --limit 6 -p draft-480p-fast
node example.js effects --ids mh_00270,mh_04377,mh_08236 -p draft-480p-fast
node example.js effects --all -p draft-480p-fast -o out/all-108-effects.mp4
```

## Private Magnific Core Assets (`.env`)

1. `cp .env.example .env`
2. Set `MAGNIFIC_API_KEY=<your-key>` (legacy `FREEPIK_API_KEY` is also accepted).
3. Run `npm run assets:magnific` (or `node example.js fetch-assets`).

Downloaded videos, photos, and icons are saved to `library/core-assets/` with `manifest.json` marking `license: "magnific-commercial-local-only"`, `commercialUse: true`, `publicAsset: false`, and `redistributable: false`. Both `.env` and `library/core-assets/` are gitignored and stay private. Both `example.js effects` and `js-engine/demos/` automatically detect `library/core-assets/manifest.json` and fall back to built-in `assets/` media if not present yet.

## 3D Backface Visibility Rule

Any effect with `is_3d: true` and `has_backside_color: false` MUST enforce `backface_visibility: "hidden"`:
- **`js-engine/`**: sets `backfaceVisibility = "hidden"` and `transformStyle = "preserve-3d"`.
- **`ae-plugin/`**: enables `threeDLayer = true` and attaches the `toCompVec([0, 0, 1])[2] < 0` opacity-culling expression.
