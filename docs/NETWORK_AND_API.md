# Network, REST API, Adapters, Shared Library

Status: all planned (Milestone 5). This page fixes the design so the rewrite leaves room for it.

## Platform rule

| Feature | Desktop (Win/macOS/Linux) | Android / iOS |
|---|---|---|
| Local render | yes | yes (later) |
| HTTP server (network render) | yes, **off by default** | **not available. The code is excluded from mobile builds** |
| HTTP client (call a remote render server) | yes | yes |

Mobile builds exclude the server module at build time (`src/server/` is not bundled), and the server refuses to
start when `process.platform` is `android` or `ios`.

## HTTP rendering (desktop)

Start: `vforge serve --port 8787 --host 127.0.0.1 --token <secret>`

Security defaults: bind to `127.0.0.1` only; a token is required for any other host; no CORS unless set; file access
limited to the project and library folders; request size limits. Nothing runs on a network port unless you start it.

## REST API (v1)

Base path `/api/v1`. JSON in, JSON out. The body of a render request is the same project JSON used by the CLI.

| Method | Path | Meaning |
|---|---|---|
| GET | `/health` | server status, ffmpeg version, capabilities |
| POST | `/validate` | validate a project, returns all errors with paths |
| POST | `/plan` | dry run: timeline, strategy, filter graphs |
| POST | `/renders` | start a render, returns `{ "id": "..." }` |
| GET | `/renders/{id}` | status and progress (`queued`, `running`, `done`, `failed`) |
| GET | `/renders/{id}/log` | the debug log for this render |
| GET | `/renders/{id}/output` | download the video |
| DELETE | `/renders/{id}` | cancel or delete |
| GET | `/library/{kind}` | list items. kind is `icons`, `graphics`, `fonts`, `effects`, `audio` |
| GET | `/library/{kind}/{id}` | one item with its license |
| POST | `/library/{kind}` | add an item (needs a token) |

Errors use `{ "error": { "code": "...", "message": "...", "path": "scenes[0].layers[1].font" } }`.

## Adapters and connections

- **Adapter**: a small module that translates an outside format into LoopEditor project JSON (or the reverse).
  Examples to build: `adapter-csv` (rows to slides), `adapter-php`, `adapter-srt` (captions), `adapter-feed` (RSS/JSON to video).
  Contract: `name`, `version`, `validate(input)`, `toProject(input, options)`.
- **Connection**: a saved, named link to an outside system (a render server, an S3 bucket, a webhook, a database).
  Stored in `connections.json`; secrets are read from environment variables, never written into the file.
  Contract: `name`, `type`, `test()`, `send()` / `fetch()`.
- Both are loaded like layer plugins: drop a folder in `plugins/adapters/` or `plugins/connections/`.

## Shared resource library

One place for icons, graphics, fonts, audio and effect packs, used by every project.

```
library/
  icons/      <id>.svg
  graphics/   <id>.svg | <id>.png
  fonts/      font files
  audio/      sfx and music
  index.json  list of items
```

Each item in `index.json`:

```json
{ "id": "icon-arrow-right", "kind": "icons", "file": "icons/arrow-right.svg",
  "tags": ["arrow", "ui"], "license": "MIT", "source": "own", "personalOnly": false }
```

Rules: every item has a license; `personalOnly: true` items are never exported in shared bundles or served by the
network API to other machines. In a project use `{ "type": "shape", "shape": "svg", "library": "icon-arrow-right" }`.
