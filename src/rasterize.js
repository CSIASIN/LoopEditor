import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
const run = promisify(execFile);

/**
 * Rasterization pre-pass: SVG string -> transparent PNG at exact pixel size.
 * Backends (first available wins): @resvg/resvg-js (optional npm dep), rsvg-convert, ffmpeg's librsvg decoder.
 */
export async function pickRasterizer(caps) {
  try { await import('@resvg/resvg-js'); return 'resvg'; } catch { /* not installed */ }
  try { await run('rsvg-convert', ['--version']); return 'rsvg-convert'; } catch { /* no CLI */ }
  if (caps?.librsvg) return 'ffmpeg-librsvg';
  return null;
}

function hasLibraryFonts(fontsDir) {
  if (!fontsDir) {
    return false;
  }
  // Step 1: check that the fonts directory exists on disk.
  if (fs.existsSync(fontsDir) === false) {
    return false;
  }
  // Step 2: list files inside the fonts directory and look for .ttf or .otf.
  const entries = fs.readdirSync(fontsDir);
  for (let i = 0; i < entries.length; i = i + 1) {
    const ext = path.extname(entries[i]).toLowerCase();
    if (ext === '.ttf' || ext === '.otf') {
      return true;
    }
  }
  return false;
}

function buildFontconfigFile(outPng, fontsDir) {
  const safeDir = fontsDir.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const conf =
    '<?xml version="1.0"?>\n' +
    '<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">\n' +
    '<fontconfig>\n' +
    '  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>\n' +
    '  <include ignore_missing="yes">/opt/homebrew/etc/fonts/fonts.conf</include>\n' +
    '  <include ignore_missing="yes">/usr/local/etc/fonts/fonts.conf</include>\n' +
    '  <dir>' + safeDir + '</dir>\n' +
    '</fontconfig>\n';
  const confPath = outPng.replace(/\.png$/, '.fonts.conf');
  // Step 1: write the temporary fontconfig file next to the output PNG.
  fs.writeFileSync(confPath, conf, 'utf8');
  return confPath;
}

export async function svgToPng(svg, outPng, options) {
  const kind = options.kind;
  let ffmpeg = 'ffmpeg';
  if (options.ffmpeg !== undefined) {
    ffmpeg = options.ffmpeg;
  }
  const fontsDir = options.fontsDir;
  const useLibraryFonts = hasLibraryFonts(fontsDir);

  fs.mkdirSync(path.dirname(outPng), { recursive: true });
  if (kind === 'resvg') {
    const { Resvg } = await import('@resvg/resvg-js');
    const fontOptions = { loadSystemFonts: true };
    if (useLibraryFonts === true) {
      fontOptions.fontDirs = [fontsDir];
    }
    fs.writeFileSync(outPng, new Resvg(svg, { font: fontOptions }).render().asPng());
  } else {
    const tmp = outPng.replace(/\.png$/, '.svg');
    fs.writeFileSync(tmp, svg);
    let execOptions = undefined;
    if (useLibraryFonts === true) {
      const confPath = buildFontconfigFile(outPng, fontsDir);
      // Step 2: copy the current environment and point fontconfig at our generated config.
      const env = Object.assign({}, process.env, { FONTCONFIG_FILE: confPath });
      execOptions = { env: env };
    }
    if (kind === 'rsvg-convert') {
      await run('rsvg-convert', ['-o', outPng, tmp], execOptions);
    } else if (kind === 'ffmpeg-librsvg') {
      await run(ffmpeg, ['-y', '-v', 'error', '-i', tmp, '-frames:v', '1', '-pix_fmt', 'rgba', outPng], execOptions);
    } else {
      throw new Error('No SVG rasterizer available. Install @resvg/resvg-js, librsvg (rsvg-convert) or an ffmpeg built with --enable-librsvg.');
    }
  }
}
