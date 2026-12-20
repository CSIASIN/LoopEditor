# Export (landscape / portrait) and Watermark

## One project, many outputs

Status: partial. `--ratio` and `--size` exist, and layers support `fit` modes. Planned: an `exports` list and per-layer rules.

```json
"exports": [
  { "name": "youtube", "ratio": "16:9", "size": "1920x1080" },
  { "name": "shorts",  "ratio": "9:16", "size": "1080x1920" }
]
```

CLI today: `vforge render project.json --ratio 9:16`. Planned: `--export youtube,shorts` (renders both in one run;
unchanged scenes use the cache).

### How a layer adapts

| Field | Values | Meaning |
|---|---|---|
| `fit` | `cover` (fill, crop edges), `contain` (whole picture visible, bars added), `blur-fill`, `fill` (stretch), `none` | existing |
| `focal` | `[x, y]`, each 0 to 1 (0.5 is centre) | which part stays visible when cropping. This is the "scroll position" control. existing |
| `fitColor` | colour or `transparent` | bar colour for `contain` |
| `overrides` | `{ "9:16": { ...layer fields } , "16:9": { ... } }` | **new**. change any field for one ratio, for example font size or position |

Sizes use `%` and named anchors (`bottom-center`) so one layout works in both shapes. Use `overrides` only where
that is not enough.

### Scroll position (planned)
For a picture larger than the frame, `focal` can be animated with `keyframes` (`focalX`, `focalY`), giving a pan
(scroll) across the picture.

## Watermark

Status: planned. A watermark is a global layer that is shown for the whole video. Today you can already use a global
`image` layer. The dedicated `watermark` option on the composition makes it one setting.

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
| `src` | file path | for `image` and `svg` |
| `text` | string | for `text`. Also accepts the text layer style fields |
| `icon` | id from the shared library | for `icon` (see [NETWORK_AND_API.md](NETWORK_AND_API.md)) |
| `position` | `top-left`, `top-center`, `top-right`, `middle-left`, `center`, `middle-right`, `bottom-left`, `bottom-center`, `bottom-right` | one fixed spot. A value such as `top-bottom` is not valid |
| `margin` | px | distance from the edges |
| `width` | px or `%` | height follows the aspect ratio |
| `opacity` | 0 to 1 | |
| `safe` | `true/false` | keep inside the platform safe zone |
| `from`, `to` | seconds | optional time range (default whole video) |
| `animation` | `none`, `fade`, or an effect id | optional |
| `perExport` | `{ "9:16": { "position": "bottom-center" } }` | different spot per output shape |
