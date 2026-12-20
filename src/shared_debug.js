// File: shared_debug.js
// Called by: every module (shared helper, so it has no number).
// Calls: nothing inside the project.
//
// The debug logger. Debug is ON by default (see docs/DEBUGGING.md).
// How to turn it off: environment LOOPEDITOR_DEBUG=0, or configureDebug({ enabled: false }).

import fs from 'node:fs';
import path from 'node:path';

const LEVEL_NAMES = ['error', 'warn', 'info', 'debug', 'trace'];

const SECRET_KEY_WORDS = ['key', 'token', 'password', 'secret'];

// One shared settings object for the whole program.
const settings = {
  enabled: true,
  levelNumber: 3,
  onlyNames: [],
  printToTerminal: true,
  textFilePath: '',
  jsonFilePath: '',
  keepLines: [],
};

// Step 1: read the environment once when this file loads.
if (process.env.LOOPEDITOR_DEBUG === '0') {
  settings.enabled = false;
}
if (process.env.LOOPEDITOR_DEBUG_LEVEL) {
  const levelFromEnvironment = LEVEL_NAMES.indexOf(process.env.LOOPEDITOR_DEBUG_LEVEL);
  if (levelFromEnvironment >= 0) {
    settings.levelNumber = levelFromEnvironment;
  }
}

/**
 * Change the debug settings. Only the fields you give are changed.
 * options.enabled        true or false
 * options.level          'error' | 'warn' | 'info' | 'debug' | 'trace'
 * options.only           list of function names to show, empty list means all
 * options.terminal       true or false, print to the terminal (stderr)
 * options.directory      folder for the .log and .jsonl files, empty means no files
 */
export function configureDebug(options) {
  debug_configure_1(options);
}

function debug_configure_1(options) {
  if (options.enabled === true) {
    settings.enabled = true;
  } else if (options.enabled === false) {
    settings.enabled = false;
  }

  if (options.level !== undefined) {
    const levelNumber = LEVEL_NAMES.indexOf(options.level);
    if (levelNumber < 0) {
      throw new Error('Unknown debug level "' + options.level + '". Allowed: ' + LEVEL_NAMES.join(', '));
    }
    settings.levelNumber = levelNumber;
  }

  if (Array.isArray(options.only)) {
    settings.onlyNames = options.only;
  }

  if (options.terminal === true) {
    settings.printToTerminal = true;
  } else if (options.terminal === false) {
    settings.printToTerminal = false;
  }

  if (typeof options.directory === 'string' && options.directory !== '') {
    // Step 1: make the folder (and parents) if it is missing.
    fs.mkdirSync(options.directory, { recursive: true });
    // Step 2: build a file name from the current date and time, safe for all systems.
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    settings.textFilePath = path.join(options.directory, 'loopeditor-' + stamp + '.log');
    settings.jsonFilePath = path.join(options.directory, 'loopeditor-' + stamp + '.jsonl');
  }
}

/** Return the current settings (a copy), useful for tests and for printing. */
export function getDebugSettings() {
  return {
    enabled: settings.enabled,
    level: LEVEL_NAMES[settings.levelNumber],
    only: settings.onlyNames.slice(),
    textFilePath: settings.textFilePath,
    jsonFilePath: settings.jsonFilePath,
  };
}

/** The last 500 log lines kept in memory (objects). Used to write the run summary. */
export function getRecentDebugLines() {
  return settings.keepLines.slice();
}

/** Write logs/last-run-summary.json. Call it at the end of a run. */
export function writeRunSummary(directory, summary) {
  fs.mkdirSync(directory, { recursive: true });
  const summaryPath = path.join(directory, 'last-run-summary.json');
  // Step 1: turn the summary object into text with 2 spaces of indent.
  const text = JSON.stringify(summary, null, 2);
  fs.writeFileSync(summaryPath, text);
  return summaryPath;
}

function isSecretKey(keyName) {
  const lowerName = String(keyName).toLowerCase();
  for (let i = 0; i < SECRET_KEY_WORDS.length; i = i + 1) {
    if (lowerName.includes(SECRET_KEY_WORDS[i])) {
      return true;
    }
  }
  return false;
}

