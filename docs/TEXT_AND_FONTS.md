# Text, Fonts and Colour Contrast

Status: **done** for Milestone 2 core — text layer attributes, WCAG 2.1 contrast check (`src/shared_color.js`), font library (`src/shared_fonts.js`), and text-to-SVG path draw/sketch animation (`src/shared_text_svg.js`, `templates/10-text-svg-draw.json`) are implemented.

## Many text layers

A scene can hold any number of `text` layers. Each has its own id, timing, position, style and animation.

```json
{ "type": "text", "id": "headline", "text": "Hello", "font": "Poppins", "size": 96, "weight": 700 }
```

## Text layer attributes

Existing means it works now. All others are planned.

### Content
| Field | Values | Notes |
|---|---|---|
| `text` | string, may include `{{variables}}` and `\n` | existing |
| `case` | `none`, `upper`, `lower`, `title` (Init Cap) | **new**. replaces the boolean `uppercase` (old field still read) |
| `maxWidth` | px or `%` | existing. wrap width |
| `maxLines` | integer or `none` | **new**. `ellipsis` decides what happens next |
| `overflowText` | `clip`, `ellipsis`, `shrink` | **new** |

### Font
| Field | Values |
|---|---|
| `font` | family name from the font library (see below), existing |
| `fontFile` | path to a font file, existing |
| `size` | px, existing |
| `weight` | `100` to `900` in steps of 100, or `normal`, `bold` |
| `fontStyle` (or `italic: true`) / `style` | `normal`, `italic`, `oblique` (`fontStyle` and `italic: true` are implemented) |
| `variation` | object like `{ "wdth": 110 }` for variable fonts |
| `fallback` | list of family names |

### Spacing and layout
| Field | Values |
|---|---|
| `align` | `left`, `center`, `right`, `justify` |
| `verticalAlign` | `top`, `middle`, `bottom` (inside the text box) |
| `lineHeight` | number, multiplier of size (1.2 default) |
| `letterSpacing` | em or px |
| `wordSpacing` | em or px |
| `indent` | px, first line |
| `direction` | `ltr`, `rtl` |
| `padding` | px, or `{top,right,bottom,left}` |

### Colour and decoration
| Field | Values |
|---|---|
| `color` | hex colour, existing |
| `gradient` | `{ colors: [...], angle }` text fill gradient |
| `opacity` | 0 to 1 |
| `stroke` | `{ color, width, join: miter|round|bevel }`, existing |
| `shadow` | one object or a list: `{ x, y, blur, color, spread }` |
| `glow` | `{ color, radius, strength }` |
| `underline`, `strikethrough`, `overline` | `true/false` or `{ color, thickness, offset, style: solid|dashed|dotted|wavy }` |
| `background` | `{ color, padding, radius }`, existing |
| `blend` | blend mode, existing |

### Transform and animation
`x`, `y`, `anchor`, `scale`, `rotation`, `skew`, `zIndex`, `keyframes`, `animation` exist or follow the common
layer rules. Planned: `effect` (id from the effects library, see [EFFECTS_PLUGINS.md](EFFECTS_PLUGINS.md)) with
`scope: all | lines | words | characters` and `stagger`.

## Contrast check

Goal: text must stay readable on its background.

- Standard used: WCAG 2.1 contrast ratio. Minimum **4.5** for normal text, **3.0** for large text
  (size 24 px or more, or 19 px and bold).
- Formula: `ratio = (L1 + 0.05) / (L2 + 0.05)` where `L1` is the brighter relative luminance.
- Background colour comes from, in order: the layer `background.color`, the scene `background`, the `bg` layer
  below it (a gradient uses the worst colour along the text area), or a sampled frame for images/videos.

Option on the text layer:

| Field | Values | Meaning |
|---|---|---|
| `contrast` | `warn` (default), `auto-fix`, `off` | what to do when the ratio is too low |
| `contrastMin` | number, default `4.5` | override the minimum |

Behaviour:
- `warn`: print a warning with the ratio and a suggested colour. Rendering continues.
- `auto-fix`: use the suggested colour.
- Suggestion: try white and black first, pick the one with the better ratio. If neither passes, add a
  semi-transparent background box and say so in the message.
