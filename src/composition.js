import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_VERSION } from './util.js';
import { prepare } from './project.js';
import { createPlan, serializePlan } from './planner_2.js';
import { execute } from './runner_4.js';

/**
 * Authoring API. NEVER builds ffmpeg strings: it only produces the versioned JSON IR (toJSON()),
 * so CLI scripts, PHP payloads, the Bootstrap UI and a desktop app all share one contract.
 *
 *   const c = new Composition({ width: 1080, height: 1920, fps: 30 });
 *   c.layer('image', { src: 'a.jpg', duration: 3, motion: 'ken-burns' });      // appended as its own scene (sequence)
 *   c.scene({ duration: 4, transition: { type: 'fade', duration: .5 } }, [ {type:'bg',…}, {type:'text',…} ]);   // stacked layers
 *   c.global({ type: 'audio', src: 'bgm.mp3', role: 'music' });                // persistent track
 */
export class Composition {
  constructor(options = {}, { name, variables = {}, baseDir = process.cwd() } = {}) {
    this.meta = { name: name ?? 'untitled' };
    this.composition = { width: 1920, height: 1080, fps: 30, ...options };
    this.scenes = []; this.globalLayers = []; this.variables = variables; this.baseDir = baseDir;
  }
  /** Load a JSON project (object) into a Composition. Relative asset paths resolve against `baseDir`. */
  static fromJSON(doc, { baseDir = process.cwd() } = {}) {
    const c = new Composition(doc.composition ?? {}, { name: doc.meta?.name, variables: doc.variables ?? {}, baseDir });
    c.meta = { ...(doc.meta ?? {}), name: doc.meta?.name ?? 'untitled' };
    c.scenes = doc.scenes ?? []; c.globalLayers = doc.global ?? [];
    return c;
  }
  /** Same, reading a .json file; baseDir defaults to the file's folder. */
  static fromFile(file) {
    const abs = path.resolve(file);
    return Composition.fromJSON(JSON.parse(fs.readFileSync(abs, 'utf8')), { baseDir: path.dirname(abs) });
  }
  /** Append ONE layer as its own scene on the horizontal sequence. `transition` / `sceneId` are lifted to the scene. */
  layer(type, opts = {}) { const { transition, sceneId, background, ...layer } = { type, ...opts }; return this.scene({ id: sceneId, duration: layer.duration ?? 'auto', transition, background }, [layer]); }
  add(layer) { return this.layer(layer.type, layer); }
  /** A scene = stacked layers (zIndex/start/after) sharing one time range. */
  scene(opts = {}, layers = []) { const s = { ...opts, layers }; if (s.id === undefined) delete s.id; if (!s.transition) delete s.transition; this.scenes.push(s); return this; }
  /** Persistent layer over the whole timeline (watermark, background music, captions). duration defaults to "end". */
  global(layer) { this.globalLayers.push(layer); return this; }
  /** Set a composition-level watermark (text, svg, image, or icon). */
  watermark(options) { this.composition.watermark = options; return this; }
  toJSON() { return { schemaVersion: SCHEMA_VERSION, meta: this.meta, variables: this.variables, composition: this.composition, scenes: this.scenes, global: this.globalLayers }; }
  ir(opts = {}) { return prepare(this.toJSON(), { baseDir: this.baseDir, ...opts }); }
  async plan(opts = {}) { return createPlan(this.ir({ vars: opts.vars, ratio: opts.ratio, size: opts.size }), opts); }
  async render({ out = 'out/output.mp4', profile = 'final-1080p-hq', dryRun = false, vars, ratio, size, jobs, onProgress, log, ...rest } = {}) {
    const plan = await createPlan(this.ir({ vars, ratio, size }), { out, profileName: profile, dryRun, ...rest });
    if (dryRun) return { plan: serializePlan(plan) };
    await execute(plan, { jobs, onProgress, log });
    return { plan, output: path.resolve(out) };
  }
}
