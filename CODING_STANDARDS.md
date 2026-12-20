# Coding Standards

These rules apply to the rewrite and to all future code. The goal: **anyone can read the code top to bottom
and understand it, even without knowing the language well.**

## Rule 1. No obfuscation

- No clever tricks, no one-letter names (except loop counters `i`), no minified lines.
- One statement per line. No chained one-liners that hide steps.
- Use full words: `sceneDuration`, not `sd`.

## Rule 2. No optimization for style

Short code is not better code. Memory and speed are the same for both styles in nearly every case here.

- Use `if / else if / else`, not the ternary operator `a ? b : c`.
- Use a long `if / else if` list instead of a lookup table or array search, even if it is 100 lines instead of 5.
- Use a plain `for` loop when it is clearer than `.map().filter().reduce()` chains.
- Do not merge steps to save lines.
- Exception: real, measured performance problems (for example per-frame FFmpeg expressions). Write a comment
  that says *why* and show the simple version in the comment.

Bad:
```js
const label = isVertical ? 'portrait' : 'landscape';
```
Good:
```js
let label = '';
if (isVertical === true) {
  label = 'portrait';
} else {
  label = 'landscape';
}
```

## Rule 3. Linear naming (files and functions)

Names tell you the **order of execution** and **who calls whom**.

| Level | Pattern | Example |
|---|---|---|
| Entry point (runs first) | `name_1` | `composition_1.js`, `function composition_1()` |
| Next top-level step | `name_2` | `planner_2.js`, `function planner_2()` |
| Child of step 1, first one | `name_1.a` (file) / `name_1_a` (function) | `scene_1.a.js`, `function scene_1_a()` |
| Child of step 1, second one | `name_1.b` | `layer_1.b.js` |
| Grandchild of 1.a, first one | `name_1.a.1` / `name_1_a_1` | `effect_1.a.1.js`, `function effect_1_a_1()` |

Rules:

1. The number says the order among siblings. `_1` runs before `_2`.
2. A child file is only called from its parent. If you call it from two parents, it is a shared helper:
   put it in `src/shared/` and name it `shared_<topic>.js` with no number.
3. File names use dots (`scene_1.a.js`). JavaScript function names cannot contain dots, so use underscores
   (`scene_1_a`). The mapping is always: replace `.` with `_`.
4. Put a header comment at the top of every file: `// Called by: composition_1.js`, `// Calls: layer_1.a.1.js`.
5. When you add a new step in the middle, renumber the siblings. Do not use `_1b`. Keep the sequence honest.

Example tree:

```
src/
  composition_1.js          composition_1()
  planner_2.js              planner_2()
  compiler_3.js             compiler_3()
  runner_4.js               runner_4()
  composition_1.a.js        called by composition_1.js (scene handling)
  composition_1.b.js        called by composition_1.js (global tracks)
  composition_1.a.1.js      called by composition_1.a.js (layer handling)
```

Nothing in the old code uses this yet. The rewrite moves files step by step (see [docs/ROADMAP.md](docs/ROADMAP.md)).

## Rule 4. Debug is on by default

- Every function receives or can reach the shared debugger: `const log = getDebugger('scene_1_a');`.
- Every function logs: entry (with inputs), each important decision, and exit (with the result summary).
- Default is **on**. Turn it off only with `--no-debug` or `LOOPEDITOR_DEBUG=0`.
- Log lines must be easy to find: they always include the function name, so you can search the log for it.
- Full format and options: [docs/DEBUGGING.md](docs/DEBUGGING.md).

## Rule 5. Comment every built-in call

Whenever you use a built-in function (JavaScript, PHP, anything), write a short numbered comment on the same
step. Use common words. Say what is happening to the data.

```js
// Step 1: keep only the layers that are visible.
const visibleLayers = scene.layers.filter(isVisible);
// Step 2: sort them from bottom to top using zIndex (small number first).
visibleLayers.sort(compareZIndex);
// Step 3: join the layer names with a comma to print them.
log('layers: ' + visibleLayers.map(getName).join(', '));
```

Notes:
- The numbers restart in every function.
- One comment per built-in call. Do not skip the "obvious" ones (`push`, `join`, `Math.max`).
- Write what it does to **our data**, not the generic manual definition.

## Other rules

- **Options object** for functions with more than two parameters. No long positional lists.
- **Never build FFmpeg text in authoring code.** Only the compiler writes FFmpeg strings.
- **Every JSON field is documented** with all allowed values (see [docs/EFFECTS_JSON.md](docs/EFFECTS_JSON.md)).
  A field with a limited set of values must reject anything else with a clear error that lists the allowed values.
- **Tests:** each change needs a `--dry-run` test; visual changes also need one real render that you looked at.
- **Errors:** collect and show all validation errors with their JSON path, not just the first one.
- **Licenses:** only add fonts, icons and graphics you may redistribute (record the license in the library entry).
- **`misterhorse/` is read-only.** It holds source catalogs and previewers. Copy or convert into `effects/`; never edit in place.
- **Verify with a video.** After each change run `npm run verify` and look at the new MP4 (see CONTRIBUTING.md).
- **FFmpeg versions:** target 4.4 to 9.x. The planner picks the right option name for the installed version.
