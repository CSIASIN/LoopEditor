# Architecture

Current state is the Phase 1 engine (see the [legacy reference](legacy/videoforge-project-reference.md) for
very detailed internals). This page is the short map plus how the new parts fit in.

## Pipeline

```
Composition / JSON / JS / PHP
   -> prepare()      variables, ratio/size, migrate, validate (all errors with JSON paths)
   -> createPlan()   probe media -> timeline math -> choose strategy -> compile steps
   -> execute()      write filter scripts, rasterize SVG/text, run FFmpeg, cache scene chunks
```

Rule: authoring code (Composition, JSON, PHP) never writes FFmpeg text. Only `compiler.js` does.

## Modules (current files in `src/`)

| Area | Files |
|---|---|
| Authoring | `composition.js`, `project.js`, `schema.js` |
| Timeline | `timeline.js`, `units.js`, `easing.js`, `animation.js` |
| Planning | `planner.js`, `probe.js`, `profiles.js`, `ffcaps.js` |
| Compiling | `compiler.js`, `fit.js`, `audio.js` |
| Running | `runner.js`, `rasterize.js` |
| Layer plugins | `plugins/` (`image`, `video`, `bg`, `shape`, `text`, `audio`, `registry`) |

## New parts (planned)

```mermaid
flowchart TD
  A[Project JSON] --> B[Core engine]
  B --> C[Layer plugins]
  B --> D[Effect plugins]
  D --> D1[transitions]
  D --> D2[text effects]
  D --> D3[typography packs]
  D --> D4[motion presets]
  C --> E[Text layers + Font library]
  C --> F[Watermark layer]
  B --> G[Debug logger]
  B --> H[Export targets: landscape / portrait]
  I[HTTP + REST API] --> B
  J[Adapters + Connections] --> I
  K[Shared library: icons, graphics, fonts] --> C
```

### Debug logger (`shared_debug.js`)
Every module asks for a named logger. Details: [DEBUGGING.md](DEBUGGING.md).

### Effect plugins
A folder of JSON catalogs plus a small interpreter per `engine_type` or `scope`.
Adding an effect means adding JSON, not changing the core. Details: [EFFECTS_PLUGINS.md](EFFECTS_PLUGINS.md).

### Two render paths
The engine has two ways to show an effect:
1. **FFmpeg path (final video).** Effects are turned into FFmpeg expressions or pre-rendered frames.
2. **Browser preview path (HTML previewers).** CSS transforms from the same JSON. Used for fast checks and
   for the editor UI. It must match the FFmpeg result closely. A preview mismatch is a bug.

Some effects (3D, blur, clip-path) cannot be an FFmpeg expression. For those, the plan is: render frames
with a headless browser or `canvas`, write a PNG sequence, and feed it to FFmpeg as a layer.
This is a decision to confirm in the first effects milestone (see ROADMAP, Milestone 4).

### Platform scope
| Platform | Core render | HTTP network render |
|---|---|---|
| Desktop (Windows, macOS, Linux) | yes | yes (optional, off by default) |
| Android, iOS | yes (later) | **not available** (blocked by design) |

## Rewrite approach

The current code is dense (about 1,600 lines, long one-liners). The rewrite follows
[CODING_STANDARDS.md](../CODING_STANDARDS.md) and happens **file by file**, keeping `npm test` green:

1. Add the debug logger and wrap the existing functions.
2. Rewrite one module at a time into linear names (`composition_1`, `planner_2`, `compiler_3`, `runner_4`).
3. Keep the JSON contract (`schemaVersion`) unchanged unless a migration is added.
