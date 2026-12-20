import crypto from 'node:crypto';
import path from 'node:path';

export const ENGINE_VERSION = '0.1.0';
export const SCHEMA_VERSION = '1.0';

export const sha1 = (x) =>
  crypto.createHash('sha1').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex').slice(0, 16);

/** Round to nearest EVEN integer (libx264 + yuv420p crash on odd dimensions). */
export const even = (v) => { const r = Math.max(2, Math.round(v)); return r % 2 ? r + 1 : r; };
/** Compact number formatting for filtergraphs. */
export const n = (v, d = 4) => String(+Number(v).toFixed(d));
export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class ValidationError extends Error {
  constructor(errors) {
    super('Invalid project:\n' + errors.map((e) => `  - ${e.path}: ${e.message}`).join('\n'));
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

export const q = (s) => `'${s}'`;
/** Escape a filesystem path for use inside a single-quoted filtergraph value. */
export function fpath(p) {
  const abs = path.resolve(p).replace(/\\/g, '/');
  if (abs.includes("'")) throw new Error(`Path contains a single quote, unsupported in filtergraphs: ${abs}`);
  return abs.replace(/:/g, '\\:');
}

/** Colours -> ffmpeg ("transparent" => black@0, #rrggbbaa => 0xrrggbb@a). */
/** CSS shorthand #rgb / #rgba -> #rrggbb / #rrggbbaa (ffmpeg only understands the long forms). */
export const expandHex = (c) => (typeof c === 'string' && /^#[0-9a-f]{3,4}$/i.test(c) ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c);

export function ffColor(c = '#000000') {
  c = expandHex(c);
  if (c === 'transparent') return 'black@0';
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(c);
  if (m) return `0x${m[1]}@${n(parseInt(m[2], 16) / 255, 3)}`;
  return c;
}
/** Colours -> CSS (for SVG): handles #rrggbbaa. */
export function cssColor(c = '#000000') {
  c = expandHex(c);
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  if (m) return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${n(parseInt(m[4], 16) / 255, 3)})`;
  return c === 'transparent' ? 'none' : c;
}
export const xmlEscape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function deepMap(v, fn) {
  if (Array.isArray(v)) return v.map((x) => deepMap(x, fn));
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deepMap(x, fn)]));
  return fn(v);
}

/** Shell-ish rendering of an argv for logs / dry-run output (never used for execution). */
export const fmtCmd = (bin, args) =>
  [bin, ...args.map((a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${String(a).replace(/'/g, `'\\''`)}'`))].join(' ');
