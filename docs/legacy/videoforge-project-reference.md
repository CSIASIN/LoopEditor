# videoforge: Complete Project Reference

Handoff document for another model or engineer. It records the user's requirements, every design decision, the code as built, what was verified by running it, bugs found and fixed, known limits, and the current state of the conversation.

---

## 1. Context

- **User:** Suhel, on a MacBook Air (macOS). Output paths are like `/Users/suhel/Downloads/...`. Has Node and ffmpeg installed and successfully ran the first example.
- **Goal:** a CLI-driven, programmable, layer/timeline-based video generator on top of FFmpeg. The user does not want to hand-write ffmpeg options. They want a class/package API where a **Composition** (master) holds **layers**, and layers form a timeline.
- **Phased plan (user's):**
  - Phase 1: Node.js core + CLI (**built, this document**).
  - Phase 2: web UI with Bootstrap 5 (or 6 if stable then).
  - Phase 3: desktop and mobile builds (exe, dmg, apk, iOS), "worry about later".
- **Data sources:** the CLI should accept data from JSON, from JS, from PHP files, and from stdin. PHP is a first-class client of the same JSON contract.
- **User's request in the first message:** validate the plan, then generate Phase 1 code **plus templates (example JSON and code) for different scenarios so it can be tested easily**.

---

## 2. User requirements (consolidated)

### Authoring model
1. **Composition** is the master class: `width`, `height` (16:9 or 9:16), `fps`, others.
2. **Layer** is a child function: first parameter is `type` (text, bg, shape/svg, image, video, …). Other parameters depend on the type. Common: anchor point, position, scale, rotation, opacity, duration, width/height (default 100% of the composition). Text has full styling (font, size, alignment, …). Each layer can optionally carry its own audio; the audio duration follows the layer duration unless set explicitly.
3. Layers called one after another form a horizontal sequence. Examples: concatenate 2 videos; 100 images → one video; text, bg, text, image, text, image.
4. Support both **vertical stacking** (scenes containing stacked layers) and **horizontal sequence** (tracks with `startTime` / `after: previousLayerId` plus `zIndex`). Add **global tracks** for persistent elements (background music, subtitles, watermark, bg image).
5. **Overflow/underflow policy** on every media/audio layer: `trim | loop | freeze | pad-silence | fit-speed`.

### Engine requirements
- **Render Planner** chooses the strategy: `-filter_complex_script` (file-based graphs), the concat demuxer for pure image/video sequences, and **chunked scene rendering** (render each scene to an intermediate, then stitch) with **segment caching** (editing slide #47 must not re-render the other 99).
- **Pre-flight ffprobe + normalization:** real duration/size/fps, VFR handling, EXIF/rotation, even dimensions, `yuv420p` output, RGBA/yuva internally, auto-inject silent audio (`anullsrc`) when a track lacks audio.
- **Animation/keyframes:** position, scale, rotation, opacity as keyframes or presets (fade-in, slide-up, ken-burns) with easing (linear, ease-in-out, cubic-bezier).
- **Transitions:** `xfade` / `acrossfade`; timeline math `Total = Σ durations − Σ overlaps`.
- **Fit modes** (CSS-like): cover, contain (configurable fill), blur-fill (essential for vertical video), focal-point alignment.
- **SVG/raster pre-pass** for complex text/shapes/SVG (resvg/Skia/canvas or librsvg → transparent PNG). `drawtext` stays as a fast path for simple labels/timecodes. librsvg may be required or shipped.
- **Audio:** gain, fades, **ducking** (`sidechaincompress`), **loudness normalization** (`loudnorm` to −14 LUFS).
- **Blend modes** (screen, multiply, overlay), **masks** (rounded corners, circular avatars), color filters / LUTs, **safe zones** (YouTube Shorts/Reels/TikTok UI).

### Architecture rules (five)
1. **Schema-first IR:** authoring classes never build ffmpeg strings; they emit a validated, versioned JSON IR (`"schemaVersion": "1.0"`). A separate compiler turns IR into ffmpeg. CLI, PHP, web UI and desktop all speak this contract.
2. **Plugin/adapter registry** for layers and effects with `validate()`, `probe()`, `prepareAssets()`, `buildFilter()`. Core types are built-in plugins; new types need zero core edits.
3. **Options objects + schema validation (Zod suggested) + migrations.** No positional arg lists. A v1.0 JSON must still render identically on a v3.0 engine.
4. **Responsive units & templates:** `%`, px, logical anchors (`bottom-center`), `{{variable}}` interpolation, so one template renders 16:9 and 9:16.
5. **Render profiles, hardware acceleration, dry-run:** `draft-480p-fast` vs `final-1080p-hq`; auto-detect NVENC/VideoToolbox/QSV with libx264 fallback; `--dry-run` prints the resolved timeline JSON and exact filtergraph without encoding (for unit tests and per-commit verification).

---

## 3. Validation of the plan (assistant's assessment)

The plan is sound. What was kept, changed, or flagged:

- **Kept as-is:** schema-first IR, plugin registry, chunking + cache, probe/normalize, render profiles, dry-run.
- **Changed: no Zod.** The sandbox had no network, so a small built-in validator was written (`src/schema.js`). All schema logic is isolated there so Zod can be swapped in. Zero runtime dependencies (`@resvg/resvg-js` is an optional rasterizer).
- **Merged "scenes vs tracks":** a scene is a stack of layers (`zIndex`, `start`, `after: id`); the horizontal sequence is the list of scenes; `global` holds persistent tracks. A single long scene gives a pure "tracks" mode but loses chunk caching (Phase 2 idea: sub-chunk by time windows).
- **Text rendering is dual-path:** `drawtext` (fast) and SVG rasterization (rich). Without font metrics, wrapping is an estimate (~0.52em/char; 0.58em bold). A rasterizer with measuring (resvg `getBBox`) is the future fix.
- **Risks flagged:** large single xfade graphs (~100+ inputs) are memory hungry (hierarchical stitching is future work); geq-based opacity keyframes are slow (use fade presets); concat `-c copy` of AAC can leave a few ms of priming gap; blend layers need a full-frame canvas; EXIF orientation of stills depends on the ffmpeg build.

---

## 4. Environment notes (important when reproducing)

- Sandbox: **`/bin/sh` is not bash**: brace expansion (`mkdir -p a/{b,c}`) silently misbehaves; use explicit loops. Python 3 is available for patching files.
- Node 22; `node --test test/` fails with a bare directory: use `node --test test/*.test.js`.
- `process.exit()` right after `console.log` truncates **piped** stdout above ~64 KB; the CLI avoids calling it on success paths.
- ffmpeg 6.1.1 with libx264, librsvg (`--enable-librsvg`), `xfade`, `acrossfade`, `sidechaincompress`, `loudnorm`, `zoompan`, `geq`, `blend`, `gradients`, `drawtext`. `h264_nvenc` compiled in but no device → detection must **test-encode**, not just list encoders.
- Requirements for users: **Node ≥ 18.3** (uses `util.parseArgs`), **ffmpeg ≥ 4.4** (`amix normalize=0`), gradients need ffmpeg ≥ 5.1. No PHP in the sandbox.

---

## 5. Project layout (what each file does)

```
videoforge/
├─ package.json            ESM ("type":"module"); scripts: test, assets, demo
├─ README.md               user-facing docs (IR, options table, planner, plugin example, honest status)
├─ example.js              render any templates/*.json via Composition.fromFile()  (see §11)
├─ bin/vforge.js           CLI: render | plan | validate | probe | templates
├─ scripts/make-assets.js  generates sample media with ffmpeg lavfi (photos, logo, 2 clips, voice, music)
├─ assets/                 generated sample media
├─ templates/              01..08 example projects (JSON + JS + PHP)
├─ test/core.test.js       17 tests (16 need no ffmpeg; 1 integration smoke test auto-skips without ffmpeg)
└─ src/
   ├─ index.js             public exports
   ├─ util.js              sha1, even(), n() number fmt, fpath()/q() filter escaping, ffColor/cssColor/expandHex, fmtCmd, ValidationError
   ├─ units.js             anchors, len() (px|%|"px"), SAFE_ZONES (approximate), safeRect()
   ├─ easing.js            named easings + cubic-bezier solver, easeExpr() → ffmpeg expression, keyframeExpr(), sampleKeyframes()
   ├─ animation.js         presets (in/out/during) + user keyframes → per-property tracks
   ├─ fit.js               cover | contain | blur-fill | fill | none filter statements
   ├─ audio.js             per-layer audio chain, silence bed, amix helper, final audio bus (duck + loudnorm)
   ├─ schema.js            migrate(), interpolate(), normalize() (collects ALL errors with paths), XFADE list, BLEND list
   ├─ timeline.js          resolveTimeline(): layer start/duration, scene start, overlap math
   ├─ compiler.js          compileLayerSet() (generic layer→overlay pipeline), compileScene(), compileFinal()
   ├─ planner.js           createPlan(): probe → timeline → strategy → steps; serializePlan()
   ├─ runner.js            execute(): writes scripts/lists, runs rasterize jobs + ffmpeg, parallel chunks, atomic rename
   ├─ probe.js             ffprobe() normalization, assumeMeta() for dry-run, probeAll()
   ├─ profiles.js          PROFILES + encodeArgs() (libx264 or HW)
   ├─ ffcaps.js            detectCaps(): version, filters, librsvg, verified HW encoders
   ├─ rasterize.js         SVG→PNG via resvg-js | rsvg-convert | ffmpeg-librsvg
   ├─ project.js           prepare() (variables → interpolate → ratio/size → normalize), loadProject() for json/js/php/stdin
   ├─ composition.js       Composition class (authoring API); fromJSON/fromFile/layer/add/scene/global/toJSON/ir/plan/render
   └─ plugins/
      ├─ registry.js       registerLayer/getLayer/layerTypes
      ├─ common.js         boxSize() (with aspect-ratio "auto" rule), audioSrcDuration()
      ├─ image.js video.js bg.js shape.js text.js audio.js
      └─ index.js          registers built-ins
```

---

## 6. The IR (JSON contract)

```jsonc
{
  "schemaVersion": "1.0",
  "meta": { "name": "my-video" },
  "variables": { "title": "Hello" },                  // {{title}} anywhere; CLI --var overrides; whole-string placeholder keeps native type
  "composition": {
    "width": 1920, "height": 1080, "fps": 30, "background": "#000000",
    "safeZone": "none|title-safe|shorts|reels|tiktok|{top,bottom,left,right}", "debugSafeZone": false,
    "defaults": { "duration": 3 },
    "audio": { "loudnorm": -14, "duck": { "threshold": 0.03, "ratio": 10, "attack": 20, "release": 500 } }
  },
  "scenes": [
    { "id": "intro", "duration": 3,                     // number | "auto"
      "background": "#101820",                          // optional per-scene override
      "transition": { "type": "fade", "duration": 0.5 },// transition INTO this scene (ignored on first)
      "layers": [ /* stacked layers */ ] }
  ],
  "global": [ /* layers spanning the whole timeline; duration "end" */ ]
}
```

### Common layer options
`type`, `id`, `start`, `after` (earlier layer id in same scene) + `gap`, `duration` (seconds | `"auto"` | `"end"`), `width`/`height` (px | `"50%"` | `"auto"`), `x`/`y` (default `"50%"`), `anchor` (named or `[fx,fy]`, default center), `position` + `margin` (shorthand like `"bottom-center"`), `safe` (clamp anchor point into safe zone), `scale`, `rotation`, `opacity`, `zIndex`, `animation`, `keyframes`, `fit` (`cover|contain|blur-fill|fill|none`), `fitColor`, `focal`, `blend`, `mask`, `filters`, `audio`, `overflow`.

- **animation:** `"fade-in"` or `{ in:[fade-in|pop|slide-up|slide-down|slide-left|slide-right], out:[fade-out|slide-*], during:[zoom-in|zoom-out], inDuration, outDuration, easing }`.
- **keyframes:** `{ x|y|scale|rotation|opacity: [{ t, v, ease }] }`, `t` in seconds or `"50%"`; ease applies to the segment **starting** at that key.
- **mask:** `{shape:"circle"}` or `{shape:"rounded", radius}`.
- **filters:** `brightness, contrast, gamma, saturation, hue, grayscale, blur, lut`.
- **audio:** string path or `{src, volume (0.5 | "-6dB"), fadeIn, fadeOut, overflow, duration, in, delay, role: voice|music|sfx, duck, enabled}`.
- **overflow (media/audio):** `trim | loop | freeze | pad-silence | fit-speed`. Defaults: video `freeze`; audio `pad-silence` (`loop` for role music).

### Type-specific
- **text:** `text, font, fontFile, size(64), color, weight, align, lineHeight(1.2), maxWidth("90%"), letterSpacing, uppercase, stroke{color,width}, shadow{x,y,blur,color}, background{color,padding,radius}, renderer: auto|drawtext|svg`. In `auto`, weight, rounded background, rotation, letterSpacing or blurred shadow route to SVG when a rasterizer exists.
- **image:** `src, motion: "ken-burns" | {type:"ken-burns", zoom, pan:left|right|up|down|none, direction:in|out, supersample}`.
- **video:** `src, in (source in-point), overflow, audio.enabled`.
- **bg:** `color` or `gradient{colors:[a,b], angle}` (CSS-style angle; line shrunk to fit the frame).
- **shape:** `shape: rect|rounded-rect|circle|ellipse|svg, fill, stroke, strokeWidth, radius, svg|src`.
- **audio:** `src, role, volume, fadeIn, fadeOut, overflow, duck, in, delay`.

### Authoring API (same output as JSON)
```js
const c = new Composition({ width:1080, height:1920, fps:30 }, { name:'x', variables:{}, baseDir });
c.layer('image', { src:'a.jpg', duration:3, transition:{type:'fade',duration:.5} }); // one scene per call (sequence)
c.scene({ id:'s', duration:4, transition:{...} }, [ {type:'bg',...}, {type:'text',...} ]); // stacked layers
c.global({ type:'audio', src:'bgm.mp3', role:'music' });
Composition.fromJSON(obj, { baseDir }); Composition.fromFile('templates/x.json');
c.toJSON(); c.ir({vars,ratio,size}); await c.plan(opts);
await c.render({ out, profile, dryRun, vars, ratio, size, jobs, onProgress, log });  // dryRun → { plan }
```
Variables are interpolated with CLI/`render({vars})` overriding the document's `variables`. `ratio: "9:16"` keeps the long edge and re-targets width/height; `size: "1080x1920"` is explicit.

---

## 7. Pipeline internals

### 7.1 Flow
`Composition / JSON / JS / PHP` → `prepare()` (variables → interpolate → ratio/size → migrate → **normalize** (validation, defaults, path resolution relative to `baseDir`, even dims)) → `createPlan()`:
1. **Probe:** gather assets from plugins (`assets()`) and `audio.src`; `probeAll()` (missing files are an error unless `dryRun`/`assumeAssets`, which use `assumeMeta` placeholders).
2. **Render scale:** `S = profile.shortSide / min(w,h)` (or 1). W/H = `even(comp*S)`. Numeric px values scale by S; `%` is relative to render W/H, so px and % both follow the profile.
3. **`resolveTimeline()`.**
4. **Strategy.**
5. **Compile steps** (each: id, kind, out, hash, cached, args, script, files, jobs, command).

### 7.2 Timeline math
- Layer start = `start` or `after`(ref.start+ref.duration+gap). Layer duration = explicit → plugin `naturalDuration` (video length − `in`, audio length, `audio.src` length) → scene duration − start. Scene duration = explicit, or max(layer end), or `composition.defaults.duration`. Layer durations are clamped to the scene end.
- **start(scene i) = end(i−1) − overlap(i); Total = Σ durations − Σ overlaps.**
- Errors: `after` referencing a later layer or a layer with unknown duration; transition ≥ adjacent scene duration; in+out transitions longer than a scene.
- Global layers: `duration: "end"` (default for music) or natural length; clamped to total.

### 7.3 Strategies (`plan.strategy`, `plan.reasons`)
| Case | Strategy / final step |
|---|---|
| ≥2 scenes, each exactly one plain full-frame image (same fit `cover|contain`, no transitions/audio/effects/globals, local file) | `pure-sequence`: ONE ffmpeg run, concat demuxer list with `duration` lines, vf scale/crop|pad + fps + yuv420p, silent audio track added |
| otherwise | `chunked`: one ffmpeg run per scene → `<cacheDir>/scenes/<id>-<hash>.mp4` |
| chunked, no transitions/globals/loudnorm | final = `copy-concat` (`-c copy`; chunks were encoded with the final profile) |
| chunked + transitions | `final-pass` with `xfade`/`acrossfade` chain; hard cuts mixed in use `concat` filter |
| chunked + globals/loudnorm, no transitions | `final-pass` with concat-demuxer input |

- **Chunk hash** = sha1 of: engine version, resolved scene (start zeroed), W/H/fps/background/safeZone/debug flag, chunk encode args, compiled filter script, and each input file's `(path,size,mtime)`. Editing one scene changes exactly one hash (tested).
- Chunks use an *intermediate* profile (fast, crf 14) when a final re-encode follows, otherwise the final profile.
- **Runner:** scene chunks run in parallel (`--jobs`, default 2), written as `*.part.mp4` and renamed atomically; cached chunks are skipped; filter scripts are written to `<cache>/graphs/`; rasterization jobs run first.
- Everything uses `-filter_complex_script <file>`; `-progress pipe:1` drives progress callbacks.
- **Render profiles:** `draft-480p-fast` (shortSide 480, ultrafast, crf 30), `preview-720p`, `final-1080p-hq` (preset slow, crf 18, HW auto), `social-1080p` (1080 short side, loudnorm −14). HW encoder used only if a 1-frame test encode works.

### 7.4 Compiler techniques (the non-obvious parts)
**Every visual layer:** plugin `build()` returns content as an RGBA stream `[uid c]` of known size. The compiler then applies, in order: grading → mask → opacity/fades → rotate → scale → `setpts=PTS-STARTPTS+start/TB` → `overlay`.

- **Overlay placement:** `x = X + (0.5−ax)·w0·S − w/2`, `y = Y + (0.5−ay)·h0·S − h/2`, where `w,h` are the overlay's *current* (possibly rotated/scaled) canvas size. So anchor semantics hold under animation; rotation is about the layer centre; position refers to the anchor point of the unrotated, scaled box.
- Overlay options: `eof_action=pass`, `format=yuv444` (scenes) or `auto` (global), `enable='between(t,start,end)'`.
- **Time variables:** filters before the `setpts` shift use local `t` (scale `eval=frame`, rotate); overlay expressions use `(t-start)`; `geq` uses `T`.
- **Keyframes → expressions:** nested `if(lt(t,k),segment,…)` with eased progress. Named easings have closed forms; `ease`/`cubic-bezier` are sampled into 8 linear segments. Static tracks collapse to numbers.
- **Opacity:** static `colorchannelmixer=aa`, fade presets use `fade=alpha=1` (fast), arbitrary opacity keyframes use `format=gbrap,geq=…alpha()…` (slow).
- **Rotation:** static `rotate=…:ow=rotw():oh=roth():c=none`; animated uses a fixed `hypot(iw,ih)` canvas (ow/oh are evaluated once).
- **Mask:** `geq` alpha with rounded-rect distance (`circle` = radius min(W,H)/2).
- **Grading (colour-space correct):** brightness/contrast/gamma via `lutrgb` on RGBA; saturation/hue/grayscale via `format=yuva444p,hue,format=rgba`; blur via `format=gbrap,gblur`; LUT via `lut3d`.
- **Blend:** layer is composited onto a neutral full-frame canvas (black for screen/lighten/addition, white for multiply/darken, gray for overlay/softlight), then base and canvas are converted to **gbrp (RGB)**, `blend=all_mode=…:enable=…`, converted back.
- **Fit (fit.js):** cover = `scale…increase,crop` with focal-point expressions; contain = `scale…decrease,pad` (fill colour, supports transparent); blur-fill = split → cover+downscale+`gblur`+upscale+darken (background) + contain (foreground) overlaid; all emit RGBA at box size, `setsar=1`.
- **Ken Burns:** upscale 2× (supersample) → `zoompan` with `d=1`, progress from `on/frames`, zoom/pan expressions, `fps`, back to RGBA. Input is `-loop 1 -framerate fps -t D`.
- **Text:** raster path builds an SVG (wrapped lines, tspans, stroke via `paint-order`, optional shadow with blur filter, background rect) → PNG (hash-named in `<cache>/assets`) → looped image input. drawtext path draws on a transparent full-frame `color=c=black@0` canvas, uses a `textfile=` (avoids escaping), receives animated x/y as expressions, and is marked `selfPositioned` (the compiler skips its own position/scale/rotation).
- **Audio per layer:** `aformat → asetpts → [atempo chain for fit-speed] → [apad for pad-silence/freeze] → atrim → volume → afade in/out → adelay`. `loop` sets `-stream_loop -1` on the input. Video layers expose their own audio via `ownAudio` (shares the video input).
- **Scene audio:** `anullsrc` bed of exactly scene duration + `amix=…:duration=first:normalize=0:dropout_transition=0` → guarantees an audio stream everywhere.
- **Stitching:** `xfade=transition=T:duration=d:offset=start(scene i)` and `acrossfade=d=d:c1=tri:c2=tri`; cuts use `concat` filter (v and a separately).
- **Global audio bus:** voices (role ≠ music) amix into main; each music layer with `duck` is compressed by a copy of the main bus (`asplit` + `sidechaincompress`), mixed back, then `loudnorm=I=…:TP=-1.5:LRA=11,aresample=48000` (loudnorm outputs 192 kHz, so resample is required) or `alimiter` when not normalizing.
- **boxSize() rule:** default box = 100% of the composition. If only one of width/height is given (or one is `"auto"`) on an image/video, the other follows the probed aspect ratio.
- **Position shorthand:** `position:"bottom-center"` + `margin` resolved numerically in `baseState()` (not in schema).
- **Safe zones:** `safe:true` clamps the anchor point only; `debugSafeZone` paints red guides via `drawbox`.

---

## 8. CLI and examples

```bash
vforge render <project.(json|js|php)|-> [-o out.mp4] [-p profile] [--var k=v]… [--vars file.json] [--ratio 9:16] [--size WxH] [--dry-run] [--jobs N] [--cache-dir dir] [--no-cache]
vforge plan <project>        # = render --dry-run: prints plan JSON (timeline, strategy, reasons, steps, filtergraphs, commands)
vforge validate <project>    vforge probe <media>    vforge templates
```
- `.js` projects: default export may be an object, a `Composition`, or a function `(vars) => object|Composition`. `.php` projects: spawned with `php file.php '<vars json>'` (also env `VFORGE_VARS`); stdout must be the IR JSON. `-` reads JSON from stdin.

### Templates
| File | Scenario |
|---|---|
| `01-slideshow-kenburns.json` (+ `.js`) | 3 photos, Ken Burns, blur-fill portrait with animated caption, fade + slideleft transitions, music with fades, loudnorm −14 |
| `02-text-bg-image.json` | gradient bg + text, solid bg + text, image + shape + text, outro text (the "text, bg, text, image" sequence) |
| `03-concat-videos.json` | concatenating mismatched clips (24 fps with audio, 30 fps silent portrait with blur-fill, freeze overflow) |
| `04-vertical-social.json` | 9:16, safe zone, blur-fill video, SVG caption, voice-over, fadeblack transition, watermark (top-right), ducked music, loudnorm, `{{headline}}`/`{{cta}}` |
| `05-product-promo.json` | variables, circular mask (560×560), zoom, blend `screen`, retargetable with `--ratio 9:16` |
| `06-hundred-images.js` | programmatic loop (`--var count=100 --var transition=0.1`) → pure-sequence path (or xfade chain with transitions) |
| `07-product-promo.php` | PHP emitting the same IR from `$argv[1]` variables (**untested: no PHP in sandbox**) |
| `08-effects-lab.json` | keyframes (cubic-bezier, rotation, scale, opacity), `after:` chaining, grading, multiply blend + rounded mask, audio overflow policies, debug safe zone, circleopen transition |

- **`templates/01-slideshow-kenburns.js`:** the same video built via the `Composition` API; self-running: `node templates/01-slideshow-kenburns.js [out.mp4] [profile]`; default output `/Users/suhel/Downloads/01-slideshow-kenburns.mp4` (the user wrote a stray space after `Downloads/`; it was treated as a typo).
- **`example.js`** (project root): picks a template by prefix/name/path or `all`, loads it with `Composition.fromFile()`, renders with `render()`. Options: `-o` (file; folder when `all`), `-p`, `--var`, `--ratio`, `--size`, `--dry-run`, `--list`. Default output dir `~/Downloads/<template>.mp4`. JS/PHP templates are not picked up (it scans `*.json`).

---

## 9. Verification status

### Verified by actually running (ffmpeg 6.1.1) with frame-by-frame inspection
All JSON templates + 06 (100 images, 50.0 s, mixed 4:3/3:4/16:9 via concat demuxer); xfade/acrossfade durations (7.8 s and 6.5 s exact); loudnorm (−14.1 LUFS measured); Ken Burns; blur-fill; masks; multiply/screen blend; keyframes incl. cubic-bezier; gradients; rasterized text/shapes via the ffmpeg-librsvg backend; mixed fps + silent clips; chunk cache invalidation (edit one scene → one re-render); `--ratio` retargeting; HW-encoder fallback in `final-1080p-hq` (1080×1920, 33 s render); safe-zone debug overlay; custom layer plugin ("countdown"); `example.js` for all JSON templates; `npm test` = 17/17.

### Written but NOT exercised
`.php` loader; `@resvg/resvg-js` and `rsvg-convert` backends; `lut3d`; real NVENC/VideoToolbox/QSV encodes (the user's Mac may use VideoToolbox and it worked for them); Windows path escaping.

### Tests (`test/core.test.js`)
Easing endpoints; keyframe expressions; interpolation (type-preserving, unknown var error); schema error collection + even dims; migration failure; timeline math; oversized transition rejection; `after:` chaining; strategy selection (pure-sequence, copy-concat, xfade, ducking); `-filter_complex_script` + `anullsrc` everywhere; segment-cache hash isolation; responsive 16:9/9:16; profile scaling; dry-run determinism; shorthand-hex regression; `fromJSON` round trip; integration smoke (auto-skips without ffmpeg). Dry-run tests use `caps: assumedCaps()` and `rasterizer: null` for determinism.

---

## 10. Bugs found by running (and fixed)

| # | Symptom | Cause | Fix |
|---|---|---|---|
| 1 | Brace-expansion `mkdir` made a junk folder | `/bin/sh` not bash | explicit loops |
| 2 | `gradients` filter error | endpoints outside frame; `speed=0` invalid | shrink gradient line to fit; `speed=0.00001` |
| 3 | `weight:"bold"` ignored with drawtext | no weight in drawtext | `auto` routes weight/rounded/rotation/letterSpacing/blur-shadow to SVG |
| 4 | Watermark with only `width` set appeared mid-screen | height defaulted to 100% of frame | one-dimension rule: other follows aspect ratio; `"auto"` supported |
| 5 | `pop` + `zoom-in` produced garbage | duplicate t=0 keyframes on `scale` | dedupe by `t`, later definition wins (presets on one property are not blended) |
| 6 | "Circle" mask looked like a pill | `%` width/height on different axes | template uses 560×560 px |
| 7 | Colour grading turned a dark-green photo bright green | `eq` is YUV-only | `lutrgb`/`hue` in yuva444p/`gblur` in gbrap |
| 8 | Still green after grading fix | `blend` multiplied YUV chroma planes | convert to `gbrp` around `blend` |
| 9 | `--dry-run` JSON truncated when piped | `process.exit()` before stdout flush | structured control flow, no exit on success |
| 10 | `node --test test/` failed | Node 22 needs glob | `test/*.test.js` in script |
| 11 | `#222` colours crashed ffmpeg | ffmpeg rejects 3/4-digit hex | `expandHex()` in `ffColor`/`cssColor` + regression test |
| 12 | `after:"box"` template error | referenced layer had no known duration | correct validation; template fixed with `duration: 4` |

---

## 11. Conversation timeline (what was delivered, in order)

1. **Plan validation + Phase 1 build:** project skeleton, all modules, templates 01–08, tests, README; packaged as `videoforge.zip` + `README.md`.
2. **User:** "run first example 01 → `/Users/suhel/Downloads/…`, give example code in `01-slideshow-kenburns.js`." Delivered `01-slideshow-kenburns.js` (+ refreshed zip) with Mac setup steps (`brew install ffmpeg node`, unzip, `node scripts/make-assets.js`, run). **User confirmed it worked.**
3. **User:** wants `example.js` to call any `templates/*.json`, "calling json in Composition as originally intended". Added `Composition.fromJSON/fromFile`, `ratio`/`size` pass-through in `plan()/render()`, wrote `example.js`, smoke-tested all six JSON templates, added a unit test; delivered `example.js` + refreshed zip.
4. **User error:** `TypeError: Composition.fromFile is not a function`. **Cause:** the user ran the new `example.js` against an old `src/composition.js` (only `example.js` had been downloaded separately). **Resolution given:** replace `src/composition.js` with the delivered `composition.js` (or re-extract the zip). Awaiting confirmation.
5. **User (now):** asked for this complete reference `.md`.

---

## 12. Known limitations / future work

**Known limits:** estimated text wrapping without a rasterizer; drawtext ignores rotation and `safe:true` clamps only the anchor; opacity keyframes use slow `geq`; single huge xfade graphs are memory heavy (hierarchical stitching needed); `-c copy` AAC join gaps; blend layers are full-frame-oriented; EXIF orientation of stills is whatever the ffmpeg build does; safe-zone presets are approximate; presets on the same property are not blended; rotation edges can look jagged (nearest/geq); validation is a mini-validator, not Zod.

**Not yet built:** SRT/ASS captions plugin, Lottie, waveform/chart plugins, two-pass loudnorm, GIF/WebM/audio-only profiles, hierarchical stitching, time-window sub-chunking of long single scenes, font-metric-based text measuring.

**Phase 2 suggestions:** a thin HTTP service around `prepare()`, `createPlan()`, `execute()` so a Bootstrap UI only exchanges IR JSON; previews via the `draft-480p-fast` profile and the chunk cache; plan JSON (`serializePlan`) as the UI's timeline model; per-chunk preview from `scene:<id>` steps; keep `schemaVersion` + `MIGRATIONS` as the compatibility contract for saved projects.

**Phase 3:** wrap the same Node core (Electron/Tauri for desktop; mobile needs a different ffmpeg packaging strategy), deferred by the user.

---

## 13. Quick start (for anyone picking this up)

```bash
brew install ffmpeg node                    # macOS; Linux: apt install ffmpeg nodejs
cd videoforge
node scripts/make-assets.js                 # sample media
npm test                                    # 17 tests
node example.js --list
node example.js 01 -p draft-480p-fast -o /tmp/t.mp4
node bin/vforge.js plan templates/04-vertical-social.json     # inspect the filtergraphs
node bin/vforge.js render templates/06-hundred-images.js --var count=100
```
**Authoring rule to preserve when extending:** never emit ffmpeg strings from the authoring layer; add behaviour as a layer plugin or compiler stage, bump `schemaVersion` only with a registered migration, and prove it with a `--dry-run` unit test plus one real render checked visually.
