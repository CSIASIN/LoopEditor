// File: js-engine/src/shared_debug.js
// Self-contained default-on debug logger for the standalone js-engine package.
// Works identically in Node.js and in browsers.
//
// Called by: engine_1.js, engine_1.a.js, engine_1.b.js, engine_1.c.js, engine_1.d.js
// Calls: console

const debugState = {
  enabled: true,
  level: 'debug',
};

function levelRank(levelName) {
  if (levelName === 'debug') {
    return 10;
  } else if (levelName === 'info') {
    return 20;
  } else if (levelName === 'warn') {
    return 30;
  } else if (levelName === 'error') {
    return 40;
  }
  return 10;
}

export function configureDebug(options) {
  if (options === undefined || options === null) {
    return;
  }
  if (typeof options.enabled === 'boolean') {
    debugState.enabled = options.enabled;
  }
  if (typeof options.level === 'string') {
    debugState.level = options.level;
  }
}

export function getDebugger(scopeName) {
  function emit(levelName, phase, message, data) {
    if (debugState.enabled === false) {
      return;
    }
    if (levelRank(levelName) < levelRank(debugState.level)) {
      return;
    }
    let line = '[js-engine][' + levelName.toUpperCase() + '][' + scopeName + '] ' + phase;
    if (message !== undefined && message !== '') {
      line = line + ' ' + message;
    }
    if (data !== undefined) {
      try {
        // Step 1: serialize the debug payload safely to text.
        line = line + ' ' + JSON.stringify(data);
      } catch (ignoreError) {
        line = line + ' [unserializable]';
      }
    }
    if (levelName === 'error') {
      console.error(line);
    } else if (levelName === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }
  }

  return {
    enter: function (data) {
      emit('debug', 'enter', '', data);
    },
    decide: function (message, data) {
      emit('debug', 'decide', message, data);
    },
    exit: function (data) {
      emit('debug', 'exit', '', data);
    },
    warn: function (message, data) {
      emit('warn', 'warn', message, data);
    },
    error: function (message, data) {
      emit('error', 'error', message, data);
    },
  };
}
