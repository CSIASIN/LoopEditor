/**
 * Layer plugin contract (all optional except type + build):
 *   type, kind: 'visual' | 'audio', defaults: {…merged into every layer of this type}
 *   validate(layer, err)        -> err(field, message) for each problem
 *   assets(layer)               -> file paths ffprobe should inspect
 *   naturalDuration(layer, ctx) -> seconds | null (e.g. a video's own length)
 *   build(layer, ctx, io)       -> { inputs:[{args,path}], filters:[…], size:{w,h}, files, jobs, ownAudio, selfPositioned }
 *       io = { inputIndex, out, uid, pos }  ; filters must end by writing label [io.out]
 */
const plugins = new Map();

export function registerLayer(p) {
  if (!p?.type || typeof p.build !== 'function') {
    if (p?.kind !== 'audio') throw new Error('Layer plugin needs { type, build() }');
  }
  plugins.set(p.type, { kind: 'visual', defaults: {}, validate() {}, assets: () => [], ...p });
}
export const getLayer = (t) => plugins.get(t);
export const layerTypes = () => [...plugins.keys()];