- In the UI, the user sees the ratio, a pass/fail mark and one click to accept the suggestion.

Example message:
`text "headline": contrast 2.1:1 (needs 4.5:1). Suggested colour #111111 gives 12.6:1.`

## Fonts

### Library (**implemented**: `src/shared_fonts.js`)
A font library lives in `library/fonts/` (per user, ignored by git; override with `--fonts-dir` or `LOOPEDITOR_FONTS_DIR`) plus an index `fonts.json`:

```json
{
  "schemaVersion": "1.0",
  "fonts": [
    { "family": "Poppins", "source": "google", "weights": [400, 700], "files": ["Poppins-400-normal.ttf", "Poppins-700-normal.ttf"],
      "variants": [{ "weight": 400, "style": "normal", "file": "Poppins-400-normal.ttf" }],
      "license": "OFL-1.1", "personalOnly": false, "addedAt": "2026-12-21" }
  ]
}
```

`source` is one of `google`, `user`, `system`, `project`.

### Google Fonts (**implemented**)
- Search the curated offline catalog and download/cache font files on demand via the Google Fonts CSS2 API.
- Needs internet only for the first download.
- Commands: `vforge fonts list`, `vforge fonts search <text>`, `vforge fonts add-google "Poppins" --weights 400,700 [--italic]`, `vforge fonts remove <family>`.

### User fonts (for example from dafont.com) (**implemented** for `.ttf` and `.otf`)
- `vforge fonts install ./MyFont.ttf --family "MyFont" --weight 400 --style normal --license personal` copies the file into the library and records it with `source: user`.
- Accepted formats: `.ttf`, `.otf`. `.woff` and `.woff2` conversion is not yet bundled; convert them to `.ttf` or `.otf` first.
- License values: `personal`, `commercial`, `unknown` (default `unknown`). Stored in the index.
- Personal-use fonts are marked `personalOnly: true`. `checkFontSharingWarnings(ir)` warns when a personal-only font is used in a project being shared or published through the network API, and it never copies the font file into shared or exported project bundles.
- Fonts are never uploaded anywhere by LoopEditor.

## Text to SVG paths (sketch animation) (**implemented**: `src/shared_text_svg.js`, `templates/10-text-svg-draw.json`)

Idea: convert text into SVG outlines, then animate the path.

1. Load the font file with `opentype.js` (uses `fontFile`, the font library, or a system TTF/OTF fallback).
2. Convert each glyph to an SVG `<path>` (exact measuring and wrapping via `font.getAdvanceWidth`).
3. Place glyphs using the spacing attributes above.
4. Animate with `stroke-dasharray` / `stroke-dashoffset` (`path-order`) or a per-glyph `<clipPath>` reveal (`left-to-right`, `right-to-left`, `bottom-to-top`, `top-to-bottom`).

Animation options on a `text` layer (`draw: true` or object):

| Field | Values | Meaning |
|---|---|---|
| `draw.mode` | `outline`, `fill-after`, `sketch` | outline only, outline then fill, or double-stroke sketch style |
| `draw.direction` | `left-to-right`, `right-to-left`, `bottom-to-top`, `top-to-bottom`, `path-order` | order of reveal |
| `draw.scope` | `all`, `lines`, `words`, `characters` | what is staggered |
| `draw.duration` | seconds (default `0.6`) | per scope item |
| `draw.stagger` | seconds | delay between items |
| `draw.easing` | named easing or cubic-bezier (default `ease-out`) | easing curve |
| `draw.strokeColor` | colour (defaults to text colour) | outline stroke colour |
| `draw.strokeWidth` | px | outline stroke width |

`bottom-to-top` for letters reveals each letter from its lowest point up using a moving clip mask; `path-order` follows the stroke order of the outline. Frames are rasterized into a cached PNG sequence (`frame_%05d.png`), composited by FFmpeg, and held on the final frame with `tpad` for the rest of the layer duration. Plain (non-animated) text keeps the fast `drawtext` path.
