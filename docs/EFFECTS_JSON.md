# Effects JSON Reference

> **Canonical v2.0 Notice:** The authoritative schema for all 19 packs (11,127 rows) now lives in [`catalog/schemas/effect.schema.json`](../catalog/schemas/effect.schema.json) and `catalog/base/*.json` (generated from the manually-scraped Excel workbook). Legacy AI-assisted JSONs in `misterhorse/` are kept read-only for historical reference only.

## Canonical v2.0 Keying & Common Fields

| Field | Type | Valid values | Meaning | Read by |
|---|---|---|---|---|
| `schemaVersion` | string | `"2.0"` | Canonical catalog schema version | `audit_catalog_1.js`, `effects_1.js` |
| `catalog_id` | string | `mh_00001`..`mh_11127` | **Primary unique key.** Never key effects by `effect_name`. | all 3 targets, ledger |
| `source_id` | integer | `1`..`11127` | Original integer row id from Excel | `audit_catalog_1.js` |
| `pack_slug` | string | normalized sheet slug | Pack identifier (19 packs) | demos, loader, auditor |
| `pack_index` | integer | `1`..`19` | 1-based sheet index | builder, auditor |
| `category_group` | string | `animation-presets`, `motion-templates`, `visual-assets` | 3-way split | `engine_1.js`, `ae_compiler_1.js`, `effects_1.js` |
| `effect_name` | string | free text | Raw scraped name (repeats across rows — never a key) | metadata only |
| `display_name` | string | free text | Disambiguated human-readable name with hierarchy context | demos, AE undo groups, logs |
| `variant_tag` | string | comma-separated tags | Variant markers (`vhs`, `betacam`, `animated`, `static`, `v2`, `overshoot`, `bounce`, `linear`, `ease`, `flickering`, `3d`, `edgy`, `outlined`, `colorful`) | workbench, filters |
| `hierarchy` | object | `{ level_1, level_2, level_3, level_4, level_5 }` | Normalized taxonomy (separates overloaded `ease` / `ease_option` columns) | workbench, display_name builder |
| `easing_hint` | string | string | Actual easing hint on sheets 2–3 only | `build_base_1.py`, demos |
| `reference` | object | `{ url, serial, locator_key }` | Exact `misterhorse.com` reference URL and tile serial | Verification Workbench |
| `is_3d` | boolean | `true` / `false` | Marks 3D effects | `engine_1.js`, `ae_compiler_1.js` |
| `backface_visibility` | string | `"hidden"` / `"visible"` | MUST be `"hidden"` when `is_3d === true` and `has_backside_color !== true` | `engine_1.js`, `audit_catalog_1.js` |
| `has_backside_color` | boolean | `true` / `false` | Explicit two-sided color override | `engine_1.js`, `ae_compiler_1.js` |
| `position` | string | `top-left`, `top-center`, `top-right`, `middle-left`, `center`, `middle-right`, `bottom-left`, `bottom-center`, `bottom-right` | Logical anchor (cannot combine `top`+`bottom` or `left`+`right`) | `effects_1.b.js`, auditor |
| `asset_meta` | object | `{ id, catalog_id, kind, format, license: "MIT", source: "own-reimplementation", personalOnly }` | Central-registry compatible metadata for `visual-assets` | `audit_catalog_1.js`, `ae_compiler_1.c.js` |

---

## Legacy v1 Catalog Reference (Historical)

Documents every field in the four finished catalogs in `misterhorse/`. All values below were read from the
actual files (869 + 1416 + 846 + 2091 presets). Anything marked **(planned)** is a rule we want the
interpreter to enforce. The interpreter does not exist yet, so the "Read by" column names the planned file
(linear naming, see [CODING_STANDARDS.md](../CODING_STANDARDS.md)).

Common words:
- **Pair `[from, to]`**: a two-number array. The value moves from the first to the second number over the
  effect time (eased by the timing function).
