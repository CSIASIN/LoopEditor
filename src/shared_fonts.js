// File: shared_fonts.js
// Called by: cli_1.js (vforge fonts), planner_2.js (passes fontsDir), plugins/text.js (resolveFont).
// Calls: shared_debug.js (shared helper, no number in filename).
//
// Font library helper: manages Google Fonts (downloaded on demand and cached locally)
// and user-installed fonts (for example personal-use fonts from dafont.com).
// Index file: <fontsDir>/fonts.json (default library/fonts/fonts.json).
// See docs/TEXT_AND_FONTS.md for the full design.

import fs from 'node:fs';
import path from 'node:path';
import { getDebugger } from './shared_debug.js';

export const FONT_SOURCES = ['google', 'user', 'system', 'project'];
export const USER_LICENSES = ['personal', 'commercial', 'unknown'];
export const ACCEPTED_EXTENSIONS = ['.ttf', '.otf'];

// Curated offline catalog of popular Google Fonts so "vforge fonts search" works without internet.
export const GOOGLE_FONTS_CATALOG = [
  { family: 'Roboto', category: 'sans-serif', weights: [100, 300, 400, 500, 700, 900], license: 'Apache-2.0' },
  { family: 'Open Sans', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800], license: 'OFL-1.1' },
  { family: 'Lato', category: 'sans-serif', weights: [100, 300, 400, 700, 900], license: 'OFL-1.1' },
  { family: 'Montserrat', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Poppins', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Inter', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Oswald', category: 'sans-serif', weights: [200, 300, 400, 500, 600, 700], license: 'OFL-1.1' },
  { family: 'Raleway', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Playfair Display', category: 'serif', weights: [400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Merriweather', category: 'serif', weights: [300, 400, 700, 900], license: 'OFL-1.1' },
  { family: 'Nunito', category: 'sans-serif', weights: [200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Ubuntu', category: 'sans-serif', weights: [300, 400, 500, 700], license: 'Ubuntu Font License' },
  { family: 'Rubik', category: 'sans-serif', weights: [300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Work Sans', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Fira Sans', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'PT Sans', category: 'sans-serif', weights: [400, 700], license: 'OFL-1.1' },
  { family: 'Noto Sans', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Source Sans 3', category: 'sans-serif', weights: [200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'DM Sans', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Plus Jakarta Sans', category: 'sans-serif', weights: [200, 300, 400, 500, 600, 700, 800], license: 'OFL-1.1' },
  { family: 'Bebas Neue', category: 'display', weights: [400], license: 'OFL-1.1' },
  { family: 'Anton', category: 'display', weights: [400], license: 'OFL-1.1' },
  { family: 'Lobster', category: 'display', weights: [400], license: 'OFL-1.1' },
  { family: 'Pacifico', category: 'handwriting', weights: [400], license: 'OFL-1.1' },
  { family: 'Dancing Script', category: 'handwriting', weights: [400, 500, 600, 700], license: 'OFL-1.1' },
  { family: 'Caveat', category: 'handwriting', weights: [400, 500, 600, 700], license: 'OFL-1.1' },
  { family: 'JetBrains Mono', category: 'monospace', weights: [100, 200, 300, 400, 500, 600, 700, 800], license: 'OFL-1.1' },
  { family: 'Fira Code', category: 'monospace', weights: [300, 400, 500, 600, 700], license: 'OFL-1.1' },
  { family: 'Source Code Pro', category: 'monospace', weights: [200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Space Grotesk', category: 'sans-serif', weights: [300, 400, 500, 600, 700], license: 'OFL-1.1' },
  { family: 'Cinzel', category: 'serif', weights: [400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Abril Fatface', category: 'display', weights: [400], license: 'OFL-1.1' },
  { family: 'Barlow', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Mulish', category: 'sans-serif', weights: [200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Quicksand', category: 'sans-serif', weights: [300, 400, 500, 600, 700], license: 'OFL-1.1' },
  { family: 'Karla', category: 'sans-serif', weights: [200, 300, 400, 500, 600, 700, 800], license: 'OFL-1.1' },
  { family: 'Manrope', category: 'sans-serif', weights: [200, 300, 400, 500, 600, 700, 800], license: 'OFL-1.1' },
  { family: 'Outfit', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Syne', category: 'display', weights: [400, 500, 600, 700, 800], license: 'OFL-1.1' },
  { family: 'Archivo', category: 'sans-serif', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], license: 'OFL-1.1' },
  { family: 'Libre Baskerville', category: 'serif', weights: [400, 700], license: 'OFL-1.1' },
  { family: 'Lora', category: 'serif', weights: [400, 500, 600, 700], license: 'OFL-1.1' },
];

// fonts_a: turn a font family name into a safe file name part (letters, digits, dashes only).
function fonts_a(familyName) {
  // Step 1: trim outer spaces.
  const trimmed = String(familyName).trim();
  // Step 2: replace any run of non-alphanumeric characters with a single dash.
  const safe = trimmed.replace(/[^a-zA-Z0-9]+/g, '-');
  // Step 3: remove leading or trailing dashes.
  return safe.replace(/^-+|-+$/g, '');
}

// fonts_b: turn a weight input ("normal", "bold", 400, "700") into a number from 100 to 900.
function fonts_b(rawWeight) {
  if (rawWeight === undefined || rawWeight === null || rawWeight === '') {
    return 400;
  }
  if (typeof rawWeight === 'string') {
    // Step 1: lowercase the weight word to compare easily.
    const word = rawWeight.trim().toLowerCase();
    if (word === 'normal' || word === 'regular') {
      return 400;
    } else if (word === 'bold') {
      return 700;
    }
  }
  // Step 2: convert the value to a whole number.
  const numeric = Number(rawWeight);
  if (Number.isInteger(numeric) === false || numeric < 100 || numeric > 900) {
    throw new Error('Invalid font weight "' + rawWeight + '". Allowed: 100 to 900, "normal", or "bold".');
  }
  return numeric;
}

// fonts_c: validate and normalize font style ("normal", "italic", "oblique").
function fonts_c(rawStyle) {
  if (rawStyle === undefined || rawStyle === null || rawStyle === '') {
    return 'normal';
  }
  // Step 1: trim and lowercase the style word.
  const style = String(rawStyle).trim().toLowerCase();
  if (style === 'normal') {
    return 'normal';
  } else if (style === 'italic') {
    return 'italic';
  } else if (style === 'oblique') {
    return 'oblique';
  }
  throw new Error('Invalid font style "' + rawStyle + '". Allowed: normal | italic | oblique.');
}

// fonts_d: get today's date as YYYY-MM-DD.
function fonts_d() {
  // Step 1: get the ISO date-time text and take the first 10 characters (YYYY-MM-DD).
  return new Date().toISOString().slice(0, 10);
}

// fonts_e: look up a font family in the offline Google Fonts catalog (case-insensitive).
function fonts_e(familyName) {
  // Step 1: lowercase the requested family name.
  const needle = String(familyName).trim().toLowerCase();
  for (let i = 0; i < GOOGLE_FONTS_CATALOG.length; i = i + 1) {
    const item = GOOGLE_FONTS_CATALOG[i];
    if (item.family.toLowerCase() === needle) {
      return item;
    }
  }
  return null;
}

// fonts_f: normalize a weight list from options.weights (array or comma-separated string).
function fonts_f(rawWeights) {
  if (rawWeights === undefined || rawWeights === null || rawWeights === '') {
    return [400, 700];
  }
  let items = [];
  if (Array.isArray(rawWeights)) {
    items = rawWeights;
  } else {
    // Step 1: split a comma-separated string like "400,700" into separate strings.
    items = String(rawWeights).split(',');
  }
  const result = [];
  for (let i = 0; i < items.length; i = i + 1) {
    const weight = fonts_b(items[i]);
    // Step 2: avoid duplicate weight numbers in the list.
    if (result.includes(weight) === false) {
      result.push(weight);
    }
  }
  if (result.length === 0) {
    return [400, 700];
  }
  // Step 3: sort weights from thinnest (small number) to boldest (large number).
  result.sort(function (first, second) {
    return first - second;
  });
  return result;
}

// fonts_g: merge or add a font entry inside index.fonts and return the saved entry.
function fonts_g(index, newEntry) {
  const targetName = newEntry.family.toLowerCase();
  for (let i = 0; i < index.fonts.length; i = i + 1) {
    const existing = index.fonts[i];
    if (existing.family.toLowerCase() === targetName) {
      // Merge variants: replace same weight+style, keep all others.
      const mergedVariants = [];
      const existingVariants = existing.variants || [];
      for (let j = 0; j < existingVariants.length; j = j + 1) {
        const oldVariant = existingVariants[j];
        let replaced = false;
        for (let k = 0; k < newEntry.variants.length; k = k + 1) {
          const freshVariant = newEntry.variants[k];
          if (oldVariant.weight === freshVariant.weight && oldVariant.style === freshVariant.style) {
            replaced = true;
          }
        }
        if (replaced === false) {
          // Step 1: keep old variant that was not overwritten.
          mergedVariants.push(oldVariant);
        }
      }
      for (let k = 0; k < newEntry.variants.length; k = k + 1) {
        // Step 2: add every new variant.
        mergedVariants.push(newEntry.variants[k]);
      }
      // Step 3: sort variants by weight ascending, then style alphabetically.
      mergedVariants.sort(function (first, second) {
        if (first.weight !== second.weight) {
          return first.weight - second.weight;
        }
        return first.style.localeCompare(second.style);
      });

      const weights = [];
      const files = [];
      for (let j = 0; j < mergedVariants.length; j = j + 1) {
        const variant = mergedVariants[j];
        if (weights.includes(variant.weight) === false) {
          weights.push(variant.weight);
        }
        if (files.includes(variant.file) === false) {
          files.push(variant.file);
        }
      }
      // Step 4: sort the summary weight list ascending.
      weights.sort(function (first, second) {
        return first - second;
      });

      const updated = {
        family: newEntry.family,
        source: newEntry.source,
        weights: weights,
        files: files,
        variants: mergedVariants,
        license: newEntry.license,
        personalOnly: newEntry.personalOnly,
        addedAt: newEntry.addedAt,
      };
      index.fonts[i] = updated;
      return updated;
    }
  }
  // Step 5: no existing entry found, so add the new entry to the list.
  index.fonts.push(newEntry);
  return newEntry;
}

/** Return the path to the font library folder. */
export function getFontsDir(options) {
  if (options !== undefined && options.fontsDir) {
    // Step 1: resolve the custom folder path to a full absolute path.
    return path.resolve(options.fontsDir);
  }
  if (process.env.LOOPEDITOR_FONTS_DIR) {
    // Step 2: resolve the environment variable path to a full absolute path.
    return path.resolve(process.env.LOOPEDITOR_FONTS_DIR);
  }
  // Step 3: default to library/fonts inside the current working directory.
  return path.resolve('library/fonts');
}

/** Read <fontsDir>/fonts.json. Returns an empty index when the file does not exist yet. */
export function readFontIndex(options) {
  const log = getDebugger('readFontIndex');
  const fontsDir = getFontsDir(options);
  const indexPath = path.join(fontsDir, 'fonts.json');
  // Step 1: check whether the index file exists before reading it.
  if (fs.existsSync(indexPath) === false) {
    log.trace('fonts index missing, returning empty index', { indexPath: indexPath });
    return { schemaVersion: '1.0', fonts: [] };
  }
  // Step 2: read the JSON text file from disk.
  const text = fs.readFileSync(indexPath, 'utf8');
  // Step 3: parse the JSON text into an object.
  const data = JSON.parse(text);
  if (Array.isArray(data.fonts) === false) {
    data.fonts = [];
  }
  return data;
}

/** Write <fontsDir>/fonts.json, creating the folder if needed. */
export function writeFontIndex(index, options) {
  const log = getDebugger('writeFontIndex');
  const fontsDir = getFontsDir(options);
  // Step 1: create the fonts folder and any missing parent folders.
  fs.mkdirSync(fontsDir, { recursive: true });
  const indexPath = path.join(fontsDir, 'fonts.json');
  // Step 2: turn the index object into indented JSON text.
  const text = JSON.stringify(index, null, 2) + '\n';
  // Step 3: save the text to fonts.json.
  fs.writeFileSync(indexPath, text, 'utf8');
  log.info('wrote font index', { indexPath: indexPath, count: index.fonts.length });
  return indexPath;
}

/** List fonts in the library, optionally filtered by options.source. */
export function listFonts(options) {
  const log = getDebugger('listFonts');
  const index = readFontIndex(options);
  let sourceFilter = '';
  if (options !== undefined && options.source) {
    // Step 1: lowercase the requested source name for matching.
    sourceFilter = String(options.source).trim().toLowerCase();
    if (FONT_SOURCES.includes(sourceFilter) === false) {
      throw new Error('Unknown font source "' + options.source + '". Allowed: ' + FONT_SOURCES.join(' | '));
    }
  }
  const result = [];
  for (let i = 0; i < index.fonts.length; i = i + 1) {
    const entry = index.fonts[i];
    if (sourceFilter === '' || entry.source === sourceFilter) {
      // Step 2: keep this font entry in the returned list.
      result.push(entry);
    }
  }
  log.exit({ count: result.length, source: sourceFilter });
  return result;
}

/** Search the curated offline Google Fonts catalog by family name or category. */
export function searchGoogleFonts(query) {
  const log = getDebugger('searchGoogleFonts');
  let needle = '';
  if (query !== undefined && query !== null) {
    // Step 1: trim and lowercase the search text.
    needle = String(query).trim().toLowerCase();
  }
  const matches = [];
  for (let i = 0; i < GOOGLE_FONTS_CATALOG.length; i = i + 1) {
    const item = GOOGLE_FONTS_CATALOG[i];
    if (needle === '') {
      // Step 2: empty query returns the whole catalog.
      matches.push(item);
    } else if (item.family.toLowerCase().includes(needle) || item.category.toLowerCase().includes(needle)) {
      matches.push(item);
    }
  }
  log.exit({ query: needle, count: matches.length });
  return matches;
}

/**
 * Parse Google Fonts CSS2 response text into font face descriptors.
 * Returns [{ family, weight, style, url }].
 */
export function parseGoogleFontsCss(cssText) {
  const results = [];
  const text = String(cssText);
  // Step 1: match every @font-face { ... } block in the CSS text.
  const blockPattern = /@font-face\s*\{([^}]*)\}/gi;
  let blockMatch = blockPattern.exec(text);
  while (blockMatch !== null) {
    const body = blockMatch[1];
    // Step 2: read font-family, font-style, font-weight, and src url from the block.
    const familyMatch = /font-family\s*:\s*['"]?([^'";]+)['"]?\s*;/i.exec(body);
    const styleMatch = /font-style\s*:\s*([a-zA-Z]+)\s*;/i.exec(body);
    const weightMatch = /font-weight\s*:\s*(\d+)\s*;/i.exec(body);
    const urlMatch = /src\s*:[^;]*url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(body);
    if (familyMatch !== null && urlMatch !== null) {
      let style = 'normal';
      if (styleMatch !== null) {
        style = styleMatch[1].toLowerCase();
      }
      let weight = 400;
      if (weightMatch !== null) {
        weight = Number(weightMatch[1]);
      }
      // Step 3: add the parsed face descriptor to the list.
      results.push({
        family: familyMatch[1].trim(),
        weight: weight,
        style: style,
        url: urlMatch[1].trim(),
      });
    }
    blockMatch = blockPattern.exec(text);
  }
  return results;
}

/**
 * Download a Google Font into the local font library and record it in fonts.json.
 * options.weights  array or comma string of weights (default [400, 700])
 * options.italic   true to also fetch italic variants (default false)
 * options.force    true to re-download even if already cached (default false)
 * options.fontsDir custom font library directory
 * options.fetchFn  custom fetch function (used for testing offline)
 */
export async function addGoogleFont(family, options) {
  const log = getDebugger('addGoogleFont');
  let settings = {};
  if (options !== undefined) {
    settings = options;
  }
  if (typeof family !== 'string' || family.trim() === '') {
    throw new Error('Font family name is required.');
  }
  const cleanFamily = family.trim();
  const weights = fonts_f(settings.weights);
  let includeItalic = false;
  if (settings.italic === true) {
    includeItalic = true;
  }
  let force = false;
  if (settings.force === true) {
    force = true;
  }
  const fontsDir = getFontsDir(settings);
  log.enter({ family: cleanFamily, weights: weights, italic: includeItalic, force: force, fontsDir: fontsDir });

  // Step 1: check if all requested weight/style files are already cached on disk.
  const index = readFontIndex(settings);
  if (force === false) {
    for (let i = 0; i < index.fonts.length; i = i + 1) {
      const existing = index.fonts[i];
      if (existing.family.toLowerCase() === cleanFamily.toLowerCase() && existing.source === 'google') {
        const neededStyles = ['normal'];
        if (includeItalic === true) {
          neededStyles.push('italic');
        }
        let allPresent = true;
        const existingVariants = existing.variants || [];
        for (let w = 0; w < weights.length; w = w + 1) {
          for (let s = 0; s < neededStyles.length; s = s + 1) {
            let found = false;
            for (let v = 0; v < existingVariants.length; v = v + 1) {
              const variant = existingVariants[v];
              if (variant.weight === weights[w] && variant.style === neededStyles[s]) {
                const fullPath = path.join(fontsDir, variant.file);
                if (fs.existsSync(fullPath) === true) {
                  found = true;
                }
              }
            }
            if (found === false) {
              allPresent = false;
            }
          }
        }
        if (allPresent === true) {
          log.decide('font already cached locally, skipping download', { family: existing.family });
          log.exit({ cached: true, family: existing.family });
          return existing;
        }
      }
    }
  }

  // Step 2: build the Google Fonts CSS2 URL.
  const encodedFamily = encodeURIComponent(cleanFamily).replace(/%20/g, '+');
  let axisSpec = '';
  if (includeItalic === true) {
    const tuples = [];
    for (let i = 0; i < weights.length; i = i + 1) {
      tuples.push('0,' + weights[i]);
    }
    for (let i = 0; i < weights.length; i = i + 1) {
      tuples.push('1,' + weights[i]);
    }
    // Step 3: join the italic/weight pairs with semicolons.
    axisSpec = 'ital,wght@' + tuples.join(';');
  } else {
    const weightTexts = [];
    for (let i = 0; i < weights.length; i = i + 1) {
      weightTexts.push(String(weights[i]));
    }
    axisSpec = 'wght@' + weightTexts.join(';');
  }
  const cssUrl = 'https://fonts.googleapis.com/css2?family=' + encodedFamily + ':' + axisSpec + '&display=swap';
  log.decide('fetching Google Fonts CSS', { url: cssUrl });

  let fetchFn = globalThis.fetch;
  if (settings.fetchFn !== undefined) {
    fetchFn = settings.fetchFn;
  }
  if (typeof fetchFn !== 'function') {
    throw new Error('No fetch function available to download Google Fonts.');
  }

  // Step 4: request the CSS with a simple User-Agent so Google Fonts returns TTF URLs.
  const cssResponse = await fetchFn(cssUrl, {
    headers: { 'User-Agent': 'LoopEditor/0.1' },
  });
  if (cssResponse.ok === false) {
    throw new Error('Google Fonts request failed for "' + cleanFamily + '" (HTTP ' + cssResponse.status + ').');
  }
  const cssText = await cssResponse.text();
  const faces = parseGoogleFontsCss(cssText);
  if (faces.length === 0) {
    throw new Error('No font files found in Google Fonts response for "' + cleanFamily + '".');
  }

  // Step 5: ensure the fonts folder exists before saving downloaded files.
  fs.mkdirSync(fontsDir, { recursive: true });
  const safeFamily = fonts_a(cleanFamily);
  const savedVariants = [];
  const savedFiles = [];
  const savedWeights = [];

  for (let i = 0; i < faces.length; i = i + 1) {
    const face = faces[i];
    let fileExtension = '.ttf';
    if (face.url.toLowerCase().includes('.otf')) {
      fileExtension = '.otf';
    }
    const fileName = safeFamily + '-' + face.weight + '-' + face.style + fileExtension;
    const filePath = path.join(fontsDir, fileName);

    log.trace('downloading font file', { url: face.url, filePath: filePath });
    // Step 6: download the font binary from Google Fonts.
    const fontResponse = await fetchFn(face.url);
    if (fontResponse.ok === false) {
      throw new Error('Failed to download font file "' + face.url + '" (HTTP ' + fontResponse.status + ').');
    }
    const arrayBuffer = await fontResponse.arrayBuffer();
    // Step 7: wrap the downloaded bytes in a Node Buffer and write to disk.
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(filePath, buffer);

    savedVariants.push({ weight: face.weight, style: face.style, file: fileName });
    if (savedFiles.includes(fileName) === false) {
      savedFiles.push(fileName);
    }
    if (savedWeights.includes(face.weight) === false) {
      savedWeights.push(face.weight);
    }
  }
  // Step 8: sort saved weights ascending.
  savedWeights.sort(function (first, second) {
    return first - second;
  });

  const catalogInfo = fonts_e(cleanFamily);
  let license = 'OFL-1.1';
  let canonicalFamily = cleanFamily;
  if (catalogInfo !== null) {
    license = catalogInfo.license;
    canonicalFamily = catalogInfo.family;
  }

  const entry = {
    family: canonicalFamily,
    source: 'google',
    weights: savedWeights,
    files: savedFiles,
    variants: savedVariants,
    license: license,
    personalOnly: false,
    addedAt: fonts_d(),
  };
  const saved = fonts_g(index, entry);
  writeFontIndex(index, settings);
  log.exit({ cached: false, family: saved.family, files: saved.files.length });
  return saved;
}

/**
 * Copy a local font file (.ttf or .otf) into the library and record its license.
 * options.family   display family name (defaults to cleaned file name)
 * options.weight   100..900, "normal", or "bold" (default 400)
 * options.style    "normal" | "italic" | "oblique" (default "normal")
 * options.license  "personal" | "commercial" | "unknown" (default "unknown")
 * options.fontsDir custom font library directory
 */
export function installUserFont(sourcePath, options) {
  const log = getDebugger('installUserFont');
  let settings = {};
  if (options !== undefined) {
    settings = options;
  }
  if (typeof sourcePath !== 'string' || sourcePath.trim() === '') {
    throw new Error('Font file path is required.');
  }
  // Step 1: resolve the source file path to an absolute path.
  const absoluteSource = path.resolve(sourcePath);
  if (fs.existsSync(absoluteSource) === false) {
    throw new Error('Font file not found: ' + absoluteSource);
  }

  // Step 2: check the file extension in lowercase.
  const extension = path.extname(absoluteSource).toLowerCase();
  if (extension === '.woff' || extension === '.woff2') {
    throw new Error('Font format "' + extension + '" is not supported directly yet. Convert it to .ttf or .otf first.');
  }
  if (ACCEPTED_EXTENSIONS.includes(extension) === false) {
    throw new Error('Unsupported font format "' + extension + '". Allowed: ' + ACCEPTED_EXTENSIONS.join(', '));
  }

  let license = 'unknown';
  if (settings.license !== undefined && settings.license !== '') {
    license = String(settings.license).trim().toLowerCase();
  }
  if (USER_LICENSES.includes(license) === false) {
    throw new Error('Invalid license "' + settings.license + '". Allowed: ' + USER_LICENSES.join(' | '));
  }

  const weight = fonts_b(settings.weight);
  const style = fonts_c(settings.style);

  let family = '';
  if (settings.family !== undefined && String(settings.family).trim() !== '') {
    family = String(settings.family).trim();
  } else {
    // Step 3: derive a readable family name from the file name without its extension.
    const stem = path.basename(absoluteSource, extension);
    family = stem.replace(/[-_]+/g, ' ').trim();
  }
  if (family === '') {
    throw new Error('Could not determine font family name. Pass --family "<name>".');
  }

  const fontsDir = getFontsDir(settings);
  // Step 4: make sure the fonts library folder exists.
  fs.mkdirSync(fontsDir, { recursive: true });
  const safeFamily = fonts_a(family);
  const fileName = safeFamily + '-' + weight + '-' + style + extension;
  const destination = path.join(fontsDir, fileName);

  // Step 5: copy the font file into the library folder.
  fs.copyFileSync(absoluteSource, destination);

  let personalOnly = false;
  if (license === 'personal') {
    personalOnly = true;
  }
  log.enter({ source: absoluteSource, family: family, weight: weight, style: style, license: license, personalOnly: personalOnly });

  const index = readFontIndex(settings);
  const entry = {
    family: family,
    source: 'user',
    weights: [weight],
    files: [fileName],
    variants: [{ weight: weight, style: style, file: fileName }],
    license: license,
    personalOnly: personalOnly,
    addedAt: fonts_d(),
  };
  const saved = fonts_g(index, entry);
  writeFontIndex(index, settings);
  log.exit({ family: saved.family, fileName: fileName, personalOnly: saved.personalOnly });
  return saved;
}

/** Remove a font family from fonts.json and delete its files from <fontsDir>. */
export function removeFont(family, options) {
  const log = getDebugger('removeFont');
  if (typeof family !== 'string' || family.trim() === '') {
    throw new Error('Font family name is required.');
  }
  const needle = family.trim().toLowerCase();
  const fontsDir = getFontsDir(options);
  const index = readFontIndex(options);
  let removedEntry = null;
  const kept = [];

  for (let i = 0; i < index.fonts.length; i = i + 1) {
    const entry = index.fonts[i];
    if (entry.family.toLowerCase() === needle) {
      removedEntry = entry;
    } else {
      kept.push(entry);
    }
  }
  if (removedEntry === null) {
    log.decide('font not found in index', { family: family });
    return false;
  }

  const files = removedEntry.files || [];
  for (let i = 0; i < files.length; i = i + 1) {
    const fullPath = path.join(fontsDir, files[i]);
    if (fs.existsSync(fullPath) === true) {
      // Step 1: delete the font file from disk.
      fs.unlinkSync(fullPath);
    }
  }

  index.fonts = kept;
  writeFontIndex(index, options);
  log.exit({ removed: removedEntry.family });
  return true;
}

/**
 * Look up a font family in fonts.json and pick the closest matching variant file.
 * Returns { entry, variant, filePath, personalOnly } or null if not found.
 */
export function resolveFont(family, options) {
  const log = getDebugger('resolveFont');
  if (typeof family !== 'string' || family.trim() === '') {
    return null;
  }
  let settings = {};
  if (options !== undefined) {
    settings = options;
  }
  const needle = family.trim().toLowerCase();
  const fontsDir = getFontsDir(settings);
  const index = readFontIndex(settings);

  let matchedEntry = null;
  for (let i = 0; i < index.fonts.length; i = i + 1) {
    const entry = index.fonts[i];
    if (entry.family.toLowerCase() === needle) {
      matchedEntry = entry;
      break;
    }
  }
  if (matchedEntry === null) {
    return null;
  }

  let wantedWeight = 400;
  try {
    wantedWeight = fonts_b(settings.weight);
  } catch (error) {
    log.trace('invalid requested weight, falling back to 400', { weight: settings.weight });
    wantedWeight = 400;
  }
  let wantedStyle = 'normal';
  try {
    wantedStyle = fonts_c(settings.style);
  } catch (error) {
    log.trace('invalid requested style, falling back to normal', { style: settings.style });
    wantedStyle = 'normal';
  }

  const variants = matchedEntry.variants || [];
  let bestVariant = null;
  let bestScore = Infinity;

  for (let i = 0; i < variants.length; i = i + 1) {
    const variant = variants[i];
    const fullPath = path.join(fontsDir, variant.file);
    if (fs.existsSync(fullPath) === false) {
      continue;
    }
    // Lower score is better: exact style match beats mismatched style; closer weight wins.
    let stylePenalty = 0;
    if (variant.style !== wantedStyle) {
      stylePenalty = 1000;
    }
    // Step 1: measure how far this variant weight is from the requested weight.
    const weightDistance = Math.abs(variant.weight - wantedWeight);
    const score = stylePenalty + weightDistance;
    if (score < bestScore) {
      bestScore = score;
      bestVariant = variant;
    }
  }

  if (bestVariant === null) {
    // Fallback for older index entries that only list files[].
    const files = matchedEntry.files || [];
    for (let i = 0; i < files.length; i = i + 1) {
      const fullPath = path.join(fontsDir, files[i]);
      if (fs.existsSync(fullPath) === true) {
        bestVariant = { weight: 400, style: 'normal', file: files[i] };
        break;
      }
    }
  }
  if (bestVariant === null) {
    return null;
  }

  const resolvedPath = path.join(fontsDir, bestVariant.file);
  let personalOnly = false;
  if (matchedEntry.personalOnly === true || matchedEntry.license === 'personal') {
    personalOnly = true;
  }
  log.trace('resolved library font', { family: matchedEntry.family, filePath: resolvedPath, personalOnly: personalOnly });
  return {
    entry: matchedEntry,
    variant: bestVariant,
    filePath: resolvedPath,
    personalOnly: personalOnly,
  };
}

/**
 * Scan a prepared IR for text layers using personal-only fonts.
 * Returns a list of warning messages for sharing/exporting.
 */
export function checkFontSharingWarnings(ir, options) {
  const warnings = [];
  const allLayers = [];
  const scenes = ir.scenes || [];
  for (let i = 0; i < scenes.length; i = i + 1) {
    const layers = scenes[i].layers || [];
    for (let j = 0; j < layers.length; j = j + 1) {
      allLayers.push(layers[j]);
    }
  }
  const globals = ir.global || [];
  for (let i = 0; i < globals.length; i = i + 1) {
    allLayers.push(globals[i]);
  }

  for (let i = 0; i < allLayers.length; i = i + 1) {
    const layer = allLayers[i];
    if (layer.type !== 'text') {
      continue;
    }
    if (layer.fontFile) {
      continue;
    }
    if (!layer.font) {
      continue;
    }
    const resolved = resolveFont(layer.font, {
      weight: layer.weight,
      style: layer.fontStyle,
      fontsDir: getFontsDir(options),
    });
    if (resolved !== null && resolved.personalOnly === true) {
      // Step 1: add a clear warning explaining that this font must not be bundled or shared.
      warnings.push(
        'text layer "' + layer.id + '": font "' + resolved.entry.family +
          '" is marked personal-only. Do not include this font file in shared or exported bundles.'
      );
    }
  }
  return warnings;
}
