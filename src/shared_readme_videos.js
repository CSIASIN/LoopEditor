// File: shared_readme_videos.js
// Called by: scripts/verify_1.js (updates README.md after every test video render).
// Calls: shared_debug.js (shared helper, no number in filename).
//
// Scans test-output/ for the latest rendered MP4 of each template, sorts them
// with the newest generated video first, and writes a 3-column grid into README.md
// between START_MARKER and END_MARKER.

import fs from 'node:fs';
import path from 'node:path';
import { getDebugger } from './shared_debug.js';

export const START_MARKER = '<!-- TEST_VIDEOS_START -->';
export const END_MARKER = '<!-- TEST_VIDEOS_END -->';

// readme_videos_a: escape special HTML characters so notes and names cannot break the table.
function readme_videos_a(text) {
  let value = String(text);
  // Step 1: replace &, <, >, and " with safe HTML entities.
  value = value.replace(/&/g, '&amp;');
  value = value.replace(/</g, '&lt;');
  value = value.replace(/>/g, '&gt;');
  value = value.replace(/"/g, '&quot;');
  return value;
}

/**
 * Parse test-output/INDEX.md into a Map from fileLabel (e.g. "10-text-svg-draw/10v1.mp4")
 * to { date, note, orderIndex }. Failed rows are ignored.
 */
export function parseIndexRows(indexPath) {
  const map = new Map();
  // Step 1: check that INDEX.md exists before reading it.
  if (fs.existsSync(indexPath) === false) {
    return map;
  }
  // Step 2: read INDEX.md and split into lines.
  const text = fs.readFileSync(indexPath, 'utf8');
  const lines = text.split('\n');
  let orderIndex = 0;

  for (let i = 0; i < lines.length; i = i + 1) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('|') === false) {
      continue;
    }
    // Step 3: split a Markdown table row on "|" and trim every cell.
    const rawParts = trimmed.split('|');
    if (rawParts.length < 6) {
      continue;
    }
    const fileLabel = rawParts[1].trim();
    const date = rawParts[2].trim();
    const note = rawParts[3].trim();
    const result = rawParts[4].trim().toLowerCase();

    if (fileLabel === 'File' || fileLabel.startsWith('---')) {
      continue;
    }
    if (result !== 'ok') {
      continue;
    }
    orderIndex = orderIndex + 1;
    // Later rows with the same label overwrite earlier ones, keeping the latest metadata.
    map.set(fileLabel, { date: date, note: note, orderIndex: orderIndex });
  }
  return map;
}

/**
 * Collect the latest version (<NN>v<k>.mp4) from each template folder inside outputFolder,
 * sorted with the newest generated video first.
 */
export function collectLatestTestVideos(outputFolder) {
  const log = getDebugger('collectLatestTestVideos');
  log.enter({ outputFolder: outputFolder });
  if (fs.existsSync(outputFolder) === false) {
    return [];
  }

  const indexPath = path.join(outputFolder, 'INDEX.md');
  const indexMap = parseIndexRows(indexPath);
  const videos = [];

  // Step 1: list entries in test-output/ and inspect subdirectories only.
  const entries = fs.readdirSync(outputFolder, { withFileTypes: true });
  for (let i = 0; i < entries.length; i = i + 1) {
    const entry = entries[i];
    if (entry.isDirectory() === false) {
      continue;
    }
    const templateName = entry.name;
    const prefix = templateName.slice(0, 2);
    const folderPath = path.join(outputFolder, templateName);
    const fileNames = fs.readdirSync(folderPath);
    const pattern = new RegExp('^' + prefix + 'v(\\d+)\\.mp4$');

    let highestVersion = 0;
    let latestFile = '';
    for (let j = 0; j < fileNames.length; j = j + 1) {
      const match = pattern.exec(fileNames[j]);
      if (match !== null) {
        const versionNumber = Number(match[1]);
        if (versionNumber > highestVersion) {
          highestVersion = versionNumber;
          latestFile = fileNames[j];
        }
      }
    }
    if (latestFile === '') {
      continue;
    }

    const fullPath = path.join(folderPath, latestFile);
    // Step 2: read file modification time so we can sort newest first.
    const stats = fs.statSync(fullPath);
    const relativeLabel = templateName + '/' + latestFile;
    const meta = indexMap.get(relativeLabel);

    let date = new Date(stats.mtimeMs).toISOString().slice(0, 16).replace('T', ' ');
    let note = '';
    let orderIndex = 0;
    if (meta !== undefined) {
      if (meta.date !== '') {
        date = meta.date;
      }
      note = meta.note;
      orderIndex = meta.orderIndex;
    }

    videos.push({
      templateName: templateName,
      fileName: latestFile,
      relativePath: 'test-output/' + relativeLabel,
      label: relativeLabel,
      version: highestVersion,
      mtimeMs: stats.mtimeMs,
      date: date,
      note: note,
      orderIndex: orderIndex,
    });
  }

  // Step 3: sort latest generated video first.
  videos.sort(function (first, second) {
    const timeDiff = second.mtimeMs - first.mtimeMs;
    if (Math.abs(timeDiff) > 1000) {
      return timeDiff;
    }
    if (second.orderIndex !== first.orderIndex) {
      return second.orderIndex - first.orderIndex;
    }
    if (second.templateName > first.templateName) {
      return 1;
    }
    if (second.templateName < first.templateName) {
      return -1;
    }
    return 0;
  });

  log.exit({ count: videos.length });
  return videos;
}