- **Scene A**: the clip that is leaving. **Scene B**: the clip that is arriving.
- Percent values are of the element's own size. `px` values are in a 1920x1080 reference frame and scale with the export.

## How to read "valid values"

Some fields allow only one word out of a list. Some allow a **logical** value only. For example a position word
can be `top`, `bottom`, `left`, `right`, `center`, or a corner such as `top-right`. It can never be `top-bottom` or
`left-right`, because one item cannot be at both ends at once. The validator rejects these and lists the allowed values.

---

## 1. Transitions: `transitions_ae_catalog.json`

Top: `{ "pack": string, "total_items": 869, "presets": [ ... ] }`

### Preset fields

| Field | Type | Valid values | Meaning | Read by (planned) |
|---|---|---|---|---|
| `id` | string | unique, pattern `tr_ae_<category>_<number>` | stable id used in projects | `effects_1.a.js` (loader) |
| `category` | string | `Shapes`, `Camera`, `Light Leaks`, `Glitch`, `Matte Transitions`, `Film` | group in the UI | loader |
| `sub_category` | string | 21 values, for example `Circle Expand & Wipe`, `Diagonal Slash & Venetian`, `Geometric Grid & Tile`, `Split Shutter & Accordion`, `Box Frame & Zoom Wipe` | group inside a category | UI only |
| `name` | string | free text | display name | UI only |
| `engine_type` | string | depends on category, see the table below | **which renderer code draws it** | `effects_1.b.<type>.js` |
| `direction` | string | `Left`, `Right`, `Up`, `Down`, `Center-Out`, `Diagonal` | movement or reveal direction | the renderer of `engine_type` |
| `easing_style` | string | `Smooth Ease`, `Whip Snap`, `Dramatic In-Out`, `Linear Step` | friendly name of the curve. It must match `css_timing_function` | UI + validator |
| `math_parameters` | object | see below | numbers for the animation | renderer |

`engine_type` by category:

| category | allowed `engine_type` |
|---|---|
| Shapes | `circular`, `diagonal`, `grid`, `shutter`, `box` |
| Camera | `whip_pan`, `zoom`, `roll_3d`, `shake` |
| Light Leaks | `amber_leak`, `anamorphic_leak`, `prism_leak` |
| Glitch | `rgb_glitch`, `block_glitch`, `static_glitch` |
| Matte Transitions | `simple_matte`, `tail_matte`, `luma_matte` |
| Film | `film_burn`, `film_roll`, `film_flicker` |

A `engine_type` that does not belong to the preset's `category` is invalid **(planned check)**.

Direction words: `Left`, `Right`, `Up`, `Down`, `Diagonal` and `Center-Out` are single choices.
`Left` means the motion goes toward the left. Combined words such as `Up-Down` or `Left-Right` are never allowed.

### `math_parameters`

| Field | Type | Valid values | Meaning |
|---|---|---|---|
| `duration_ms` | integer | 650 or 750 in the catalog. Allowed range **(planned)**: 100 to 10000 | length of the transition |
| `midpoint_pct` | number | 50 in the catalog. Allowed 0 to 100 | moment (percent of duration) when scene A is fully covered and scene B takes over |
| `css_timing_function` | string | `cubic-bezier(x1, y1, x2, y2)` with x1 and x2 from 0 to 1, or `steps(n, end)` | speed curve. In the catalog: `cubic-bezier(0.25, 0.1, 0.25, 1.0)`, `cubic-bezier(0.16, 1.0, 0.3, 1.0)`, `cubic-bezier(0.77, 0.0, 0.175, 1.0)`, `steps(8, end)`, `steps(6, end)` |
| `blend_mode` | string | `normal`, `screen`, `difference` (catalog). Planned full list: the blend list in `schema.js` | how the overlay colour mixes with the picture |
| `overlay_color` | string | hex colour. In the catalog: `#ffffff`, `#ff8c24`, `#00e5ff`, `#ff2a85`, `#ffebd6` | colour of flash/leak/matte layer |
| `scene_a_out` | object | transform pairs, see below | what happens to the leaving clip |
| `scene_b_in` | object | transform pairs plus clip path, see below | what happens to the arriving clip |

