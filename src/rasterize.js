import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
const run = promisify(execFile);

/**
 * Rasterization pre-pass: SVG string -> transparent PNG at exact pixel size.
 * Backends (first available wins): @resvg/resvg-js (optional npm dep), rsvg-convert, ffmpeg's librsvg decoder.
 */
export async function pickRasterizer(caps) {
  try { await import('@resvg/resvg-js'); return 'resvg'; } catch { /* not installed */ }
  try { await run('rsvg-convert', ['--version']); return 'rsvg-convert'; } catch { /* no CLI */ }
  if (caps?.librsvg) return 'ffmpeg-librsvg';
  return null;
}

export async function svgToPng(svg, outPng, { kind, ffmpeg = 'ffmpeg' }) {
  fs.mkdirSync(path.dirname(outPng), { recursive: true });
  if (kind === 'resvg') {
    const { Resvg } = await import('@resvg/resvg-js');
    fs.writeFileSync(outPng, new Resvg(svg, { font: { loadSystemFonts: true } }).render().asPng());
  } else {
    const tmp = outPng.replace(/\.png$/, '.svg');
    fs.writeFileSync(tmp, svg);
    if (kind === 'rsvg-convert') await run('rsvg-convert', ['-o', outPng, tmp]);
    else if (kind === 'ffmpeg-librsvg') await run(ffmpeg, ['-y', '-v', 'error', '-i', tmp, '-frames:v', '1', '-pix_fmt', 'rgba', outPng]);
    else throw new Error('No SVG rasterizer available. Install @resvg/resvg-js, librsvg (rsvg-convert) or an ffmpeg built with --enable-librsvg.');
  }
}
