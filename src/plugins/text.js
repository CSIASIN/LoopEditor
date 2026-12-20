import { registerLayer } from './registry.js';
import { len, anchorOf } from '../units.js';
import { ffColor, cssColor, fpath, q, sha1, n, xmlEscape } from '../util.js';
import { audioSrcDuration } from './common.js';

/** Approximate word-wrap (no font metrics available without a rasterizer): ~0.52em/char, 0.58em bold. */
export function wrapText(text, maxPx, size, bold = false) {
  const maxChars = Math.max(4, Math.floor(maxPx / (size * (bold ? 0.58 : 0.52))));
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if ((line + ' ' + word).trim().length > maxChars && line) { out.push(line); line = word; } else line = (line + ' ' + word).trim();
    }
    out.push(line);
  }
  return out;
}

registerLayer({
  type: 'text',
  // renderer: 'drawtext' (fast path, simple labels) | 'svg' (rasterised, rich styling, rotation, rounded boxes) | 'auto'
  defaults: { size: 64, color: '#ffffff', align: 'center', lineHeight: 1.2, renderer: 'auto', maxWidth: '90%' },
  validate(L, err) {
    if (L.text === undefined || L.text === '') err('text', 'required');
    if (!['left', 'center', 'right'].includes(L.align)) err('align', 'left | center | right');
    if (!['auto', 'drawtext', 'svg'].includes(L.renderer)) err('renderer', 'auto | drawtext | svg');
  },
  naturalDuration: audioSrcDuration,
  build(L, ctx, { inputIndex: i, out, pos }) {
    const D = L.duration, size = Math.round(L.size * ctx.S), text = L.uppercase ? String(L.text).toUpperCase() : String(L.text);
    const maxW = len(L.width ?? L.maxWidth, ctx.W, ctx.S);
    const lines = wrapText(text, maxW, size, /bold|[6-9]00/.test(String(L.weight ?? '')));
    const rich = (L.weight && L.weight !== 'normal') || L.background?.radius || L.rotation || L.keyframes?.rotation || L.letterSpacing || L.shadow?.blur;
    let renderer = L.renderer;
    if (renderer === 'auto') renderer = rich && ctx.rasterizer ? 'svg' : 'drawtext';
    if (renderer === 'svg' && !ctx.rasterizer) { ctx.warn(`text layer "${L.id}": no SVG rasterizer found, falling back to drawtext`); renderer = 'drawtext'; }

    if (renderer === 'svg') {
      const pad = (L.background?.padding ?? 0) * ctx.S, lh = size * L.lineHeight;
      const w = Math.round(maxW), h = Math.round(lines.length * lh + pad * 2 + size * 0.3);
      const tx = L.align === 'left' ? pad : L.align === 'right' ? w - pad : w / 2;
      const anchor = { left: 'start', center: 'middle', right: 'end' }[L.align];
      const style = `font-family="${xmlEscape(L.font ?? 'sans-serif')}" font-size="${size}" font-weight="${L.weight ?? 'normal'}" text-anchor="${anchor}" letter-spacing="${(L.letterSpacing ?? 0) * ctx.S}"`;
      const tspans = (dx = 0, dy = 0) => lines.map((l, k) => `<text x="${tx + dx}" y="${pad + size * 0.85 + k * lh + dy}" ${style}`).map((t, k) => ({ t, l: lines[k] }));
      let body = '';
      if (L.background) body += `<rect x="0" y="0" width="${w}" height="${h}" rx="${(L.background.radius ?? 0) * ctx.S}" fill="${cssColor(L.background.color ?? '#00000099')}"/>`;
      if (L.shadow) { const s = L.shadow, f = s.blur ? ` filter="url(#sh)"` : '';
        if (s.blur) body += `<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${s.blur * ctx.S}"/></filter></defs>`;
        body += tspans((s.x ?? 4) * ctx.S, (s.y ?? 4) * ctx.S).map(({ t, l }) => `${t} fill="${cssColor(s.color ?? '#000000aa')}"${f}>${xmlEscape(l)}</text>`).join(''); }
      const stroke = L.stroke ? ` stroke="${cssColor(L.stroke.color)}" stroke-width="${(L.stroke.width ?? 2) * ctx.S * 2}" stroke-linejoin="round" paint-order="stroke"` : '';
      body += tspans().map(({ t, l }) => `${t} fill="${cssColor(L.color)}"${stroke}>${xmlEscape(l)}</text>`).join('');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
      const png = ctx.assetPath(sha1(svg), 'png');
      return {
        inputs: [{ args: ['-loop', '1', '-framerate', String(ctx.fps), '-t', n(D), '-i', png], path: png }],
        size: { w, h }, filters: [`[${i}:v]format=rgba[${out}]`],
        jobs: [{ path: png, produce: () => ctx.rasterize(svg, png) }],
      };
    }

    // ---- drawtext fast path: draws on a transparent full-frame canvas, positioned by expressions ----
    if (L.rotation || L.keyframes?.rotation) ctx.warn(`text layer "${L.id}": rotation needs renderer "svg"; ignored with drawtext`);
    const [ax, ay] = anchorOf(L.anchor);
    const file = ctx.assetPath(sha1([text, maxW, size]), 'txt');
    const o = [`textfile=${q(fpath(file))}`, 'reload=0', `fontsize=${size * 1}`, `fontcolor=${ffColor(L.color)}`,
      `x='${pos.x}-text_w*${n(ax)}'`, `y='${pos.y}-text_h*${n(ay)}'`, `line_spacing=${n(size * (L.lineHeight - 1))}`];
    if (L.fontFile) o.unshift(`fontfile=${q(fpath(L.fontFile))}`); else if (L.font) o.unshift(`font=${q(L.font)}`);
    if (ctx.caps.major >= 6) o.push(`text_align=${{ left: 'L', center: 'C', right: 'R' }[L.align]}`);
    if (L.stroke) o.push(`borderw=${n((L.stroke.width ?? 2) * ctx.S)}`, `bordercolor=${ffColor(L.stroke.color)}`);
    if (L.shadow) o.push(`shadowx=${n((L.shadow.x ?? 3) * ctx.S)}`, `shadowy=${n((L.shadow.y ?? 3) * ctx.S)}`, `shadowcolor=${ffColor(L.shadow.color ?? '#000000aa')}`);
    if (L.background) o.push('box=1', `boxcolor=${ffColor(L.background.color ?? '#00000099')}`, `boxborderw=${n((L.background.padding ?? 12) * ctx.S)}`);
    return {
      inputs: [], size: { w: ctx.W, h: ctx.H }, selfPositioned: true,
      files: [{ path: file, content: lines.join('\n') }],
      filters: [`color=c=black@0:s=${ctx.W}x${ctx.H}:r=${ctx.fps}:d=${n(D)},format=rgba,drawtext=${o.join(':')}[${out}]`],
    };
  },
});
