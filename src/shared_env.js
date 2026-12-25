// File: src/shared_env.js
// Zero-dependency .env loader for local credentials (never logs secret values).
//
// Called by: src/shared_magnific.js, scripts/fetch_magnific_assets_1.js, src/index.js
// Calls: node:fs, node:path, src/shared_debug.js

import fs from 'node:fs';
import path from 'node:path';
import { getDebugger } from './shared_debug.js';

function stripMatchingQuotes(rawValue) {
  const value = String(rawValue);
  if (value.length >= 2) {
    const first = value.charAt(0);
    const last = value.charAt(value.length - 1);
    if (first === '"' && last === '"') {
      // Step 1: remove surrounding double quotes.
      return value.slice(1, value.length - 1);
    }
    if (first === "'" && last === "'") {
      // Step 2: remove surrounding single quotes.
      return value.slice(1, value.length - 1);
    }
  }
  return value;
}

function stripInlineComment(rawValue) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < rawValue.length; i = i + 1) {
    const ch = rawValue.charAt(i);
    if (ch === "'" && inDouble === false) {
      inSingle = !inSingle;
    } else if (ch === '"' && inSingle === false) {
      inDouble = !inDouble;
    } else if (ch === '#' && inSingle === false && inDouble === false) {
      // Step 1: ignore comments that start after whitespace outside quotes.
      if (i === 0 || rawValue.charAt(i - 1) === ' ' || rawValue.charAt(i - 1) === '\t') {
        return rawValue.slice(0, i).trim();
      }
    }
  }
  return rawValue.trim();
}

export function loadDotEnv(envPath, options) {
  const log = getDebugger('loadDotEnv');
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  let targetPath = path.resolve(process.cwd(), '.env');
  if (typeof envPath === 'string' && envPath !== '') {
    targetPath = path.resolve(envPath);
  }
  let applyToProcess = true;
  if (opts.applyToProcess === false) {
    applyToProcess = false;
  }

  log.enter({ targetPath: targetPath, applyToProcess: applyToProcess });
  if (fs.existsSync(targetPath) === false) {
    log.decide('env file not found');
    log.exit({ loaded: false, keyCount: 0 });
    return { loaded: false, path: targetPath, values: {}, keyCount: 0 };
  }

  // Step 1: read the .env file as UTF-8 text.
  const text = fs.readFileSync(targetPath, 'utf8');
  // Step 2: split the file into lines for Windows and Unix line endings.
  const lines = text.split(/\r?\n/);
  const parsedValues = {};
  let keyCount = 0;

  for (let i = 0; i < lines.length; i = i + 1) {
    let line = lines[i].trim();
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    if (line.startsWith('export ')) {
      line = line.slice(7).trim();
    }
    const equalsIndex = line.indexOf('=');
    if (equalsIndex <= 0) {
      continue;
    }
    const key = line.slice(0, equalsIndex).trim();
    if (key === '') {
      continue;
    }
    const rawVal = line.slice(equalsIndex + 1);
    const cleaned = stripMatchingQuotes(stripInlineComment(rawVal));
    parsedValues[key] = cleaned;
    keyCount = keyCount + 1;
    if (applyToProcess === true && process.env[key] === undefined) {
      process.env[key] = cleaned;
    }
  }

  // Note: intentionally only log the count, never any values.
  log.exit({ loaded: true, keyCount: keyCount });
  return { loaded: true, path: targetPath, values: parsedValues, keyCount: keyCount };
}

export function getEnvValue(names, options) {
  const log = getDebugger('getEnvValue');
  let nameList = [];
  if (Array.isArray(names)) {
    nameList = names;
  } else if (typeof names === 'string' && names !== '') {
    nameList = [names];
  }
  let opts = {};
  if (options !== undefined && options !== null) {
    opts = options;
  }
  let envMap = {};
  if (opts.envPath !== undefined) {
    const loaded = loadDotEnv(opts.envPath, { applyToProcess: false });
    envMap = loaded.values;
  } else {
    const loaded = loadDotEnv(undefined, { applyToProcess: true });
    envMap = loaded.values;
  }

  log.enter({ candidateCount: nameList.length });
  for (let i = 0; i < nameList.length; i = i + 1) {
    const name = nameList[i];
    const fromProcess = process.env[name];
    if (typeof fromProcess === 'string' && fromProcess.trim() !== '') {
      log.exit({ found: true, source: 'process.env', name: name });
      return fromProcess.trim();
    }
    const fromFile = envMap[name];
    if (typeof fromFile === 'string' && fromFile.trim() !== '') {
      log.exit({ found: true, source: 'dotenv', name: name });
      return fromFile.trim();
    }
  }
  log.exit({ found: false });
  return '';
}
