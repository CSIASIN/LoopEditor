# Effects as Plugins

Goal: grow the effects library by adding data (and sometimes one small renderer), without touching the core.

## Packs

### Done (data exists in `misterhorse/`)
| Pack | Source page | File | Items |
|---|---|---|---|
| Filmmakers transitions | https://misterhorse.com/category/filmmakers-transitions | `transitions_ae_catalog.json` | 869 |
| Motion presets | https://misterhorse.com/products/the-most-handy-motion-presets/43 | `motion_presets_catalog.csv` (convert to JSON) | 2091 |
| Text presets | https://misterhorse.com/products/text-presets/42 | `text_effects_catalog_v3.json` | 1416 |
| Essential typography | https://misterhorse.com/products/essential-typography/3285 | `essential_typography_catalog.json` | 846 |

Field reference: [EFFECTS_JSON.md](EFFECTS_JSON.md). Raw CSV exports are in `misterhorse/csv/`.

### Later (CSV lists already in `misterhorse/csv/`; JSON to be created)
3D titles (20012), 2D special effects (3274), shape elements (3260), overlays (20020), animated fonts (3314),
essential sound effects (3263, no CSV yet), social media (20022), hand-drawn stuff (3306), cinematic titles (20007),
timers and counters (20004), scale titles (20037), backgrounds (3289), textures (3301), icons (3302),
edgy style (1879), outlined style (1881), colorful style (1882).

All pages are under `https://misterhorse.com/products/<name>/<id>`.

> Legal note: we use the catalogs as a *list of motion ideas and numbers* and re-implement the motion ourselves.
> Do not copy Mister Horse project files, graphics, sounds or artwork into this repository.

## Plugin layout (planned)

```
effects/
  transitions/
    pack.json                 name, version, kind, license, source url, schemaVersion
    catalog.json              the presets
    engines/                  one small renderer per engine_type (only if needed)
  text-effects/
  typography/
  motion-presets/
  <new-pack>/
```

`pack.json` example:

```json
{ "id": "mh-transitions", "kind": "transition", "version": "0.1.0", "schemaVersion": "1.0",
  "catalog": "catalog.json", "license": "own-reimplementation", "source": "https://misterhorse.com/category/filmmakers-transitions" }
```

Kinds: `transition`, `text-effect`, `typography`, `motion-preset`, `overlay`, `background`, `graphic`, `sound`.

## Plugin contract

```js
export default {
  id: 'mh-transitions',
  kind: 'transition',
  validate(preset, report) { /* check fields against EFFECTS_JSON.md, report all problems */ },
  describe(preset) { /* return name, duration, a short summary for the UI */ },
  preview(preset, options) { /* return CSS/HTML data for the browser previewer */ },
  render(preset, context) { /* return FFmpeg filters or a frame sequence description */ }
}
```

Using one in a project:

```json
{ "transition": { "effect": "tr_ae_shapes_001", "duration": 0.65 } }
{ "type": "text", "text": "Hello", "effect": { "id": "effects__position__001", "scope": "characters" } }
```

(`duration` overrides `math_parameters.duration_ms` when given.)

## Adding a new pack (checklist)

1. Create the folder and `pack.json`.
2. Write the catalog JSON using the same naming style as the existing ones (`id`, `category`, `math_parameters`).
3. Add the new fields to [EFFECTS_JSON.md](EFFECTS_JSON.md) with all valid values.
4. Add a previewer HTML that loads the catalog (copy an existing one).
5. Add tests: every preset validates; ids are unique.
6. Add a line to the [CHANGELOG](../CHANGELOG.md).

## Previewers

The existing `*_previewer.html` files embed the whole catalog (the motion preset one is over 249,000 lines).
Plan: load the catalog with `fetch()` from the JSON file instead, so there is one source of truth and the file stays small.
Rule for any 3D preview: `backface-visibility: hidden` unless the preset has `has_backside_color`.
