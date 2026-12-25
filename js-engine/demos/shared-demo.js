// File: js-engine/demos/shared-demo.js
// Shared navigation bar and snippet builders for all js-engine HTML demo pages.

export function renderTopNav(activeFileName) {
  const navItems = [
    { href: 'index.html', label: 'Hub & Playground' },
    { href: 'verification-workbench.html', label: 'Verification Workbench' },
    { href: 'hero-animations.html', label: 'Hero Sections' },
    { href: 'page-animations.html', label: 'Page Scroll' },
    { href: 'web-ui-animations.html', label: 'Web UI' },
  ];
  let linksHtml = '';
  for (let i = 0; i < navItems.length; i = i + 1) {
    const item = navItems[i];
    let cls = '';
    if (item.href === activeFileName) {
      cls = ' class="active"';
    }
    linksHtml = linksHtml + '<a href="' + item.href + '"' + cls + '>' + item.label + '</a>';
  }
  const header = document.getElementById('topbar');
  if (header !== null) {
    header.innerHTML = '<a class="brand" href="index.html">LoopEditor <span>JS Engine</span> · 19 Packs / 108 Pilot Specs</a><nav class="nav">' + linksHtml + '</nav>';
  }
}

export function buildJsSnippet(spec) {
  return [
    "import { engine_1_mount } from '../src/engine_1.js';",
    "import { PILOT_CATALOG } from './pilot-data.js';",
    '',
    "const spec = PILOT_CATALOG.items.find(function (item) {",
    "  return item.catalog_id === '" + spec.catalog_id + "';",
    '});',
    "engine_1_mount(document.getElementById('stage'), spec, {",
    '  duration: ' + String(spec.default_duration) + ',',
    '  loop: true,',
    '});',
  ].join('\n');
}

export function buildLoopEditorSnippet(spec) {
  if (spec.pack_index === 1) {
    return JSON.stringify({
      id: 'scene-2',
      effectTransition: {
        catalogId: spec.catalog_id,
        duration: spec.default_duration,
      },
      layers: [],
    }, null, 2);
  }
  return JSON.stringify({
    type: 'effect',
    catalogId: spec.catalog_id,
    duration: spec.default_duration,
  }, null, 2);
}

export function buildAeSnippetPreview(spec) {
  const lines = [
    '// After Effects ExtendScript preview (' + spec.catalog_id + ')',
    '// Run ae-plugin/src/ae_compiler_1.js for full runnable .jsx',
    'app.beginUndoGroup("LoopEditor: ' + spec.display_name + '");',
    '// Reference: ' + spec.reference.url + ' (Tile #' + spec.reference.serial + ')',
  ];
  if (spec.is_3d === true) {
    lines.push('layer.threeDLayer = true;');
    lines.push('layer.property("Opacity").expression = "if (toCompVec([0, 0, 1])[2] < 0) { 0; } else { value; }";');
  }
  lines.push('app.endUndoGroup();');
  return lines.join('\n');
}