function shortValue(value) {
  let text = '';
  if (typeof value === 'string') {
    text = value;
  } else {
    // Step 1: turn any other value into JSON text.
    text = JSON.stringify(value);
  }
  if (text === undefined) {
    text = 'undefined';
  }
  if (text.length > 160) {
    // Step 2: keep the first 160 characters only.
    text = text.slice(0, 160) + '...';
  }
  return text;
}

function formatPairs(data) {
  if (data === undefined || data === null) {
    return '';
  }
  const parts = [];
  // Step 1: get the list of keys of the data object.
  const keys = Object.keys(data);
  for (let i = 0; i < keys.length; i = i + 1) {
    const keyName = keys[i];
    let valueText = '';
    if (isSecretKey(keyName)) {
      valueText = '***';
    } else {
      valueText = shortValue(data[keyName]);
    }
    // Step 2: add one "key=value" piece to the list.
    parts.push(keyName + '=' + valueText);
  }
  // Step 3: join the pieces with one space between them.
  return parts.join(' ');
}

function cleanData(data) {
  if (data === undefined || data === null) {
    return {};
  }
  const copy = {};
  const keys = Object.keys(data);
  for (let i = 0; i < keys.length; i = i + 1) {
    if (isSecretKey(keys[i])) {
      copy[keys[i]] = '***';
    } else {
      copy[keys[i]] = data[keys[i]];
    }
  }
  return copy;
}

function shouldShow(functionName, levelNumber) {
  if (settings.enabled === false) {
    return false;
  }
  if (levelNumber > settings.levelNumber) {
    return false;
  }
  if (settings.onlyNames.length > 0) {
    if (settings.onlyNames.includes(functionName) === false) {
      return false;
    }
  }
  return true;
}

function writeLine(functionName, levelNumber, eventName, message, data) {
  if (shouldShow(functionName, levelNumber) === false) {
    return;
  }
  // Step 1: get the time as text like 2026-12-19T13:00:00.000Z and cut out the clock part.
  const clock = new Date().toISOString().slice(11, 23);
  const levelText = LEVEL_NAMES[levelNumber].toUpperCase();
  let line = clock + ' [' + levelText + '] [' + functionName + '] ' + eventName;
  if (message !== '') {
    line = line + ' ' + message;
  }
  const pairs = formatPairs(data);
  if (pairs !== '') {
    line = line + ' ' + pairs;
  }

  if (settings.printToTerminal === true) {
    process.stderr.write(line + '\n');
  }
  if (settings.textFilePath !== '') {
    fs.appendFileSync(settings.textFilePath, line + '\n');
  }

  const record = {
    time: new Date().toISOString(),
    level: LEVEL_NAMES[levelNumber],
    fn: functionName,
    event: eventName,
    message: message,
    data: cleanData(data),
  };
  if (settings.jsonFilePath !== '') {
    fs.appendFileSync(settings.jsonFilePath, JSON.stringify(record) + '\n');
  }

  // Step 2: add the record to the memory list and drop the oldest when we pass 500.
  settings.keepLines.push(record);
  if (settings.keepLines.length > 500) {
    settings.keepLines.shift();
  }
}

/**
 * Get a logger for one function. Always pass the linear function name, for example 'scene_1_a'.
 * Methods: enter, decide, info, warn, error, trace, exit, failed.
 */
export function getDebugger(functionName) {
  return {
    enter(data) {
      writeLine(functionName, 3, 'enter', '', data);
    },
    decide(message, data) {
      writeLine(functionName, 3, 'decide', message, data);
    },
    info(message, data) {
      writeLine(functionName, 2, 'info', message, data);
    },
    warn(message, data) {
      writeLine(functionName, 1, 'warn', message, data);
    },
    error(message, data) {
      writeLine(functionName, 0, 'error', message, data);
    },
    trace(message, data) {
      writeLine(functionName, 4, 'trace', message, data);
    },
    exit(data) {
      writeLine(functionName, 3, 'exit', '', data);
    },
    failed(message, data) {
      writeLine(functionName, 0, 'failed', message, data);
    },
  };
}
