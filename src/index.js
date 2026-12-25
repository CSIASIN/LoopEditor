export { Composition } from './composition.js';
export { prepare, loadProject } from './project.js';
export { createPlan, serializePlan } from './planner_2.js';
export { execute, runner_4 } from './runner_4.js';
export { configureDebug, getDebugger, getDebugSettings, getRecentDebugLines, writeRunSummary } from './shared_debug.js';
export {
  getFontsDir,
  readFontIndex,
  listFonts,
  searchGoogleFonts,
  addGoogleFont,
  installUserFont,
  removeFont,
  resolveFont,
  checkFontSharingWarnings,
} from './shared_fonts.js';
export {
  extractTextPaths,
  renderDrawFrameSvg,
  estimatePathLength,
  normalizeDrawOptions,
  computeDrawTotalDuration,
} from './shared_text_svg.js';
export {
  WATERMARK_TYPES,
  WATERMARK_POSITIONS,
  BUILTIN_ICONS,
  computeAspectRatioLabel,
  resolveWatermarkIcon,
  resolveWatermarkForExport,
  expandWatermarkToGlobalLayer,
} from './shared_watermark.js';
export {
  validateExports,
  selectExports,
  applyLayerOverrides,
  resolveExportOutputPath,
} from './shared_exports.js';
export {
  CROSSFADE_CURVES,
  buildAudioSequenceFilters,
  stitchAudioChains,
  buildAudioConcatProject,
} from './shared_audio_concat.js';
export {
  loadEffectCatalog,
  getEffectById,
  listEffects,
  expandEffectLayer,
  expandSceneEffectTransition,
} from '../effects/effects_1.js';
export { loadDotEnv, getEnvValue } from './shared_env.js';
export {
  DEFAULT_MAGNIFIC_BASE_URL,
  DEFAULT_CORE_PRESET,
  getCoreAssetsDir,
  getMagnificApiKey,
  searchMagnific,
  resolveMagnificDownloadUrl,
  fetchCoreAssetPack,
  readCoreAssetsManifest,
} from './shared_magnific.js';
export {
  selectPilotEffects,
  buildEffectsShowcaseProject,
} from './shared_effects_demo.js';
export { registerLayer, getLayer, layerTypes } from './plugins/index.js';
export { PROFILES } from './profiles.js';
export { migrate, normalize, interpolate, MIGRATIONS } from './schema.js';
export { resolveTimeline } from './timeline.js';
export { SCHEMA_VERSION, ENGINE_VERSION } from './util.js';
