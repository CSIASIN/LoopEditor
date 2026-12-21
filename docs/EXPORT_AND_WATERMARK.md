# Export (landscape / portrait) and Watermark

## One project, many outputs

Status: **implemented** (`src/shared_exports.js`, `--export`, `overrides`, `focalX`/`focalY`, `templates/12-multi-export.json`).

```json
"exports": [
  { "name": "youtube", "ratio": "16:9", "size": "1920x1080", "safeZone": "title-safe" },
  { "name": "shorts",  "ratio": "9:16", "size": "1080x1920", "safeZone": "shorts" }
]
```

CLI: `vforge render project.json --ratio 9:16` or `vforge render project.json --export youtube,shorts` (or `--export all` to render every target in one run; unchanged scenes reuse the cache). Outputs are named `<base>-<target>.mp4` unless `out` is set on the target.

### How a layer adapts

| Field | Values | Meaning |
|---|---|---|
| `fit` | `cover` (fill, crop edges), `contain` (whole picture visible, bars added), `blur-fill`, `fill` (stretch), `none` | existing |
| `focal` | `[x, y]`, each 0 to 1 (0.5 is centre) | which part stays visible when cropping. This is the "scroll position" control. existing |
| `fitColor` | colour or `transparent` | bar colour for `contain` |
| `overrides` | `{ "9:16": { ...layer fields } , "portrait": { ... }, "shorts": { ... } }` | **implemented**. specificity order: orientation → computed ratio → explicit ratio → export name |

Sizes use `%` and named anchors (`bottom-center`) so one layout works in both shapes. Use `overrides` only where
that is not enough.

### Scroll position (**implemented**)
For a picture larger than the frame, `focal` can be animated with `keyframes` (`focalX`, `focalY`), giving a smooth pan (scroll) across the picture in `cover` and `blur-fill` modes.

## Watermark

Status: **implemented** (`src/shared_watermark.js`, `templates/11-watermark.json`). A watermark is expanded automatically into a top-most global layer (`id: "__watermark__"`, `zIndex: 9999`). Built-in icons: `play`, `star`, `heart`, `check`, `sparkles`, `camera`, `music`, `film`, `badge`, `copyright` (custom icons in `library/icons/<id>.svg` take precedence).

```json
"watermark": {
  "type": "image",
  "src": "assets/logo.png",
  "position": "bottom-right",
  "margin": 24,
  "width": "12%",
  "opacity": 0.7,
  "safe": true
}
```

| Field | Values | Meaning |
|---|---|---|
| `type` | `text`, `svg`, `image`, `icon` | kind of watermark |
| `src` | file path | for `image` and `svg` (or inline `svg` markup for `svg`) |
| `text` | string | for `text`. Also accepts the text layer style fields |
| `icon` | id from `library/icons/` or built-in list | for `icon` (optional `color` tints `currentColor`) |
| `position` | `top-left`, `top-center`, `top-right`, `middle-left`, `center`, `middle-right`, `bottom-left`, `bottom-center`, `bottom-right` | one fixed spot. A value such as `top-bottom` is not valid |
| `margin` | px (default `24`) | distance from the edges |
| `width` | px or `%` | height follows the aspect ratio (image/svg) or stays square (icon) |
| `height` | px, `%`, or `"auto"` | optional explicit height |
| `opacity` | 0 to 1 (default `0.7`) | |
| `safe` | `true/false` (default `true`) | keep inside the platform safe zone |
| `from`, `to` | seconds | optional time range (default whole video) |
| `animation` | `"none"`, `"fade"`, or animation object | optional |
| `perExport` | `{ "9:16": { "position": "bottom-center" } }` | overrides matched by explicit ratio, reduced `W:H`, or `portrait`/`landscape`/`square` |