// loadDemoBackdrops: loads private Magnific core assets from /library/core-assets/manifest.json
// when available, then appends built-in /assets/ media plus Studio Dark and Alpha Checkerboard.
export async function loadDemoBackdrops() {
  const options = [
    { id: 'auto', label: 'Auto (Smart Backdrop)', kind: 'auto', url: '' },
    { id: 'none', label: 'Studio Dark (No Media)', kind: 'none', url: '' },
    { id: 'checkerboard', label: 'Alpha Checkerboard', kind: 'checkerboard', url: '' },
  ];
  let source = 'builtin-fallback';
  let magnificCount = 0;

  if (typeof fetch === 'function' && window.location.protocol !== 'file:') {
    try {
      const res = await fetch('/library/core-assets/manifest.json', { cache: 'no-store' });
      if (res.ok === true) {
        const manifest = await res.json();
        if (Array.isArray(manifest.items)) {
          for (let i = 0; i < manifest.items.length; i = i + 1) {
            const item = manifest.items[i];
            if (item.kind === 'videos' || item.kind === 'images') {
              let kindLabel = 'Image';
              if (item.kind === 'videos') {
                kindLabel = 'Video';
              }
              options.push({
                id: item.id,
                label: 'Magnific ' + kindLabel + ': ' + (item.title || item.filename),
                kind: item.kind,
                url: item.webPath,
                provider: 'magnific',
              });
              magnificCount = magnificCount + 1;
            }
          }
          if (magnificCount > 0) {
            source = 'magnific';
          }
        }
      }
    } catch (ignoreErr) {
      // Manifest not present yet; fall through cleanly to built-in sample media.
    }
  }

  const builtins = [
    { id: 'builtin-video-landscape', label: 'Built-in Video: clip_landscape.mp4', kind: 'videos', url: '/assets/clip_landscape.mp4', provider: 'builtin' },
    { id: 'builtin-photo-1', label: 'Built-in Photo: photo1.jpg (Blue)', kind: 'images', url: '/assets/photo1.jpg', provider: 'builtin' },
    { id: 'builtin-photo-2', label: 'Built-in Photo: photo2.jpg (Red)', kind: 'images', url: '/assets/photo2.jpg', provider: 'builtin' },
    { id: 'builtin-photo-3', label: 'Built-in Photo: photo3.jpg (Green)', kind: 'images', url: '/assets/photo3.jpg', provider: 'builtin' },
  ];
  for (let i = 0; i < builtins.length; i = i + 1) {
    options.push(builtins[i]);
  }

  return {
    source: source,
    magnificCount: magnificCount,
    options: options,
  };
}

export function shouldUseMediaBackdropFor(spec) {
  if (!spec) {
    return false;
  }
  const p = spec.pack_slug;
  if (p === 'overlays' || p === '2d-special-effects' || p === 'filmmakers-transitions' || p === 'social-media' || p === 'essential-typography' || p === 'cinematic-titles' || p === '3d-titles') {
    return true;
  }
  return false;
}

// prepareCompositeStage: splits a stage into a backdrop layer + foreground layer with optional blend mode.
export function prepareCompositeStage(stageElement, backdropChoice, spec) {
  stageElement.innerHTML = '';
  stageElement.classList.remove('checkerboard');

  let resolved = backdropChoice;
  if (resolved && resolved.kind === 'auto') {
    if (shouldUseMediaBackdropFor(spec)) {
      resolved = null;
    } else {
      resolved = { id: 'none', kind: 'none', url: '' };
    }
  }

  if (resolved && resolved.kind === 'checkerboard') {
    stageElement.classList.add('checkerboard');
  } else if (resolved && (resolved.kind === 'videos' || resolved.kind === 'images') && resolved.url !== '') {
    const bgDiv = document.createElement('div');
    bgDiv.className = 'stage-backdrop';
    if (resolved.kind === 'videos') {
      const video = document.createElement('video');
      video.src = resolved.url;
      video.autoplay = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      bgDiv.appendChild(video);
    } else {
      const img = document.createElement('img');
      img.src = resolved.url;
      img.alt = resolved.label || 'Backdrop media';
      bgDiv.appendChild(img);
    }
    stageElement.appendChild(bgDiv);
  }

  const fgDiv = document.createElement('div');
  fgDiv.className = 'stage-foreground';
  if (spec && spec.asset_spec && typeof spec.asset_spec.blend_mode === 'string' && spec.asset_spec.blend_mode !== 'normal') {
    if (resolved && (resolved.kind === 'videos' || resolved.kind === 'images')) {
      fgDiv.style.mixBlendMode = spec.asset_spec.blend_mode;
    }
  }
  stageElement.appendChild(fgDiv);
  return fgDiv;
}

export function pickFirstMediaBackdrop(backdropInfo) {
  if (!backdropInfo || !Array.isArray(backdropInfo.options)) {
    return null;
  }
  for (let i = 0; i < backdropInfo.options.length; i = i + 1) {
    const opt = backdropInfo.options[i];
    if (opt.kind === 'videos' && opt.provider === 'magnific') {
      return opt;
    }
  }
  for (let i = 0; i < backdropInfo.options.length; i = i + 1) {
    const opt = backdropInfo.options[i];
    if (opt.kind === 'videos') {
      return opt;
    }
  }
  for (let i = 0; i < backdropInfo.options.length; i = i + 1) {
    const opt = backdropInfo.options[i];
    if (opt.kind === 'images') {
      return opt;
    }
  }
  return null;
}
