import { getLayer } from './plugins/index.js';
import { anchorOf, len, safeRect } from './units.js';
import { resolveAnimation } from './animation.js';
import { keyframeExpr } from './easing.js';
import { audioChain, silence, mix, buildFinalAudio, SR } from './audio.js';
import { n, q, fpath, ffColor } from './util.js';

const BLEND_FILL = { screen: 'black', addition: 'black', lighten: 'black', multiply: 'white', darken: 'white', overlay: 'gray', softlight: 'gray', normal: 'black' };
const asExpr = (v) => (typeof v === 'number' ? n(v) : `(${v})`);
const num = (v) => (typeof v === 'number' ? v : null);

/** Layer -> base px state (x/y = anchor point position). Handles position shorthand + margin + safe zones. */
export function baseState(L, ctx) {
  const [ax, ay] = anchorOf(L.anchor);
  let x = len(L.x, ctx.W, ctx.S), y = len(L.y, ctx.H, ctx.S);
  if (L.position) {
    const m = len(L.margin ?? 0, Math.min(ctx.W, ctx.H), ctx.S);
    x = L.x === '50%' || L.x === undefined ? (ax === 0 ? m : ax === 1 ? ctx.W - m : ctx.W / 2) : x;
    y = L.y === '50%' || L.y === undefined ? (ay === 0 ? m : ay === 1 ? ctx.H - m : ctx.H / 2) : y;
  }
  if (L.safe && ctx.safe) { // clamp the anchor point into the platform-safe rectangle
    const s = ctx.safe; x = Math.min(s.r, Math.max(s.l, x)); y = Math.min(s.b, Math.max(s.t, y));
  }
  return { x, y, scale: L.scale, rotation: L.rotation, opacity: L.opacity, ax, ay };
}

/**
 * Compile one set of layers (a scene's, or the global pass') onto a base video label.
 * Returns inputs/filters + per-layer processed audio labels. Pure function: no I/O.
 */
