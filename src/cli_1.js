// File: cli_1.js
// Step 1 of the command line tool: read the arguments, then run the chosen command.
// Called by: bin/vforge.js
// Calls: project.js, planner_2.js, runner_4.js, probe.js, shared_debug.js (children below: cli_1_a ... cli_1_c)

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { loadProject, prepare } from './project.js';
import { createPlan, serializePlan } from './planner_2.js';
import { runner_4 } from './runner_4.js';
import { ffprobe } from './probe.js';
import { PROFILES } from './profiles.js';
import { configureDebug, getDebugger, getRecentDebugLines, writeRunSummary } from './shared_debug.js';
import { listFonts, searchGoogleFonts, addGoogleFont, installUserFont, removeFont } from './shared_fonts.js';
import { selectExports, resolveExportOutputPath } from './shared_exports.js';

const HELP_TEXT = `vforge <command> [options]

  render <project.(json|js|php)|->   validate, plan and render
  plan   <project>                   same as render --dry-run (prints timeline + filtergraphs)
  validate <project>                 schema + variable check only
  probe  <media>                     show normalised ffprobe metadata
  templates                          list bundled example templates
  fonts list                         list installed library fonts
  fonts search <query>               search the offline Google Fonts catalog
  fonts add-google <family>          download and cache a Google Font (--weights 400,700 --italic)
  fonts install <file>               install a local .ttf/.otf font (--family, --weight, --style, --license)
  fonts remove <family>              remove a font from the library

Options
  -o, --out <file>        output file (default out/<name>.mp4)
  -p, --profile <name>    ${Object.keys(PROFILES).join(' | ')}
      --var k=v           template variable (repeatable)      --vars file.json   variables from JSON
      --ratio 9:16        re-target aspect ratio              --size 1080x1920   explicit size
      --export <names>    render named targets from "exports" (comma list or "all")
      --dry-run           print plan JSON, do not encode
      --jobs N            parallel scene chunks (default 2)   --cache-dir <dir>   (default .vforge-cache)
      --no-cache          ignore cached chunks
      --fonts-dir <dir>   font library folder (default library/fonts)
      --weights <list>    comma list for add-google (default 400,700)
      --italic            include italic variants for add-google
      --family <name>     font family name for fonts install
      --weight <value>    font weight for fonts install (default 400)
      --style <value>     normal | italic | oblique for fonts install (default normal)
      --license <value>   personal | commercial | unknown for fonts install (default unknown)

Debug (ON by default, see docs/DEBUGGING.md)
      --no-debug              turn debug logging off
      --debug-level <level>   error | warn | info | debug | trace
      --debug-only <names>    comma list of function names, for example scene_1_a,runner_4
      --debug-dir <dir>       folder for .log and .jsonl files (default ./logs)`;

