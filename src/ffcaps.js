import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
let cached;

/** Detect ffmpeg version, key filters, librsvg and hardware H.264 encoders (verified by a 1-frame test encode). */
export async function detectCaps({ ffmpeg = 'ffmpeg', testHw = true } = {}) {
  if (cached) return cached;
  const caps = { available: false, version: null, major: 99, librsvg: false, filters: new Set(), hw: [] };
  try {
    const v = (await run(ffmpeg, ['-hide_banner', '-version'])).stdout;
    caps.available = true;
    caps.version = /version (\S+)/.exec(v)?.[1] ?? null;
    caps.major = parseInt(/(\d+)\./.exec(caps.version ?? '')?.[1] ?? '99', 10);
    caps.librsvg = /--enable-librsvg/.test(v);
    const f = (await run(ffmpeg, ['-hide_banner', '-filters'])).stdout;
    for (const line of f.split('\n')) { const m = /^\s*[T.][S.][C.]\s+(\S+)/.exec(line); if (m) caps.filters.add(m[1]); }
    if (testHw) {
      const enc = (await run(ffmpeg, ['-hide_banner', '-encoders'])).stdout;
      for (const e of ['h264_nvenc', 'h264_videotoolbox', 'h264_qsv']) {
        if (!enc.includes(e)) continue;
        try { await run(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=256x256:d=0.1', '-frames:v', '1', '-c:v', e, '-f', 'null', '-']); caps.hw.push(e); } catch { /* encoder compiled in but no device */ }
      }
    }
  } catch { /* ffmpeg missing: dry-run still works with assumed caps */ }
  cached = caps;
  return caps;
}
export const assumedCaps = () => ({ available: false, version: 'assumed', major: 6, librsvg: false, filters: new Set(), hw: [] });