### Transform pairs (inside `scene_a_out` and `scene_b_in`)

| Field | Pair meaning | Valid range **(planned)** | Notes |
|---|---|---|---|
| `translate_x_pct` | `[from, to]` | -300 to 300 | negative is left, positive is right |
| `translate_y_pct` | `[from, to]` | -300 to 300 | negative is up, positive is down |
| `scale` | `[from, to]` | 0 to 10 | 1.0 is the original size. 0 is not visible |
| `rotate_deg` | `[from, to]` | -3600 to 3600 | positive is clockwise |
| `blur_px` | `[from, to]` | 0 to 200 | never negative |
| `opacity` | `[from, to]` | 0 to 1 | 0 is invisible |
| `clip_path_start` (B only) | string | `circle(<r>% at <x>% <y>%)` or `inset(<top> <right> <bottom> <left>)` | visible shape at the start. Catalog: `circle(0% at 50% 50%)`, `inset(0 100% 0 0)`, `inset(0 0 0 100%)`, `inset(100% 0 0 0)`, `inset(0 0 100% 0)`, `inset(50% 50% 50% 50%)` |
| `clip_path_end` (B only) | string | same kind as the start | visible shape at the end. Catalog: `circle(150% at 50% 50%)`, `inset(0% 0% 0% 0%)` |

Rules **(planned)**: `clip_path_start` and `clip_path_end` must be the same function (`circle` with `circle`,
`inset` with `inset`) so they can be animated. A `circle` radius of 150% covers the whole frame. Pairs must
have exactly two numbers.

---

## 2. Text effects: `text_effects_catalog_v3.json`

Top: `{ "catalog_name", "total_presets": 1416, "taxonomy_summary": {...}, "presets": [...] }`

| Field | Type | Valid values | Meaning |
|---|---|---|---|
| `id` | string | `<category>__<subcategory>__<number>` (the file has some repeated ids, **a known data problem to fix**: 994 unique ids for 1416 presets) | id |
| `index` | integer | 1 to 1416, unique | order |
| `category` | string | `Effects`, `Transitions - Lines`, `Transitions - Words`, `Transitions - Characters` | kind |
| `sub_category` | string | 23 values, for example `Position & Rotate & Tracking`, `Fade & Position`, `Typewrite`, `Decode & Fade`, `Position 3D`, `Position & Mask`, `Jiggling`, `Color` | what is animated |
| `name`, `description` | string | free text | display |
| `properties_animated` | array of string | `Position`, `Rotation`, `Tracking`, `Scale`, `Fill Color`, `Opacity`, `Character Offset`, `Character Value`, `Mask Path`, `Opacity (Step)`, `3D Position`, `X/Y Rotation` | list of what moves. Should match the keyframe names used |
| `easing_style` | string | `Continuous Loop`, `Smooth Wave`, `Random Jitter`, `Pulse Loop` (loops); `Ease`, `Overshoot`, `Bounce`, `Linear` (one shot) | friendly curve name |
| `direction` | string | `Random`, `Horizontal Wave`, `Vertical Wave`, `Center-Out`, `Alternating`, `Bottom-to-Top`, `Top-to-Bottom`, `Left-to-Right`, `Right-to-Left`, `Together` | how the effect travels over the text |
| `stagger_order` | string | `Continuous`, `Forward`, `Reverse`, `Random`, `Center-Out`, `Simultaneous` | order the items start in |
| `math_parameters` | object | below | numbers |

`direction` logic: one travel direction only. `Bottom-to-Top` and `Top-to-Bottom` are different values; there is
no `Top-Bottom`. `Together` means all items move at once, so it must go with `stagger_order: Simultaneous` and
`stagger_delay_ms: 0` **(planned check)**.

### `math_parameters`

