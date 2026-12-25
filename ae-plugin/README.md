# LoopEditor After Effects Plugin Compiler (`ae-plugin/`)

Zero-dependency Node.js ESM compiler that converts canonical LoopEditor v2.0 effect specs into runnable Adobe After Effects ExtendScript (`.jsx`) files wrapped in `app.beginUndoGroup(...)` / `app.endUndoGroup()`.

## Supported Category Groups

- **`animation-presets`** (`src/ae_compiler_1.a.js`): keyframe tracks, overshoot/bounce expressions, `threeDLayer = true` + backface-culling opacity expression when `is_3d === true` and `has_backside_color !== true`, and `ADBE Text Animator` range selectors for line/word/character/decode presets.
- **`motion-templates`** (`src/ae_compiler_1.b.js`): Essential Typography boxes/lines/quotes, 3D/Cinematic/Scale titles, Social Media badges, and live `sourceText.expression` timers/counters.
- **`visual-assets`** (`src/ae_compiler_1.c.js`): AE Shape Layers, solids/adjustments with native `BlendingMode`, procedural expressions, and MIT provenance comments.

## Run Tests

```bash
npm test
```
