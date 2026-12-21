import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { interpolate, normalize } from './schema.js';
import { isObj } from './util.js';

/** Raw document -> validated, interpolated, versioned IR. */
export function prepare(doc, { vars = {}, baseDir = process.cwd(), size, ratio, exportName, safeZone } = {}) {
  doc = structuredClone(doc);
  const merged = { ...(doc.variables ?? {}), ...vars };
  const { variables, ...rest } = doc;
  const body = interpolate(rest, merged);
  if (size || ratio) {
    const c = (body.composition ??= {});
    const w = c.width ?? 1920, h = c.height ?? 1080;
    if (size) [c.width, c.height] = size.split('x').map(Number);
    else { const [a, b] = ratio.split(':').map(Number), L = Math.max(w, h); [c.width, c.height] = a >= b ? [L, Math.round((L * b) / a)] : [Math.round((L * a) / b), L]; }
  }
  const ir = normalize(body, { baseDir, ratio, exportName, safeZone });
  ir.variables = merged;
  return ir;
}

/**
 * Load a project from: .json | .js/.mjs (default export: object | (vars)=>object|Composition) | .php (prints JSON) | "-" (stdin JSON)
 * PHP receives variables as JSON in $argv[1] and env VFORGE_VARS so a PHP app can pull from its own DB/config.
 */
export async function loadProject(file, vars = {}) {
  if (file === '-') return { doc: JSON.parse(fs.readFileSync(0, 'utf8')), baseDir: process.cwd() };
  const abs = path.resolve(file), baseDir = path.dirname(abs), ext = path.extname(abs).toLowerCase();
  if (ext === '.json') return { doc: JSON.parse(fs.readFileSync(abs, 'utf8')), baseDir };
  if (ext === '.php') {
    const r = spawnSync('php', [abs, JSON.stringify(vars)], { encoding: 'utf8', env: { ...process.env, VFORGE_VARS: JSON.stringify(vars) }, maxBuffer: 1 << 28 });
    if (r.error) throw new Error(`Could not run php: ${r.error.message}`);
    if (r.status !== 0) throw new Error(`php exited ${r.status}: ${r.stderr}`);
    return { doc: JSON.parse(r.stdout), baseDir };
  }
  if (['.js', '.mjs'].includes(ext)) {
    const mod = await import(pathToFileURL(abs).href);
    let v = mod.default ?? mod.project ?? mod;
    if (typeof v === 'function') v = await v(vars);
    if (v && typeof v.toJSON === 'function') v = v.toJSON();
    if (!isObj(v)) throw new Error(`${file} must export an object, a Composition or a function returning one`);
    return { doc: v, baseDir };
  }
  throw new Error(`Unsupported project file type "${ext}"`);
}
