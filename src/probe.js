import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
const run = promisify(execFile);

const IMG = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.tif', '.tiff', '.gif', '.svg']);
const AUD = new Set(['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg', '.opus']);
const frac = (s) => { if (!s) return 0; const [a, b = 1] = s.split('/').map(Number); return b ? a / b : 0; };

/** Real metadata via ffprobe; normalised to what the compiler needs (displayed size AFTER rotation + SAR). */
export async function ffprobe(file, { ffprobe: bin = 'ffprobe' } = {}) {
  const { stdout } = await run(bin, ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file], { maxBuffer: 1 << 24 });
  const j = JSON.parse(stdout);
  const v = j.streams.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1) ?? j.streams.find((s) => s.codec_type === 'video');
  const a = j.streams.find((s) => s.codec_type === 'audio');
  const st = fs.existsSync(file) ? fs.statSync(file) : null;
  const meta = { path: file, size: st?.size, mtimeMs: st?.mtimeMs, hasAudio: !!a, hasVideo: !!v, assumed: false };
  if (a) Object.assign(meta, { sampleRate: +a.sample_rate, channels: a.channels });
  if (v) {
    const rot = Number(v.side_data_list?.find((s) => 'rotation' in s)?.rotation ?? v.tags?.rotate ?? 0);
    const swap = Math.abs(rot) % 180 === 90;
    const [sn, sd] = (v.sample_aspect_ratio && v.sample_aspect_ratio !== 'N/A' ? v.sample_aspect_ratio : '1:1').split(':').map(Number);
    let w = v.width * (sn && sd ? sn / sd : 1), h = v.height;
    if (swap) [w, h] = [h, w];
    const avg = frac(v.avg_frame_rate), r = frac(v.r_frame_rate);
    const isImage = /image2|_pipe|png|jpeg|webp|tiff|bmp|svg/.test(j.format.format_name) || (!a && !v.nb_frames) || ['png', 'mjpeg', 'bmp', 'tiff', 'webp', 'svg'].includes(v.codec_name) && j.format.duration === undefined;
    Object.assign(meta, { kind: isImage ? 'image' : 'video', width: Math.round(w), height: Math.round(h), rotation: rot, fps: avg || r || 30, vfr: !!(avg && r && Math.abs(avg - r) / r > 0.01), codec: v.codec_name });
  } else meta.kind = 'audio';
  meta.duration = Number(j.format.duration ?? v?.duration ?? a?.duration ?? 0);
  return meta;
}

/** Placeholder metadata so --dry-run works with files that do not exist yet. */
export function assumeMeta(file) {
  const ext = path.extname(file).toLowerCase();
  if (IMG.has(ext)) return { path: file, kind: 'image', width: 1920, height: 1080, duration: 0, fps: 30, hasAudio: false, hasVideo: true, assumed: true };
  if (AUD.has(ext)) return { path: file, kind: 'audio', duration: 30, hasAudio: true, hasVideo: false, assumed: true };
  return { path: file, kind: 'video', width: 1920, height: 1080, fps: 30, duration: 5, hasAudio: true, hasVideo: true, assumed: true };
}

export async function probeAll(files, { probeFn = ffprobe, assume = false } = {}) {
  const map = new Map();
  await Promise.all([...new Set(files)].map(async (f) => {
    if (/^https?:\/\//.test(f) || fs.existsSync(f)) {
      try { map.set(f, await probeFn(f)); return; } catch (e) { if (!assume) throw new Error(`ffprobe failed for ${f}: ${e.message}`); }
    } else if (!assume) throw new Error(`Asset not found: ${f}`);
    map.set(f, assumeMeta(f));
  }));
  return map;
}