| Field | Type | Valid values | Meaning |
|---|---|---|---|
| `scope` | string | `continuous` (whole text, looping), `lines`, `words`, `characters` | which piece is animated one by one. Must match the category: Effects = `continuous`, Lines = `lines`, Words = `words`, Characters = `characters` |
| `duration_ms` | integer | catalog: 60, 550, 650, 750, 1700, 2000 | time for one piece |
| `stagger_delay_ms` | integer | catalog: 0, 28, 55, 70, 130, 140, 260 | delay between pieces |
| `iteration_count` | `1` or `"infinite"` | `infinite` only for `scope: continuous` | repeats |
| `direction_mode` | string | `normal`, `alternate` | `alternate` plays forward then backward |
| `css_timing_function_in` / `_out` | string | `linear`, `ease-in-out`, `cubic-bezier(...)`, `steps(n, end)` | curve for the in and out part |
| `keyframes_in` | object | keyframe pairs, below | start of the effect (text appears) |
| `keyframes_out` | object | same names | end of the effect (text leaves) |

Total time estimate: `duration_ms + (item_count - 1) * stagger_delay_ms`.

### Keyframe pairs

All are `[from, to]`.

| Field | Meaning | Unit | Valid range **(planned)** |
|---|---|---|---|
| `opacity` | see-through level | 0 to 1 | 0 to 1 |
| `translate_x_px` | move sideways | px | -2000 to 2000 |
| `translate_y_px` | move up/down | px | -2000 to 2000 |
| `translate_z_px` | move toward/away from viewer (needs perspective) | px | -2000 to 2000 |
| `rotate_x_deg` | tip forward/back | degrees | -3600 to 3600 |
| `rotate_z_deg` | spin flat | degrees | -3600 to 3600 |
| `scale` | size | multiplier | 0 to 10 |
| `letter_spacing_em` | tracking | em | -1 to 5 |
| `clip_path` | reveal shape, string pair | `inset(...)` | both strings use `inset` |
| `char_code_offset` | decode effect: shift the letter code and count back to the real letter | integer | 0 to 100 |
| `hue_rotate_deg` | colour change | degrees | -360 to 360 |

3D note: any preset that uses `translate_z_px`, `rotate_x_deg` (or `rotate_y`) must hide the back face
(`backface-visibility: hidden`) unless it is a card-flip preset with a back colour.

---

## 3. Essential typography: `essential_typography_catalog.json`

Top: `{ "catalog_name", "total_presets": 846, "categories_summary", "presets": [...] }`

| Field | Type | Valid values | Meaning |
|---|---|---|---|
| `id` | string | `et__<category>__<number>` | id |
| `index` | integer | 1 to 846 | order |
| `category` | string | `Text Box - Outline`, `Text Box - Fill`, `Text Box - Fill Rounded`, `Text Box - Outline Rounded`, `Extras`, `Text & Line`, `Text`, `Atypical` | type of title |
| `name`, `description` | string | free text | display |
| `line_count` | string | `1-Line`, `2-Line`, `3-Line`, `Multi-Line` | text lines the design expects |
| `alignment` | string | `Left`, `Center`, `Right` | text alignment (single choice) |
| `archetype` | string | 43 values, for example `Basic Title`, `Lower Third`, `Editorial Tag`, `Modern Callout`, `Minimal Frame` | design family |

### `container_style`

| Field | Type | Valid values |
|---|---|---|
| `has_fill`, `has_outline`, `is_rounded`, `has_accent_line` | boolean | `true` / `false` |
| `background_color` | string | `transparent`, hex, or `rgba(...)` |
| `border_width_px` | integer | 0 or more. Must be 0 when `has_outline` is false |
| `border_color`, `text_color`, `accent_color` | string | hex colour |
| `border_radius_px` | integer | 0 or more. 999 means a full pill. Must be more than 0 when `is_rounded` is true |
| `padding_x_px`, `padding_y_px` | integer | 0 or more |
| `text_align` | string | `left`, `center`, `right`. Must match `alignment` |

