// Tests for the debug logger (src/shared_debug.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { configureDebug, getDebugger, getDebugSettings, getRecentDebugLines } from '../src/shared_debug.js';

test('debug is on by default (unless LOOPEDITOR_DEBUG=0)', function () {
  // Step 1: this check only makes sense when the environment did not turn debug off.
  if (process.env.LOOPEDITOR_DEBUG === '0') {
    return;
  }
  assert.equal(getDebugSettings().enabled, true);
});

test('logger records enter/decide/exit and masks secrets', function () {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'le-debug-'));
  configureDebug({ enabled: true, level: 'trace', terminal: false, directory: directory, only: [] });
  const log = getDebugger('test_1_a');
  log.enter({ sceneId: 'intro', apiKey: 'SECRET123' });
  log.decide('duration is auto');
  log.exit({ ok: true });

  const lines = getRecentDebugLines().filter(function (line) {
    return line.fn === 'test_1_a';
  });
  assert.equal(lines.length, 3);
  assert.equal(lines[0].data.apiKey, '***');

  const settings = getDebugSettings();
  const text = fs.readFileSync(settings.textFilePath, 'utf8');
  assert.match(text, /\[test_1_a\] enter sceneId=intro apiKey=\*\*\*/);
  assert.equal(text.includes('SECRET123'), false);
  const jsonLines = fs.readFileSync(settings.jsonFilePath, 'utf8').trim().split('\n');
  assert.equal(jsonLines.length, 3);
  configureDebug({ enabled: false, directory: '' });
});

test('level and only filters work, bad level is rejected', function () {
  configureDebug({ enabled: true, level: 'warn', terminal: false, only: ['filter_1'] });
  const before = getRecentDebugLines().length;
  getDebugger('filter_1').info('hidden: level too quiet');
  getDebugger('filter_2').error('hidden: not in only list');
  getDebugger('filter_1').warn('shown');
  assert.equal(getRecentDebugLines().length, before + 1);
  assert.throws(function () {
    configureDebug({ level: 'loud' });
  }, /Allowed: error, warn, info, debug, trace/);
  configureDebug({ enabled: false, only: [] });
});