/** Build the Markdown/HTML grid section wrapped in START_MARKER and END_MARKER. */
export function buildVideosGridMarkdown(videos, columns) {
  let columnCount = 3;
  if (columns !== undefined && columns > 0) {
    columnCount = columns;
  }

  const lines = [];
  lines.push(START_MARKER);
  lines.push('## Latest Test Videos');
  lines.push('');

  if (videos.length === 0) {
    lines.push('_No test videos generated yet. Run `npm run verify -- all --note "baseline"` to populate this grid._');
    lines.push(END_MARKER);
    return lines.join('\n');
  }

  lines.push('<sub>Auto-updated on every `npm run verify` run — newest video first. Full history: [test-output/INDEX.md](test-output/INDEX.md).</sub>');
  lines.push('');
  lines.push('<table>');

  for (let i = 0; i < videos.length; i = i + columnCount) {
    lines.push('  <tr>');
    for (let col = 0; col < columnCount; col = col + 1) {
      const index = i + col;
      if (index < videos.length) {
        const video = videos[index];
        const safeName = readme_videos_a(video.templateName);
        const safeFile = readme_videos_a(video.fileName);
        const safeDate = readme_videos_a(video.date);
        const safeNote = readme_videos_a(video.note);
        let metaLine = safeDate;
        if (safeNote !== '') {
          metaLine = safeDate + ' — ' + safeNote;
        }
        lines.push('    <td align="center" valign="top" width="33%">');
        lines.push('      <strong>' + safeName + '</strong><br/>');
        lines.push('      <video src="' + video.relativePath + '" controls muted playsinline width="260"></video><br/>');
        lines.push('      <a href="' + video.relativePath + '">' + safeFile + '</a><br/>');
        lines.push('      <sub>' + metaLine + '</sub>');
        lines.push('    </td>');
      } else {
        // Empty cell to keep the last row aligned in the grid.
        lines.push('    <td></td>');
      }
    }
    lines.push('  </tr>');
  }

  lines.push('</table>');
  lines.push(END_MARKER);
  // Step 1: join all lines into a single Markdown string.
  return lines.join('\n');
}

/**
 * Update README.md with the latest test videos grid (newest video first).
 * Replaces the block between START_MARKER and END_MARKER if present;
 * otherwise inserts it right before "## What it does today".
 */
export function updateReadmeVideos(options) {
  const log = getDebugger('updateReadmeVideos');
  let settings = {};
  if (options !== undefined) {
    settings = options;
  }
  let readmePath = path.resolve('README.md');
  if (settings.readmePath !== undefined) {
    readmePath = path.resolve(settings.readmePath);
  }
  let outputFolder = path.resolve('test-output');
  if (settings.outputFolder !== undefined) {
    outputFolder = path.resolve(settings.outputFolder);
  }
  let columns = 3;
  if (settings.columns !== undefined) {
    columns = settings.columns;
  }

  log.enter({ readmePath: readmePath, outputFolder: outputFolder });
  if (fs.existsSync(readmePath) === false) {
    throw new Error('README file not found: ' + readmePath);
  }

  const videos = collectLatestTestVideos(outputFolder);
  const block = buildVideosGridMarkdown(videos, columns);
  // Step 1: read the current README text.
  const content = fs.readFileSync(readmePath, 'utf8');

  const startIndex = content.indexOf(START_MARKER);
  const endIndex = content.indexOf(END_MARKER);
  let updated = '';

  if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
    const before = content.slice(0, startIndex);
    const after = content.slice(endIndex + END_MARKER.length);
    updated = before + block + after;
    log.decide('replaced existing test videos block', { count: videos.length });
  } else {
    const anchor = '## What it does today';
    const anchorIndex = content.indexOf(anchor);
    if (anchorIndex !== -1) {
      const before = content.slice(0, anchorIndex);
      const after = content.slice(anchorIndex);
      updated = before + block + '\n\n' + after;
      log.decide('inserted test videos block before first section', { count: videos.length });
    } else {
      updated = content.trimEnd() + '\n\n' + block + '\n';
      log.decide('appended test videos block to README', { count: videos.length });
    }
  }

  // Step 2: write the updated README text back to disk.
  fs.writeFileSync(readmePath, updated, 'utf8');
  log.exit({ count: videos.length, readmePath: readmePath });
  return { count: videos.length, videos: videos };
}
