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
