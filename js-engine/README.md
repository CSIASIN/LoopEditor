# LoopEditor JS Animation Engine (`js-engine/`)

Zero-dependency, browser- and Node-compatible ES module engine for evaluating, mounting, and rendering canonical LoopEditor v2.0 effect specs across all 3 category groups:

- **`animation-presets`**: transitions, 2D/3D motion presets, line/word/character/decode text presets.
- **`motion-templates`**: essential typography boxes, 3D titles, cinematic titles, scale titles, social media badges, and live timers/counters.
- **`visual-assets`**: 100% original MIT-licensed procedural animated SVGs (2D FX, shapes, overlays, hand-drawn arrows/glyphs, backgrounds, textures, icons, and edgy/outlined/colorful illustrations).

## Quick Start

```bash
npm test       # Verify all 108 pilot specs evaluate cleanly + 3D backface culling
npm run serve  # Start local Range-capable HTTP server and open http://127.0.0.1:4173/js-engine/demos/index.html
```

The demo server supports HTTP `Range` (`206 Partial Content`) so looping `<video>` backdrops play and scrub smoothly in Chrome and Safari. Demos automatically load private Magnific core assets from `/library/core-assets/manifest.json` when available, and fall back to built-in `/assets/` sample media plus Studio Dark and Alpha Checkerboard modes.

## Demos (`demos/`)

- `demos/index.html` — Interactive hub & live playground with Canonical JSON / JS / AE `.jsx` / LoopEditor snippets
- `demos/verification-workbench.html` — Out-of-system visual verifier with synced `misterhorse.com` companion window & `Tile #serial` locator badge
- `demos/hero-animations.html` — 4 full hero section compositions
- `demos/page-animations.html` — Scroll-triggered page reveals using `IntersectionObserver`
- `demos/web-ui-animations.html` — Social widgets, timers/counters, shape pops, icons, arrows, and illustration style switcher

## 3D Backface Rule

Whenever `effectSpec.is_3d === true` and `effectSpec.has_backside_color !== true`, the engine explicitly enforces `backfaceVisibility = "hidden"` and `transformStyle = "preserve-3d"`.
