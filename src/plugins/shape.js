import fs from 'node:fs';
import { registerLayer } from './registry.js';
import { boxSize, audioSrcDuration } from './common.js';
import { cssColor, ffColor, sha1, n, xmlEscape } from '../util.js';

export const SHAPES = ['rect', 'rounded-rect', 'circle', 'ellipse', 'svg'];

function svgFor(L, w, h, S) {
  const fill = cssColor(L.fill ?? '#ffffff'), sw = (L.strokeWidth ?? 0) * S, stroke = L.stroke ? cssColor(L.stroke) : 'none';
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
  const paint = `fill="${fill}" stroke="${stroke}" stroke-width="${sw}" opacity="${L.fillOpacity ?? 1}"`;
  switch (L.shape) {
    case 'rect': case 'rounded-rect': { const r = (L.radius ?? (L.shape === 'rect' ? 0 : 24)) * S; return `${head}<rect x="${sw / 2}" y="${sw / 2}" width="${w - sw}" height="${h - sw}" rx="${r}" ${paint}/></svg>`; }
    case 'circle': case 'ellipse': return `${head}<ellipse cx="${w / 2}" cy="${h / 2}" rx="${(w - sw) / 2}" ry="${(h - sw) / 2}" ${paint}/></svg>`;
    case 'svg': {
      const raw = L.svg ?? fs.readFileSync(L.src, 'utf8');
      return raw.replace(/<svg\b([^>]*)>/i, (_, attrs) => {
        const vb = /viewBox=/.test(attrs) ? '' : (() => { const ww = /\bwidth="([\d.]+)/.exec(attrs)?.[1], hh = /\bheight="([\d.]+)/.exec(attrs)?.[1]; return ww && hh ? ` viewBox="0 0 ${ww} ${hh}"` : ''; })();
        const clean = attrs.replace(/\s(width|height)="[^"]*"/g, '');
        return `<svg${clean}${vb} width="${w}" height="${h}">`;
      });
    }
    default: throw new Error(`Unknown shape "${L.shape}"`);
  }
}

registerLayer({
  type: 'shape',
  defaults: { shape: 'rect' },
  naturalDuration: audioSrcDuration,
  validate(L, err) {
    if (!SHAPES.includes(L.shape)) err('shape', `one of ${SHAPES.join(', ')}`);
    if (L.shape === 'svg' && !L.svg && !L.src) err('svg|src', 'inline markup (svg) or file (src) required');
    if (!L.width && !L.height && L.shape !== 'svg') err('width/height', 'give a size, e.g. width: 400, height: 120');
  },
  assets: () => [], // svg files are read directly
  build(L, ctx, { inputIndex: i, out }) {
    const { w, h } = boxSize(L, ctx), D = L.duration;
    const simple = L.shape === 'rect' && !L.radius && !L.strokeWidth && !ctx.rasterizer;
    if (simple) return { inputs: [], size: { w, h }, filters: [`color=c=${ffColor(L.fill ?? '#ffffff')}:s=${w}x${h}:r=${ctx.fps}:d=${n(D)},format=rgba[${out}]`] };
    const svg = svgFor(L, w, h, ctx.S), png = ctx.assetPath(sha1(svg), 'png');
    return {
      inputs: [{ args: ['-loop', '1', '-framerate', String(ctx.fps), '-t', n(D), '-i', png], path: png }],
      size: { w, h }, filters: [`[${i}:v]format=rgba[${out}]`],
      jobs: [{ path: png, produce: () => ctx.rasterize(svg, png) }],
    };
  },
});