/** The program entry. Returns the exit code (0 means success). */
export async function cli_1(argumentList) {
  // Step 1: read the options from the argument list.
  const parsed = parseArgs({
    args: argumentList,
    allowPositionals: true,
    options: {
      out: { type: 'string', short: 'o' },
      profile: { type: 'string', short: 'p', default: 'final-1080p-hq' },
      var: { type: 'string', multiple: true },
      vars: { type: 'string' },
      ratio: { type: 'string' },
      size: { type: 'string' },
      export: { type: 'string' },
      'dry-run': { type: 'boolean' },
      jobs: { type: 'string', default: '2' },
      'cache-dir': { type: 'string' },
      'no-cache': { type: 'boolean' },
      'no-debug': { type: 'boolean' },
      'debug-level': { type: 'string' },
      'debug-only': { type: 'string' },
      'debug-dir': { type: 'string' },
      'fonts-dir': { type: 'string' },
      weights: { type: 'string' },
      italic: { type: 'boolean' },
      family: { type: 'string' },
      weight: { type: 'string' },
      style: { type: 'string' },
      license: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const values = parsed.values;
  const command = parsed.positionals[0];
  const file = parsed.positionals[1];
  const extraArgument = parsed.positionals[2];

  cli_1_a(values);
  const log = getDebugger('cli_1');
  log.enter({ command: command, file: file });

  if (command === undefined || values.help === true) {
    console.log(HELP_TEXT);
    if (command === undefined) {
      return 1;
    }
    return 0;
  }

  const startTime = Date.now();
  let exitCode = 0;
  let failedMessage = '';
  try {
    await cli_1_c(command, file, values, cli_1_b(values), extraArgument);
  } catch (error) {
    exitCode = 1;
    failedMessage = error.message;
    log.failed('command failed', { message: error.message });
    if (error.name === 'ValidationError') {
      console.error(error.message);
    } else {
      console.error('error: ' + error.message);
    }
  }

  // Step 2: write the run summary file when debug files are on.
  if (values['no-debug'] !== true) {
    const summaryDirectory = values['debug-dir'] || 'logs';
    writeRunSummary(summaryDirectory, {
      command: command,
      file: file,
      ok: exitCode === 0,
      failedMessage: failedMessage,
      seconds: (Date.now() - startTime) / 1000,
      lastLines: getRecentDebugLines().slice(-40),
    });
  }
  log.exit({ exitCode: exitCode });
  return exitCode;
}

// Child a: apply the debug options.
function cli_1_a(values) {
  const debugOptions = {};
  if (values['no-debug'] === true) {
    debugOptions.enabled = false;
  } else {
    debugOptions.enabled = true;
    // Step 1: when debug is on, always write log files (default folder is ./logs).
    debugOptions.directory = values['debug-dir'] || 'logs';
  }
  if (values['debug-level'] !== undefined) {
    debugOptions.level = values['debug-level'];
  }
  if (values['debug-only'] !== undefined) {
    // Step 2: cut "a,b,c" into the list ["a","b","c"].
    debugOptions.only = values['debug-only'].split(',');
  }
  configureDebug(debugOptions);
}

// Child b: build the variables object from --vars and --var.
function cli_1_b(values) {
  const variables = {};
  if (values.vars !== undefined) {
    // Step 1: read the file as text, then turn the JSON text into an object.
    const text = fs.readFileSync(values.vars, 'utf8');
    Object.assign(variables, JSON.parse(text));
  }
  const pairs = values.var || [];
  for (let i = 0; i < pairs.length; i = i + 1) {
    const equalsPosition = pairs[i].indexOf('=');
    const name = pairs[i].slice(0, equalsPosition);
    const value = pairs[i].slice(equalsPosition + 1);
    variables[name] = value;
  }
  // Step 2: numbers typed on the command line arrive as text, so turn "100" into 100.
  const names = Object.keys(variables);
  for (let i = 0; i < names.length; i = i + 1) {
    const value = variables[names[i]];
    if (typeof value === 'string' && value !== '' && isNaN(value) === false) {
      variables[names[i]] = Number(value);
    }
  }
  return variables;
}

// Child c: run one command.
async function cli_1_c(command, file, values, variables, extraArgument) {
  const log = getDebugger('cli_1_c');
  log.enter({ command: command });

  if (command === 'fonts') {
    await cli_1_d(file, extraArgument, values);
    return;
  }

  if (command === 'templates') {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const folder = path.join(here, '..', 'templates');
    // Step 1: list the folder and sort the names A to Z.
    const names = fs.readdirSync(folder).sort();
    for (let i = 0; i < names.length; i = i + 1) {
      console.log(path.join('templates', names[i]));
    }
    return;
  }

  if (command === 'probe') {
    console.log(JSON.stringify(await ffprobe(file), null, 2));
    return;
  }

  if (command === 'render' || command === 'plan' || command === 'validate') {
    if (file === undefined) {
      throw new Error('missing project file');
    }
    const loaded = await loadProject(file, variables);

    if ((command === 'render' || command === 'plan') && values.export !== undefined) {
      const targets = selectExports(loaded.doc, values.export);
      let dryRunExport = false;
      if (command === 'plan' || values['dry-run'] === true) {
        dryRunExport = true;
      }
      let cacheFolderExport = '.vforge-cache';
      if (values['cache-dir'] !== undefined) {
        cacheFolderExport = values['cache-dir'];
      }
      cacheFolderExport = path.resolve(cacheFolderExport);
      let rawDocName = path.basename(file, path.extname(file));
      if (loaded.doc.meta && loaded.doc.meta.name) {
        rawDocName = loaded.doc.meta.name;
      }
      const docName = rawDocName.replace(/[^\w-]+/g, '_');
      let baseOut = 'out/' + docName + '.mp4';
      if (values.out !== undefined) {
        baseOut = values.out;
      }
      const planResults = [];
      for (let t = 0; t < targets.length; t = t + 1) {
        const target = targets[t];
        const targetIr = prepare(loaded.doc, {
          vars: variables,
          baseDir: loaded.baseDir,
          size: target.size,
          ratio: target.ratio,
          exportName: target.name,
          safeZone: target.safeZone,
        });
        let targetProfile = values.profile;
        if (target.profile) {
          targetProfile = target.profile;
        }
        const targetOut = resolveExportOutputPath(baseOut, target);
        const targetPlan = await createPlan(targetIr, {
          out: targetOut,
          profileName: targetProfile,
          cacheDir: cacheFolderExport,
          dryRun: dryRunExport,
        });
        if (values['no-cache'] === true) {
          for (let i = 0; i < targetPlan.steps.length; i = i + 1) {
            targetPlan.steps[i].cached = false;
          }
        }
        if (dryRunExport === true) {
          planResults.push({ name: target.name, plan: serializePlan(targetPlan, { relativeTo: cacheFolderExport }) });
        } else {
          for (let i = 0; i < targetPlan.warnings.length; i = i + 1) {
            console.error('warn (' + target.name + '): ' + targetPlan.warnings[i]);
          }
          console.error('[' + target.name + '] strategy: ' + targetPlan.strategy + '  (' + targetPlan.reasons.join('; ') + ')');
          await runner_4(targetPlan, {
            jobs: Number(values.jobs),
            log: function (message) {
              console.error('[' + target.name + '] ' + message);
            },
          });
          console.error('[' + target.name + '] done -> ' + targetPlan.output);
        }
      }
      if (dryRunExport === true) {
        console.log(JSON.stringify({ exports: planResults }, null, 2));
      }
      return;
    }

    const ir = prepare(loaded.doc, { vars: variables, baseDir: loaded.baseDir, size: values.size, ratio: values.ratio });

    if (command === 'validate') {
      console.log(
        'OK  schemaVersion ' + ir.schemaVersion + ', ' + ir.scenes.length + ' scene(s), ' + ir.global.length +
          ' global layer(s), ' + ir.composition.width + 'x' + ir.composition.height + '@' + ir.composition.fps
      );
      return;
    }

    let dryRun = false;
    if (command === 'plan' || values['dry-run'] === true) {
      dryRun = true;
    }
    // Step 2: make a safe file name from the project name (letters, digits, _ and - only).
    let baseName = path.basename(file, path.extname(file));
    if (ir.meta.name !== undefined) {
      baseName = ir.meta.name;
    }
    baseName = baseName.replace(/[^\w-]+/g, '_');
    let outputFile = 'out/' + baseName + '.mp4';
    if (values.out !== undefined) {
      outputFile = values.out;
    }
    let cacheFolder = '.vforge-cache';
    if (values['cache-dir'] !== undefined) {
      cacheFolder = values['cache-dir'];
    }
    cacheFolder = path.resolve(cacheFolder);

    const plan = await createPlan(ir, { out: outputFile, profileName: values.profile, cacheDir: cacheFolder, dryRun: dryRun });
    if (values['no-cache'] === true) {
      for (let i = 0; i < plan.steps.length; i = i + 1) {
        plan.steps[i].cached = false;
      }
    }

    if (dryRun === true) {
      console.log(JSON.stringify(serializePlan(plan, { relativeTo: cacheFolder }), null, 2));
      return;
    }

    for (let i = 0; i < plan.warnings.length; i = i + 1) {
      console.error('warn: ' + plan.warnings[i]);
    }
    console.error('strategy: ' + plan.strategy + '  (' + plan.reasons.join('; ') + ')');
    let lastShown = 0;
    await runner_4(plan, {
      jobs: Number(values.jobs),
      log: function (message) {
        console.error(message);
      },
      onProgress: function (stepId, fraction) {
        if (fraction - lastShown > 0.1 || fraction === 1) {
          lastShown = fraction;
          process.stderr.write('  ' + stepId + ' ' + Math.floor(fraction * 100) + '%\r');
        }
      },
    });
    console.error('\ndone -> ' + plan.output);
    return;
  }

  console.log(HELP_TEXT);
  throw new Error('unknown command "' + command + '"');
}

// Child d: handle "vforge fonts <subcommand> [target]".
async function cli_1_d(subcommand, target, values) {
  const log = getDebugger('cli_1_d');
  log.enter({ subcommand: subcommand, target: target });
  const fontOptions = {};
  if (values['fonts-dir'] !== undefined) {
    fontOptions.fontsDir = values['fonts-dir'];
  }

  if (subcommand === 'list') {
    const entries = listFonts(fontOptions);
    if (entries.length === 0) {
      console.log('No fonts installed in library.');
      return;
    }
    for (let i = 0; i < entries.length; i = i + 1) {
      const entry = entries[i];
      let note = '';
      if (entry.personalOnly === true) {
        note = ' [personal-only]';
      }
      // Step 1: join weight numbers with commas for display.
      const weightText = entry.weights.join(',');
      console.log(entry.family + '  (' + entry.source + ', weights: ' + weightText + ', license: ' + entry.license + ')' + note);
    }
    return;
  }

  if (subcommand === 'search') {
    const matches = searchGoogleFonts(target);
    if (matches.length === 0) {
      console.log('No matching Google Fonts found.');
      return;
    }
    for (let i = 0; i < matches.length; i = i + 1) {
      const item = matches[i];
      console.log(item.family + '  (' + item.category + ', weights: ' + item.weights.join(',') + ', license: ' + item.license + ')');
    }
    return;
  }

  if (subcommand === 'add-google') {
    if (target === undefined || target === '') {
      throw new Error('missing font family name. Usage: vforge fonts add-google "Poppins" --weights 400,700');
    }
    if (values.weights !== undefined) {
      fontOptions.weights = values.weights;
    }
    if (values.italic === true) {
      fontOptions.italic = true;
    }
    const added = await addGoogleFont(target, fontOptions);
    console.log('Added Google Font: ' + added.family + ' (' + added.files.join(', ') + ')');
    return;
  }

  if (subcommand === 'install') {
    if (target === undefined || target === '') {
      throw new Error('missing font file path. Usage: vforge fonts install ./MyFont.ttf --license personal');
    }
    if (values.family !== undefined) {
      fontOptions.family = values.family;
    }
    if (values.weight !== undefined) {
      fontOptions.weight = values.weight;
    }
    if (values.style !== undefined) {
      fontOptions.style = values.style;
    }
    if (values.license !== undefined) {
      fontOptions.license = values.license;
    }
    const installed = installUserFont(target, fontOptions);
    let label = '';
    if (installed.personalOnly === true) {
      label = ' [personal-only: do not share or bundle]';
    }
    console.log('Installed user font: ' + installed.family + ' (' + installed.files.join(', ') + ', license: ' + installed.license + ')' + label);
    return;
  }

  if (subcommand === 'remove') {
    if (target === undefined || target === '') {
      throw new Error('missing font family name. Usage: vforge fonts remove "MyFont"');
    }
    const removed = removeFont(target, fontOptions);
    if (removed === true) {
      console.log('Removed font: ' + target);
    } else {
      console.log('Font not found: ' + target);
    }
    return;
  }

  throw new Error('unknown fonts subcommand "' + subcommand + '". Allowed: list | search | add-google | install | remove');
}
