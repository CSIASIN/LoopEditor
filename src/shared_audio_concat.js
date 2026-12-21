// File: shared_audio_concat.js
// Called by: audio.js (stitchAudioChains), plugins/audio.js (CROSSFADE_CURVES), example.js (buildAudioConcatProject),
//            index.js (public exports).
// Calls: util.js (n), shared_debug.js (shared helper, no number in filename).
//
// Audio concatenation and overlap helpers:
//   - concat:  clip B starts when clip A ends (FFmpeg concat filter)
//   - overlap: clip B starts "overlap" seconds before A ends (FFmpeg acrossfade filter)
//   - gap:     silence between clip A and clip B
// Total length = sum(durations) - sum(overlaps) + sum(gaps).
// See docs/AUDIO.md for the full design.

import { n } from './util.js';
import { getDebugger } from './shared_debug.js';

export const CROSSFADE_CURVES = ['tri', 'qsin', 'esin', 'log'];
const SAMPLE_RATE = 48000;

/**
 * Build FFmpeg filter lines joining an ordered list of audio labels.
 * items: [{ label, overlap, crossfade, gap }]
 * Returns an array of filtergraph lines writing the final label [outLabel].
 */
export function buildAudioSequenceFilters(items, outLabel, uid) {
  let prefix = 'ac';
  if (uid !== undefined && uid !== '') {
    prefix = uid;
  }
  if (items.length === 0) {
    return ['anullsrc=channel_layout=stereo:sample_rate=' + SAMPLE_RATE + ':d=0.1[' + outLabel + ']'];
  }
  if (items.length === 1) {
    return ['[' + items[0].label + ']anull[' + outLabel + ']'];
  }

  let hasOverlapOrGap = false;
  for (let i = 1; i < items.length; i = i + 1) {
    const item = items[i];
    if (item.overlap > 0 || item.gap > 0) {
      hasOverlapOrGap = true;
    }
  }

  if (hasOverlapOrGap === false) {
    // Plain concatenation: one single concat filter for all clips.
    let inputsText = '';
    for (let i = 0; i < items.length; i = i + 1) {
      inputsText = inputsText + '[' + items[i].label + ']';
    }
    return [inputsText + 'concat=n=' + items.length + ':v=0:a=1[' + outLabel + ']'];
  }

  // Pair-by-pair chaining for overlaps (acrossfade) and/or gaps (silence + concat).
  const lines = [];
  let currentLabel = items[0].label;
  for (let i = 1; i < items.length; i = i + 1) {
    const item = items[i];
    let targetLabel = prefix + 's' + i;
    if (i === items.length - 1) {
      targetLabel = outLabel;
    }

    if (item.overlap > 0) {
      let curve = 'tri';
      if (item.crossfade && CROSSFADE_CURVES.includes(item.crossfade)) {
        curve = item.crossfade;
      }
      lines.push(
        '[' + currentLabel + '][' + item.label + ']acrossfade=d=' + n(item.overlap) +
          ':c1=' + curve + ':c2=' + curve + '[' + targetLabel + ']'
      );
    } else if (item.gap > 0) {
      const gapLabel = prefix + 'g' + i;
      lines.push('anullsrc=channel_layout=stereo:sample_rate=' + SAMPLE_RATE + ':d=' + n(item.gap) + '[' + gapLabel + ']');
      lines.push('[' + currentLabel + '][' + gapLabel + '][' + item.label + ']concat=n=3:v=0:a=1[' + targetLabel + ']');
    } else {
      lines.push('[' + currentLabel + '][' + item.label + ']concat=n=2:v=0:a=1[' + targetLabel + ']');
    }
    currentLabel = targetLabel;
  }
  return lines;
}

/**
 * Group audio entries linked by "after" into ordered chains and stitch each chain
 * with concat / acrossfade. Unchained entries pass through unchanged.
 * Returns { filters, entries }.
 */