export function compileLayerSet({ layers, ctx, inputBase = 0, baseLabel, prefix, overlayFormat = 'auto', canvasDuration }) {
  const R = { inputs: [], filters: [], audio: [], files: [], jobs: [], vlabel: baseLabel };
  const ordered = layers.map((l, i) => [l, i]).sort((a, b) => a[0].zIndex - b[0].zIndex || a[1] - b[1]).map((x) => x[0]);
  let k = 0, cur = baseLabel;

  for (const L of ordered) {
    const plugin = getLayer(L.type), uid = `${prefix}${k++}`, D = L.duration, t0 = L.start, t1 = L.start + D;
    let built = null;

    if (plugin.kind === 'visual') {
      const b = baseState(L, ctx);
      const { tracks, fades } = resolveAnimation(L, b, ctx, D);
      const ex = (prop, base, tv) => (tracks[prop] ? keyframeExpr(tracks[prop], tv) : base);
      const local = ex; // expressions in layer-local time `t` (filters before the setpts shift)
      const timeline = (prop, base) => ex(prop, base, `(t-${n(t0)})`); // overlay runs on timeline time
      const pos = { x: asExpr(local('x', b.x, 't')), y: asExpr(local('y', b.y, 't')) };

      built = plugin.build(L, ctx, { inputIndex: inputBase + R.inputs.length, out: `${uid}c`, uid, pos });
      R.inputs.push(...built.inputs); R.filters.push(...built.filters); R.files.push(...(built.files ?? [])); R.jobs.push(...(built.jobs ?? []));
      const { w: w0, h: h0 } = built.size;

      // ---- common per-layer processing on the content stream (RGBA) ----
      const c = [];
      const f = L.filters ?? {};
      // Grading is done in the colour space each filter is actually correct in (eq on planar RGB gives wrong colours):
      //   lutrgb (RGBA) for brightness/contrast/gamma · hue in yuva444p for saturation/hue · gbrap for blur · lut3d for LUTs
      if (f.brightness !== undefined || f.contrast !== undefined || f.gamma !== undefined) {
        const e = `clip(pow(clip((val/maxval-0.5)*${n(f.contrast ?? 1)}+0.5+${n(f.brightness ?? 0)},0,1),${n(1 / (f.gamma ?? 1))}),0,1)*maxval`;
        c.push(`lutrgb=r='${e}':g='${e}':b='${e}'`);
      }
      const sat = f.grayscale ? 0 : f.saturation;
      if (sat !== undefined || f.hue !== undefined) c.push('format=yuva444p', `hue=s=${n(sat ?? 1)}:h=${n(f.hue ?? 0)}`, 'format=rgba');
      if (f.lut) c.push(`lut3d=file=${q(fpath(f.lut))}`);
      if (f.blur) c.push('format=gbrap', `gblur=sigma=${n(f.blur * ctx.S)}`, 'format=rgba');
      if (L.mask) {
        const r = L.mask.shape === 'circle' ? 'min(W,H)/2' : n((L.mask.radius ?? 24) * ctx.S);
        const rr = `min(${r},min(W,H)/2)`;
        c.push('format=gbrap', `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*if(lte(hypot(max(abs(X-W/2)-(W/2-${rr}),0),max(abs(Y-H/2)-(H/2-${rr}),0)),${rr}),1,0)'`, 'format=rgba');
      }
      // opacity: fades use the fast alpha-fade filter; arbitrary keyframes fall back to geq
      if (tracks.opacity) c.push('format=gbrap', `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*clip(${asExpr(keyframeExpr(tracks.opacity, 'T'))},0,1)'`, 'format=rgba');
      else if (b.opacity < 1) c.push(`colorchannelmixer=aa=${n(b.opacity)}`);
      if (fades.in) c.push(`fade=t=in:st=0:d=${n(fades.in)}:alpha=1`);
      if (fades.out) c.push(`fade=t=out:st=${n(Math.max(0, D - fades.out))}:d=${n(fades.out)}:alpha=1`);

      // rotation (about the layer centre) then scale; skipped when the plugin positions itself (drawtext)
      let scaleX = b.scale;
      if (!built.selfPositioned) {
        const rot = tracks.rotation ? keyframeExpr(tracks.rotation, 't') : b.rotation;
        if (tracks.rotation) c.push(`rotate=a='(${asExpr(rot)})*PI/180':ow='hypot(iw,ih)':oh='hypot(iw,ih)':c=none`);
        else if (b.rotation) c.push(`rotate=a=${n(b.rotation)}*PI/180:ow='rotw(${n(b.rotation)}*PI/180)':oh='roth(${n(b.rotation)}*PI/180)':c=none`);
        if (tracks.scale) { scaleX = keyframeExpr(tracks.scale, '(t)'); c.push(`scale=w='max(2,iw*${asExpr(scaleX)})':h='max(2,ih*${asExpr(scaleX)})':eval=frame`); }
        else if (b.scale !== 1) c.push(`scale=w='max(2,iw*${n(b.scale)})':h='max(2,ih*${n(b.scale)})'`);
      }
      c.push(`setpts=PTS-STARTPTS+${n(t0)}/TB`);
      R.filters.push(`[${uid}c]${c.join(',')}[${uid}l]`);

      // ---- placement: x,y are the layer CENTRE minus half the (possibly animated/rotated) canvas ----
      let ox = '0', oy = '0';
      if (!built.selfPositioned) {
        const X = tracks.x ? asExpr(keyframeExpr(tracks.x.map((kf) => kf), `(t-${n(t0)})`)) : n(b.x);
        const Y = tracks.y ? asExpr(keyframeExpr(tracks.y, `(t-${n(t0)})`)) : n(b.y);
        const S = tracks.scale ? asExpr(keyframeExpr(tracks.scale, `(t-${n(t0)})`)) : n(b.scale);
        ox = `${X}+${n(0.5 - b.ax)}*${n(w0)}*${S}-w/2`; oy = `${Y}+${n(0.5 - b.ay)}*${n(h0)}*${S}-h/2`;
      }
      const en = `enable='between(t,${n(t0)},${n(t1)})'`;
      if (L.blend && L.blend !== 'normal') {
        R.filters.push(`color=c=${BLEND_FILL[L.blend]}:s=${ctx.W}x${ctx.H}:r=${ctx.fps}:d=${n(canvasDuration)},format=rgba[${uid}bg]`);
        R.filters.push(`[${uid}bg][${uid}l]overlay=x='${ox}':y='${oy}':eof_action=pass:format=auto[${uid}bl]`);
        // blend modes operate per plane: they are only correct in RGB, so convert around the blend
        R.filters.push(`[${cur}]format=gbrp[${uid}ba]`, `[${uid}bl]format=gbrp[${uid}bb]`);
        R.filters.push(`[${uid}ba][${uid}bb]blend=all_mode=${L.blend}:${en},format=${overlayFormat === 'yuv444' ? 'yuv444p' : 'yuv420p'}[${uid}o]`);
      } else {
        R.filters.push(`[${cur}][${uid}l]overlay=x='${ox}':y='${oy}':eof_action=pass:format=${overlayFormat}:${en}[${uid}o]`);
      }
      cur = `${uid}o`;
    }

    // ---- audio of this layer (own audio stream of a video, or an explicit audio.src) ----
    const a = L.audio;
    if (a && a.enabled !== false) {
      let src = null;
      if (a.src) {
        const m = ctx.probe(a.src), loop = (a.overflow ?? 'pad-silence') === 'loop';
        if (m.hasAudio !== false) {
          const idx = inputBase + R.inputs.length, sd = Math.max(0.04, m.duration - (a.in ?? 0));
          R.inputs.push({ args: [...(loop ? ['-stream_loop', '-1'] : []), ...(a.in ? ['-ss', n(a.in)] : []), '-t', n(loop ? D : Math.min(D, sd)), '-i', a.src], path: a.src });
          src = { index: idx, duration: sd, overflow: a.overflow };
        }
      } else if (built?.ownAudio) src = built.ownAudio;
      if (src) {
        R.filters.push(audioChain({ inL: `${src.index}:a`, outL: `${uid}a`, srcDur: src.duration, D, start: t0, a: { ...a, overflow: src.overflow ?? a.overflow } }));
        R.audio.push({ label: `${uid}a`, role: a.role ?? 'sfx', duck: a.duck });
      }
    } else if (built?.ownAudio) { // video's own audio, no explicit audio options
      const s = built.ownAudio;
      R.filters.push(audioChain({ inL: `${s.index}:a`, outL: `${uid}a`, srcDur: s.duration, D, start: t0, a: { overflow: s.overflow } }));
      R.audio.push({ label: `${uid}a`, role: 'sfx', duck: null });
    }
  }
  R.vlabel = cur;
  return R;
}

