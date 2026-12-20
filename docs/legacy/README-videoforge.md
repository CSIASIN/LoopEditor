# videoforge (Phase 1: Node.js core + CLI)

Schema-first, layer/timeline video generator on top of FFmpeg.
You describe a video as **JSON** (or build it with the `Composition` class / generate it from PHP); a **render planner**
turns it into cached, inspectable FFmpeg runs. Nothing in the authoring layer ever concatenates an ffmpeg string.

```
Composition / JSON / PHP ──► validated IR (schemaVersion 1.0) ──► probe+normalize ──► timeline math
                                                                         │
                          ┌──────────────── Render Planner ◄─────────────┘
                          │  pure-sequence  → one concat-demuxer run (100 images)
                          │  chunked        → scene chunks (hash-cached) → copy-concat | xfade/acrossfade + globals + audio bus
                          ▼
                 -filter_complex_script files ──► ffmpeg            (--dry-run stops before this and prints everything)
```

Zero runtime dependencies (Node ≥ 18.3, ffmpeg ≥ 4.4 on PATH; tested on 6.1). `@resvg/resvg-js` is an *optional* rasterizer.

## Quick start

```bash
node scripts/make-assets.js                                   # sample images/clips/audio via ffmpeg lavfi
node bin/vforge.js templates                                  # list templates
node bin/vforge.js plan   templates/02-text-bg-image.json     # = --dry-run: resolved timeline + commands + filtergraphs
node bin/vforge.js render templates/02-text-bg-image.json -p draft-480p-fast
node bin/vforge.js render templates/05-product-promo.json --ratio 9:16 --var title="My Product" --var price='$49'
node bin/vforge.js render templates/06-hundred-images.js --var count=100   # programmatic: 100 images -> 1 video
node bin/vforge.js render templates/07-product-promo.php --vars data.json  # PHP emits the same JSON contract
npm test                                                       # 16 tests; 15 need no ffmpeg
```

## The IR (what every client speaks)

```jsonc
{
  "schemaVersion": "1.0",
  "variables": { "title": "Hello" },                       // {{title}} anywhere; CLI --var overrides
  "composition": { "width": 1920, "height": 1080, "fps": 30, "background": "#000",
                   "safeZone": "tiktok", "audio": { "loudnorm": -14 } },
  "scenes": [                                              // horizontal sequence
    { "id": "intro", "duration": 3,                        // or "auto" (derived from layers)
      "transition": { "type": "fade", "duration": 0.5 },   // transition INTO this scene (xfade + acrossfade)
      "layers": [ { "type": "bg", … }, { "type": "text", … } ] }   // stacked layers (zIndex, start, after:<id>)
  ],
  "global": [ { "type": "image", "src": "logo.png", "duration": "end" },            // persistent tracks
              { "type": "audio", "src": "bgm.mp3", "role": "music" } ]              // auto-ducked under speech
}
```

Authoring API (same output as the JSON):

```js
const c = new Composition({ width: 1080, height: 1920, fps: 30 });
c.layer('image', { src: 'a.jpg', duration: 3, motion: 'ken-burns' });   // each call = one more scene in the sequence
c.layer('text',  { text: 'Hi', duration: 2, transition: { type: 'fade', duration: .4 } });
c.scene({ duration: 4 }, [ { type: 'bg', color: '#222' }, { type: 'text', text: 'stacked', position: 'bottom-center' } ]);
c.global({ type: 'audio', src: 'bgm.mp3', role: 'music' });
await c.render({ out: 'out.mp4', profile: 'final-1080p-hq' });          // or { dryRun: true } -> { plan }
```

### Common layer options
| option | meaning |
|---|---|
| `type` | `text` `image` `video` `bg` `shape` `audio` (+ your plugins) |
| `start`, `after:id`, `gap`, `duration` | timing inside the scene (`duration`: seconds · `"auto"` · `"end"` for globals). No duration → media length, else audio length, else scene length |
| `width`,`height` | px, `"50%"`, `"auto"`. Default 100% of the composition (if only one is given on image/video, the other follows aspect ratio) |
| `x`,`y`,`anchor` / `position`,`margin` | px · % · `"bottom-center"` etc. `safe:true` clamps into the composition's safe zone |
| `scale`,`rotation`,`opacity`,`zIndex` | static values |
| `animation` | `{in:[fade-in,slide-up|down|left|right,pop], out:[fade-out,slide-*], during:[zoom-in,zoom-out], inDuration, outDuration, easing}` |
| `keyframes` | `{x|y|scale|rotation|opacity: [{t, v, ease}]}`; `t` seconds or `"50%"`; ease = `linear ease ease-in ease-out ease-in-out cubic-bezier(a,b,c,d)` |
| `fit`,`fitColor`,`focal` | `cover` `contain` `blur-fill` `fill` `none` (image/video) |
| `blend` | `screen multiply overlay softlight addition lighten darken` |
| `mask` | `{shape:'circle'}` or `{shape:'rounded', radius}` |
| `filters` | `brightness contrast gamma saturation hue grayscale blur lut` |
| `audio` | `{src, volume (0.5 or "-6dB"), fadeIn, fadeOut, overflow, duration, in, role, duck}` |
| `overflow` | `trim · loop · freeze (video) · pad-silence (audio) · fit-speed` |