export function stitchAudioChains(audioEntries, uid) {
  const log = getDebugger('stitchAudioChains');
  let prefix = 'st';
  if (uid !== undefined && uid !== '') {
    prefix = uid;
  }

  // Step 1: index entries that have an id, and track which ids are followed by another entry.
  const byId = new Map();
  const nextById = new Map();
  const chainedIds = new Set();

  for (let i = 0; i < audioEntries.length; i = i + 1) {
    const entry = audioEntries[i];
    if (entry.id) {
      byId.set(entry.id, entry);
    }
  }
  for (let i = 0; i < audioEntries.length; i = i + 1) {
    const entry = audioEntries[i];
    if (entry.after && byId.has(entry.after)) {
      nextById.set(entry.after, entry);
      chainedIds.add(entry.after);
      if (entry.id) {
        chainedIds.add(entry.id);
      }
    }
  }

  const filters = [];
  const resultEntries = [];
  const visited = new Set();
  let chainCounter = 0;

  for (let i = 0; i < audioEntries.length; i = i + 1) {
    const entry = audioEntries[i];
    // Skip entries that are NOT the start of a chain (they will be picked up from their predecessor).
    if (entry.after && byId.has(entry.after)) {
      continue;
    }

    if (entry.id && nextById.has(entry.id)) {
      // Step 2: walk this chain from root to tail.
      const chain = [];
      let cursor = entry;
      while (cursor && visited.has(cursor.label) === false) {
        visited.add(cursor.label);
        chain.push(cursor);
        if (cursor.id && nextById.has(cursor.id)) {
          cursor = nextById.get(cursor.id);
        } else {
          cursor = null;
        }
      }
      if (chain.length >= 2) {
        const chainUid = prefix + chainCounter;
        chainCounter = chainCounter + 1;
        let outLabel = chainUid + 'out';
        const seqLines = buildAudioSequenceFilters(chain, outLabel, chainUid);
        for (let j = 0; j < seqLines.length; j = j + 1) {
          filters.push(seqLines[j]);
        }
        // Apply the root clip's start offset once to the whole stitched chain.
        if (entry.start > 0) {
          const delayedLabel = chainUid + 'del';
          const delayMs = Math.round(entry.start * 1000);
          filters.push('[' + outLabel + ']adelay=' + delayMs + ':all=1[' + delayedLabel + ']');
          outLabel = delayedLabel;
        }
        let role = 'voice';
        if (entry.role) {
          role = entry.role;
        }
        log.decide('stitched audio chain', { chain: chainUid, clips: chain.length, role: role });
        resultEntries.push({ label: outLabel, role: role, duck: null });
        continue;
      }
    }

    resultEntries.push(entry);
  }

  return { filters: filters, entries: resultEntries };
}

/**
 * Build a schema-valid LoopEditor project JSON that concatenates or overlaps a list of audio files.
 * options: { files, overlap, crossfade, loudnorm, title }
 */
export function buildAudioConcatProject(options) {
  let settings = {};
  if (options !== undefined) {
    settings = options;
  }
  const files = settings.files;
  if (Array.isArray(files) === false || files.length === 0) {
    throw new Error('At least one audio file is required.');
  }

  let overlap = 0;
  if (settings.overlap !== undefined && settings.overlap !== '') {
    overlap = Number(settings.overlap);
    if (Number.isFinite(overlap) === false || overlap < 0) {
      throw new Error('Invalid overlap "' + settings.overlap + '". Must be 0 or greater (seconds).');
    }
  }

  let crossfade = 'tri';
  if (settings.crossfade !== undefined && settings.crossfade !== '') {
    crossfade = String(settings.crossfade).trim().toLowerCase();
    if (CROSSFADE_CURVES.includes(crossfade) === false) {
      throw new Error('Invalid crossfade curve "' + settings.crossfade + '". Allowed: ' + CROSSFADE_CURVES.join(' | '));
    }
  }

  let title = 'Audio Concat';
  if (settings.title !== undefined && settings.title !== '') {
    title = settings.title;
  }

  const audioConfig = { loudnorm: null };
  if (settings.loudnorm !== undefined && settings.loudnorm !== '') {
    const targetLufs = Number(settings.loudnorm);
    if (Number.isFinite(targetLufs) === false) {
      throw new Error('Invalid loudnorm value "' + settings.loudnorm + '". Must be a number such as -14.');
    }
    audioConfig.loudnorm = targetLufs;
  }

  const globals = [];
  for (let i = 0; i < files.length; i = i + 1) {
    const layer = {
      type: 'audio',
      id: 'a' + (i + 1),
      src: files[i],
      role: 'voice',
    };
    if (i > 0) {
      layer.after = 'a' + i;
      if (overlap > 0) {
        layer.overlap = overlap;
        layer.crossfade = crossfade;
      }
    }
    globals.push(layer);
  }

  return {
    schemaVersion: '1.0',
    meta: { name: 'audio-concat' },
    composition: {
      width: 1280,
      height: 720,
      fps: 30,
      background: '#0f172a',
      audio: audioConfig,
    },
    scenes: [
      {
        id: 'main',
        duration: 'auto',
        layers: [
          { type: 'bg', color: '#0f172a' },
          { type: 'text', text: title, size: 64, color: '#f8fafc', y: '50%' },
        ],
      },
    ],
    global: globals,
  };
}