Contrast: `text_color` against `background_color` must pass the contrast check in [TEXT_AND_FONTS.md](TEXT_AND_FONTS.md)
(some catalog rows use text over a light translucent fill and should be re-checked).

### `math_parameters`

| Field | Valid values |
|---|---|
| `duration_ms` | 650 (catalog) |
| `stagger_delay_ms` | 90 (catalog) |
| `easing_style` | `Ease`, `Overshoot`, `Snappy` |
| `direction` | `Bottom-to-Top`, `Left-to-Right`, `Center-Out`, `Clip-Wipe` |
| `css_timing_function_in` | `cubic-bezier(0.22, 1, 0.36, 1)`, `cubic-bezier(0.34, 1.45, 0.64, 1)`, `cubic-bezier(0.16, 1, 0.3, 1)` |
| `css_timing_function_out` | `cubic-bezier(0.64, 0, 0.78, 0)`, `cubic-bezier(0.36, -0.45, 0.66, 0)`, `cubic-bezier(0.7, 0, 0.84, 0)` |
| `keyframes_in`, `keyframes_out` | pairs `[from, to]` for `box_opacity`, `box_scale_x`, `box_translate_x_px`, `box_translate_y_px`, `text_opacity`, `text_translate_x_px`, `text_translate_y_px`, `line_scale_x` |

Prefix meaning: `box_` is the frame or fill shape, `text_` is the words, `line_` is the accent line.
`cubic-bezier` y values may go below 0 or above 1 (that makes overshoot); x values must stay between 0 and 1.

---

## 4. Motion presets: `motion_presets_catalog.csv` (2091 rows)

Flat columns (CSV, same meaning as the JSON pairs above, split into `_from` / `_to`).

| Column | Valid values |
|---|---|
| `category` | `3D Transitions` (1046), `2D Transitions` (908), `Effects` (137) |
| `sub_category` | 21 values, for example `3D Position`, `3D Rotate & Flip`, `3D Swing & Perspective`, `3D Card Flip (Backside)`, `Squash & Stretch`, `Mask`, `Deform`, `Blur & Fade`, `Cosine Position`, `Wiggle Position` |
| `easing_style` | `Ease`, `Overshoot`, `Bounce`, `Squash`, `Linear`, `Cosine`, `Wiggle`, `Pulse`, `Jitter` |
| `direction` | `Bottom-to-Top`, `Top-to-Bottom`, `Left-to-Right`, `Right-to-Left`, `Zoom-In`, `Zoom-Out`, `Diagonal`, `Y-Axis`, `X-Axis`, `XY-Plane`, `Radial`, `Alternating` |
| `duration_ms` | integer, milliseconds |
| `iteration_count` | `1` or `infinite` (`infinite` only in category `Effects`) |
| `direction_mode` | `normal`, `alternate` |
| `has_backside_color` | `True` / `False`. When `False`, the back face must be hidden |
| `backside_color` | `transparent` or colour. Used only when `has_backside_color` is `True` |
| `css_timing_function_in`, `_out` | timing function strings |
| `in_<prop>_from/_to` | start and end values for `opacity`, `tx`, `ty`, `tz`, `rx`, `ry`, `rz`, `sx`, `sy`, `skew_x`, `blur`, `clip` |
| `out_<prop>_to` | end values for the exit: `opacity`, `tx`, `ty`, `tz`, `rx`, `ry`, `rz` |

Axis words: `Y-Axis` and `X-Axis` are single axes; `XY-Plane` is the flat plane. `Diagonal` and `Radial` are single
choices. Two opposite directions in one value are not allowed.

---

## Known data problems to fix when the interpreter is built

1. `text_effects_catalog_v3.json`: ids repeat (994 unique ids for 1416 presets). Make ids unique.
2. Check `easing_style` against the actual timing function in every preset.
3. Confirm every 3D preset hides the back face unless `has_backside_color` is true.
4. Add `"schemaVersion"` to each catalog file.
5. Add a JSON Schema file per catalog (`schemas/*.schema.json`) so editors and the validator share one source of truth.
