import path from 'node:path';

/**
 * Render profiles = encoding intent, separate from the composition.
 * shortSide: render so that min(width,height) == shortSide (everything scales, % and px alike).
 */
export const PROFILES = {
  'draft-480p-fast': { shortSide: 480, preset: 'ultrafast', crf: 30, hw: false, audioBitrate: '96k', intermediateCrf: 28 },
  'preview-720p': { shortSide: 720, preset: 'veryfast', crf: 26, hw: 'auto', audioBitrate: '128k', intermediateCrf: 22 },
  'final-1080p-hq': { shortSide: null, preset: 'slow', crf: 18, hw: 'auto', audioBitrate: '192k', intermediateCrf: 14 },
  'social-1080p': { shortSide: 1080, preset: 'medium', crf: 20, hw: 'auto', audioBitrate: '192k', intermediateCrf: 16, loudnorm: -14 },
  'audio-only': { shortSide: null, audioOnly: true, audioBitrate: '192k' },
};
export function getProfile(name = 'final-1080p-hq') {
  const p = PROFILES[name];
  if (!p) throw new Error(`Unknown profile "${name}". Available: ${Object.keys(PROFILES).join(', ')}`);
  return { name, ...p };
}

/** Video+audio encoder args. `intermediate` = fast, near-lossless chunk files. */
export function encodeArgs(profile, caps, { intermediate = false } = {}) {
  const crf = intermediate ? profile.intermediateCrf : profile.crf;
  const hw = !intermediate && profile.hw === 'auto' ? caps.hw?.[0] : null;
  const v = {
    h264_nvenc: ['-c:v', 'h264_nvenc', '-preset', 'p5', '-cq', String(crf + 3), '-b:v', '0'],
    h264_videotoolbox: ['-c:v', 'h264_videotoolbox', '-q:v', String(Math.max(30, 80 - crf))],
    h264_qsv: ['-c:v', 'h264_qsv', '-global_quality', String(crf + 3)],
  }[hw] ?? ['-c:v', 'libx264', '-preset', intermediate ? 'veryfast' : profile.preset, '-crf', String(crf), '-profile:v', 'high'];
  return [...v, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', profile.audioBitrate, '-ar', '48000', '-ac', '2', '-movflags', '+faststart'];
}

/** Audio-only encoder args chosen by output file extension (.mp3, .wav, default .m4a/.aac). */
export function audioEncodeArgs(profile, outputPath) {
  let extension = '';
  if (outputPath) {
    // Step 1: read the output file extension in lowercase.
    extension = path.extname(String(outputPath)).toLowerCase();
  }
  if (extension === '.mp3') {
    return ['-vn', '-c:a', 'libmp3lame', '-b:a', profile.audioBitrate, '-ar', '48000', '-ac', '2'];
  }
  if (extension === '.wav') {
    return ['-vn', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2'];
  }
  return ['-vn', '-c:a', 'aac', '-b:a', profile.audioBitrate, '-ar', '48000', '-ac', '2', '-movflags', '+faststart'];
}
