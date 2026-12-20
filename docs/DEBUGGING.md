# Debug Mode

**Debug is ON by default** in all code. You do not need to enable anything to get a log.

## Turn it off or change it

| Way | Example |
|---|---|
| CLI flag | `vforge render project.json --no-debug` |
| Environment | `LOOPEDITOR_DEBUG=0` |
| Level | `--debug-level trace` or `LOOPEDITOR_DEBUG_LEVEL=info` |
| Only some modules | `--debug-only scene_1_a,compiler_3` |
| Log file folder | `--debug-dir ./logs` (default `./logs`) |

Levels from quiet to loud: `error`, `warn`, `info`, `debug` (default), `trace`.

## Where the logs go

1. The terminal (coloured, short).
2. A file: `logs/loopeditor-<date>-<time>.log` (plain text).
3. A JSON-lines file: `logs/loopeditor-<date>-<time>.jsonl` (one JSON object per line, for tools and AI).

Each render also writes `logs/last-run-summary.json`: strategy, timings, FFmpeg commands, failed step.

## Line format

```
12:01:05.231 [DEBUG] [scene_1_a] enter   sceneId=intro layers=3
12:01:05.232 [DEBUG] [scene_1_a] decide  duration is "auto", using longest layer end = 4.2s
12:01:05.240 [ERROR] [layer_1_a_1] failed  layer "title": font "Foo" not found. Tried: user library, google cache.
12:01:05.241 [DEBUG] [scene_1_a] exit    ok=false
```

Fields: time, level, **function name** (always the linear name, so you can jump to the file), event
(`enter`, `decide`, `exit`, `failed`, or free text), then `key=value` pairs.

## How to write logs in code

```js
// Step 1: get a logger that knows this function name.
const log = getDebugger('scene_1_a');
log.enter({ sceneId: scene.id, layers: scene.layers.length });
log.decide('duration is auto, using longest layer end = ' + longestEnd + 's');
log.exit({ ok: true });
```

Rules: log on entering, on every decision, on every error (with the input that caused it), and on exit.
Never log secrets (API keys, tokens). The logger masks keys named `key`, `token`, `password`, `secret`.

## Finding a problem

1. Open `logs/last-run-summary.json`. It names the failed step.
2. Search the log for that function name.
3. Read upward: the lines before `failed` show the decisions that led there.
4. Re-run with `vforge plan project.json` to see the filter graph without encoding.

## Status

**Implemented** (Milestone 1, first slice): `src/shared_debug.js`, CLI flags `--no-debug`, `--debug-level`,
`--debug-only`, `--debug-dir`, the `.log` / `.jsonl` files and `last-run-summary.json`. Wired into `cli_1.js` and
`runner_4.js`. Other modules get the logger as they are rewritten (see ROADMAP).
`--debug-dir` default is `./logs` (git-ignored). Library users call `configureDebug({...})`.