Type-specific: **text** `text font fontFile size color weight align lineHeight maxWidth stroke shadow background uppercase renderer(auto|drawtext|svg)` ·
**image** `src motion('ken-burns' | {zoom,pan,direction})` · **video** `src in overflow` · **bg** `color | gradient{colors[2],angle}` ·
**shape** `shape(rect|rounded-rect|circle|ellipse|svg) fill stroke strokeWidth radius svg|src` · **audio** `src role(voice|music|sfx) volume fadeIn fadeOut duck`.

## Planner behaviour (visible in `--dry-run` → `strategy`, `reasons`, `steps[]`)

| situation | strategy |
|---|---|
| N plain images, same fit, no transitions/audio/effects | `pure-sequence`: ONE ffmpeg run via concat demuxer |
| anything else | `chunked`: each scene → intermediate mp4 named by a content hash |
| …and no transitions/globals/loudnorm | final = `concat -c copy` (no re-encode) |
| …transitions | final = `xfade` + `acrossfade` chain; start(i) = end(i-1) − overlap(i) |
| …globals / loudnorm | watermark overlay, global audio bus: volume → **sidechain ducking** of music → `loudnorm` to −14 LUFS |

Total duration = Σ scene durations − Σ transition overlaps (unit-tested; verified against real output).
Editing slide #47 changes exactly one hash → 99 chunks are reused (tested). Chunks are written atomically (`.part.mp4` → rename).

**Probe & normalise:** ffprobe supplies real duration/size/fps/audio; filters enforce constant fps (kills VFR), SAR=1, autorotate (ffmpeg default),
RGBA internally, `yuv420p` output, even dimensions (auto-rounded), and every scene gets a silent `anullsrc` bed so mixed silent/audio clips never break concat.

**Render profiles:** `draft-480p-fast`, `preview-720p`, `final-1080p-hq`, `social-1080p` (shortSide scales px *and* % layouts).
Hardware H.264 (NVENC / VideoToolbox / QSV) is used only if a 1-frame test encode succeeds; otherwise libx264.

## Writing a layer plugin (zero core edits)

```js
import { registerLayer } from 'videoforge';
registerLayer({
  type: 'countdown',
  defaults: { from: 5 },
  validate(L, err) { if (L.from < 1) err('from', '>= 1'); },
  build(L, ctx, { out }) {            // return filters that end in [out]; compiler handles position/animation/blend/mask/audio
    return { inputs: [], size: { w: ctx.W, h: ctx.H },
      filters: [`color=c=black@0:s=${ctx.W}x${ctx.H}:r=${ctx.fps}:d=${L.duration},format=rgba,drawtext=text='%{eif\\:${L.from}-t\\:d}':fontsize=200:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2[${out}]`] };
  },
});
```
Contract: `type, kind, defaults, validate(), assets(), naturalDuration(), build()`. Migrations live in `schema.js → MIGRATIONS` (key = version migrated *from*).

## Honest status

**Verified by running here (ffmpeg 6.1.1, with frame-by-frame visual inspection):** all templates 01–06 and 08; xfade/acrossfade overlap math;
loudnorm (−14.1 LUFS measured); Ken Burns; blur-fill; mask; multiply blend; keyframes incl. cubic-bezier; rasterized text/shapes (ffmpeg-librsvg backend);
mixed-size images through the concat demuxer; mixed fps/silent clips; chunk caching; `--ratio` retargeting; HW-encoder fallback; safe-zone debug overlay.

**Written but NOT exercised here:** the `.php` loader (no PHP in the sandbox), `@resvg/resvg-js` and `rsvg-convert` backends, `lut3d`, NVENC/VideoToolbox/QSV encoding, Windows path escaping.

**Known limitations (deliberate Phase-1 trade-offs):**
- Text wrapping without a rasterizer uses a ~0.52em/char estimate (no font metrics). `weight`, `letterSpacing`, rounded text boxes, blurred shadows and rotation route to the SVG renderer automatically.
- `drawtext` text ignores rotation, and static `safe:true` clamps only the *anchor point* for it.
- `opacity` keyframes use `geq` (slow); prefer `fade-in/out` presets, which use the fast alpha-fade filter.
- A single final xfade graph with ~100+ inputs works but is memory-hungry; hierarchical stitching is Phase-2 work.
- `concat -c copy` of AAC chunks can leave a few ms of priming gap at joins.
- Blend layers get a full-frame canvas (intended for full-frame media like light leaks/grain, not small stickers).
- EXIF orientation on stills is whatever your ffmpeg build applies; no explicit handling yet.
- Safe-zone presets are approximate; tune to the platforms' current specs.
- Validation is a small built-in validator (offline sandbox). All schema logic is in `src/schema.js` if you want to swap in Zod.
- Not yet built: SRT captions, Lottie, waveform/chart plugins, two-pass loudnorm, audio-only/GIF/WebM profiles.
