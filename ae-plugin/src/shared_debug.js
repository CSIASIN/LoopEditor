// File: ae-plugin/src/shared_debug.js
// Self-contained default-on debug logger for the standalone ae-plugin package.
//
// Called by: ae_compiler_1.js, ae_compiler_1.a.js, ae_compiler_1.b.js, ae_compiler_1.c.js
// Calls: console

const state = {
  enabled: true,
};

export function configureDebug(options) {
  if (options !== undefined && options !== null && typeof options.enabled === 'boolean') {
    state.enabled = options.enabled;
  }
}

export function getDebugger(scopeName) {
  function write(phase, message, data) {
    if (state.enabled === false) {
      return;
    }
    let line = '[ae-plugin][DEBUG][' + scopeName + '] ' + phase;
    if (message !== undefined && message !== '') {
      line = line + ' ' + message;
    }
    if (data !== undefined) {
      // Step 1: stringify debug context safely.
      line = line + ' ' + JSON.stringify(data);
    }
    console.log(line);
  }
  return {
    enter: function (data) { write('enter', '', data); },
    decide: function (message, data) { write('decide', message, data); },
    exit: function (data) { write('exit', '', data); },
  };
}