export function safeFor(ctx) { return ctx.comp.safeZone && ctx.comp.safeZone !== 'none' ? safeRect(ctx.comp.safeZone, ctx.W, ctx.H) : null; }

/** One scene -> filtergraph producing [vout][aout] of exactly scene.duration. */
export function compileScene(scene, ctx) {
  const { W, H, fps } = ctx, D = scene.duration;
  const bg = scene.background ?? ctx.comp.background;
  const L = compileLayerSet({ layers: scene.layers, ctx, baseLabel: 'base', prefix: 'l', overlayFormat: 'yuv444', canvasDuration: D });
  const f = [`color=c=${ffColor(bg)}:s=${W}x${H}:r=${fps}:d=${n(D)},format=yuv444p[base]`, ...L.filters];
  let v = L.vlabel;
  if (ctx.comp.debugSafeZone && ctx.safe) {
    const s = ctx.safe;
    f.push(`[${v}]drawbox=x=0:y=0:w=${W}:h=${Math.round(s.t)}:color=red@0.25:t=fill,drawbox=x=0:y=${Math.round(s.b)}:w=${W}:h=${H - Math.round(s.b)}:color=red@0.25:t=fill,` +
      `drawbox=x=0:y=0:w=${Math.round(s.l)}:h=${H}:color=red@0.25:t=fill,drawbox=x=${Math.round(s.r)}:y=0:w=${W - Math.round(s.r)}:h=${H}:color=red@0.25:t=fill[dbg]`); v = 'dbg';
  }
  f.push(`[${v}]format=yuv420p,setsar=1[vout]`);
  // audio: silent bed guarantees a stream even when no layer has audio (no more concat failures)
  f.push(silence('sil', D));
  if (L.audio.length) { f.push(mix(['sil', ...L.audio.map((a) => a.label)], 'amx')); f.push(`[amx]atrim=0:${n(D)},asetpts=PTS-STARTPTS[aout]`); }
  else f.push('[sil]anull[aout]');
  return { inputs: L.inputs, script: f.join(';\n'), files: L.files, jobs: L.jobs, maps: ['[vout]', '[aout]'] };
}

/**
 * Final pass: stitch chunk files (xfade/acrossfade where scenes overlap, concat otherwise),
 * then global layers, global audio bus (ducking, loudnorm).
 * mode 'chain': inputs are the scene chunks; 'concat': input 0 is a concat-demuxer list.
 */
export function compileFinal(tl, chunkPaths, ctx, mode) {
  const f = [], inputs = [];
  let v, a;
  if (mode === 'concat') { inputs.push({ args: ['-f', 'concat', '-safe', '0', '-i', ctx.concatList], path: ctx.concatList }); v = '0:v'; a = '0:a'; }
  else {
    chunkPaths.forEach((p) => inputs.push({ args: ['-i', p], path: p }));
    v = '0:v'; a = '0:a';
    for (let i = 1; i < chunkPaths.length; i++) {
      const tr = tl.scenes[i].transitionIn, nv = `xv${i}`, na = `xa${i}`;
      if (tr) { f.push(`[${v}][${i}:v]xfade=transition=${tr.type}:duration=${n(tr.duration)}:offset=${n(tl.scenes[i].start)}[${nv}]`);
        f.push(`[${a}][${i}:a]acrossfade=d=${n(tr.duration)}:c1=tri:c2=tri[${na}]`); }
      else { f.push(`[${v}][${i}:v]concat=n=2:v=1:a=0[${nv}]`); f.push(`[${a}][${i}:a]concat=n=2:v=0:a=1[${na}]`); }
      v = nv; a = na;
    }
  }
  const G = compileLayerSet({ layers: tl.globals, ctx, inputBase: inputs.length, baseLabel: v, prefix: 'g', overlayFormat: 'auto', canvasDuration: tl.total });
  inputs.push(...G.inputs); f.push(...G.filters);
  f.push(`[${G.vlabel}]format=yuv420p,setsar=1[vout]`);
  f.push(...buildFinalAudio({ mainLabel: a.replace(':', '_') === a ? a : (f.push(`[${a}]anull[mainA]`), 'mainA'), globals: G.audio, loudnorm: ctx.loudnorm }));
  return { inputs, script: f.join(';\n'), files: G.files, jobs: G.jobs, maps: ['[vout]', '[aout]'] };
}
