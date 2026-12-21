# LoopEditor

> A programmable, layer-and-timeline video generator built on FFmpeg.
> Describe a video as JSON (or JavaScript, or PHP). LoopEditor plans the work and runs FFmpeg for you.

- Repository: https://github.com/CSIASIN/LoopEditor
- License: [MIT](LICENSE)
- Status: **early stage (v0.1, pre-alpha)**. The API and the JSON format can still change.
- Runtime: Node.js 18.3 or newer, FFmpeg 4.4 or newer on your PATH (6.x recommended).

<!-- TEST_VIDEOS_START -->
## Latest Test Videos

<sub>Auto-updated on every `npm run verify` run — newest video first. Full history: [test-output/INDEX.md](test-output/INDEX.md).</sub>

<table>
  <tr>
    <td align="center" valign="top" width="33%">
      <strong>10-text-svg-draw</strong><br/>
      <video src="test-output/10-text-svg-draw/10v2.mp4" controls muted playsinline width="260"></video><br/>
      <a href="test-output/10-text-svg-draw/10v2.mp4">10v2.mp4</a><br/>
      <sub>2026-12-21 11:19 — README test videos grid check</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <strong>09-text-layers</strong><br/>
      <video src="test-output/09-text-layers/09v4.mp4" controls muted playsinline width="260"></video><br/>
      <a href="test-output/09-text-layers/09v4.mp4">09v4.mp4</a><br/>
      <sub>2026-12-21 09:51 — text to SVG paths: sketch and draw animation</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <strong>08-effects-lab</strong><br/>
      <video src="test-output/08-effects-lab/08v9.mp4" controls muted playsinline width="260"></video><br/>
      <a href="test-output/08-effects-lab/08v9.mp4">08v9.mp4</a><br/>
      <sub>2026-12-21 09:51 — text to SVG paths: sketch and draw animation</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="33%">
      <strong>05-product-promo</strong><br/>
      <video src="test-output/05-product-promo/05v9.mp4" controls muted playsinline width="260"></video><br/>
      <a href="test-output/05-product-promo/05v9.mp4">05v9.mp4</a><br/>
      <sub>2026-12-21 09:51 — text to SVG paths: sketch and draw animation</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <strong>04-vertical-social</strong><br/>
      <video src="test-output/04-vertical-social/04v9.mp4" controls muted playsinline width="260"></video><br/>
      <a href="test-output/04-vertical-social/04v9.mp4">04v9.mp4</a><br/>
      <sub>2026-12-21 09:51 — text to SVG paths: sketch and draw animation</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <strong>03-concat-videos</strong><br/>
      <video src="test-output/03-concat-videos/03v9.mp4" controls muted playsinline width="260"></video><br/>
      <a href="test-output/03-concat-videos/03v9.mp4">03v9.mp4</a><br/>
      <sub>2026-12-21 09:51 — text to SVG paths: sketch and draw animation</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="33%">
      <strong>02-text-bg-image</strong><br/>
      <video src="test-output/02-text-bg-image/02v9.mp4" controls muted playsinline width="260"></video><br/>
      <a href="test-output/02-text-bg-image/02v9.mp4">02v9.mp4</a><br/>
      <sub>2026-12-21 09:51 — text to SVG paths: sketch and draw animation</sub>
    </td>
    <td align="center" valign="top" width="33%">
      <strong>01-slideshow-kenburns</strong><br/>
      <video src="test-output/01-slideshow-kenburns/01v9.mp4" controls muted playsinline width="260"></video><br/>
      <a href="test-output/01-slideshow-kenburns/01v9.mp4">01v9.mp4</a><br/>
      <sub>2026-12-21 09:51 — text to SVG paths: sketch and draw animation</sub>
    </td>
    <td></td>
  </tr>
</table>
<!-- TEST_VIDEOS_END -->

## What it does today (Phase 1: core + CLI)

- A **Composition** holds scenes. A scene holds stacked layers (text, bg, image, video, shape, audio).
- Everything compiles to a versioned JSON format ("the IR") and then to FFmpeg commands.
- Scene results are cached, so editing one slide does not re-render the other 99.
- Transitions (`xfade`), audio fades, ducking, loudness normalisation, Ken Burns, masks, blend modes.
- `--dry-run` prints the full plan and the exact FFmpeg filter graphs without encoding.

## What is planned

See [docs/ROADMAP.md](docs/ROADMAP.md). In short: debug mode, audio mixing templates, text layers with
full styling, Google Fonts and user-installed fonts, text-to-SVG path animation, watermarks,
horizontal and vertical export from one project, an effects plugin library (Mister Horse catalogs),
an HTTP API, adapters, and a shared asset library.

## Quick start

```bash
brew install ffmpeg node            # macOS. Linux: apt install ffmpeg nodejs
git clone https://github.com/CSIASIN/LoopEditor.git
cd LoopEditor
npm run assets                      # makes sample photos, clips and audio
npm test
node example.js --list              # list the example templates
node example.js 01 -p draft-480p-fast -o /tmp/test.mp4
node bin/vforge.js plan templates/04-vertical-social.json   # see the filter graphs
```

## Documentation map

| File | What is inside |
|---|---|
| [CODING_STANDARDS.md](CODING_STANDARDS.md) | The rules every contributor follows (readable code, linear naming, debug on). |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to set up, branch, test and send a pull request. |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the pipeline works and where each piece lives. |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Every requested feature, its status, and the build order. |
| [docs/DEBUGGING.md](docs/DEBUGGING.md) | The debug mode and the log format. |
| [docs/AUDIO.md](docs/AUDIO.md) | Audio concatenation and overlap. |
| [docs/TEXT_AND_FONTS.md](docs/TEXT_AND_FONTS.md) | Text layer attributes, contrast checking, fonts, SVG text animation. |
| [docs/EXPORT_AND_WATERMARK.md](docs/EXPORT_AND_WATERMARK.md) | Landscape and portrait export, fit modes, watermarks. |
| [docs/EFFECTS_JSON.md](docs/EFFECTS_JSON.md) | Every field of the transition, text effect and typography JSON files. |
| [docs/EFFECTS_PLUGINS.md](docs/EFFECTS_PLUGINS.md) | How the effects library grows (the 4 done packs and 17 future packs). |
| [docs/NETWORK_AND_API.md](docs/NETWORK_AND_API.md) | HTTP access, REST API, adapters, connections, shared library. |
| [docs/legacy/videoforge-project-reference.md](docs/legacy/videoforge-project-reference.md) | The original hand-off document (old name: videoforge). Still correct for the current code. |
| [docs/legacy/README-videoforge.md](docs/legacy/README-videoforge.md) | The original README with the full JSON option tables. |
| [llms.txt](llms.txt) | Index for AI tools, following https://llmstxt.org/ |
| [AGENTS.md](AGENTS.md) | Short instructions for AI coding agents. |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each version. |

## Project layout

```
bin/          command line tool (vforge)
src/          engine: schema, timeline, planner, compiler, runner, plugins
templates/    example projects (JSON, JS, PHP)
test/         automated tests
misterhorse/  effect catalogs (JSON/CSV) and HTML previewers used as source data
docs/         documentation
```

The old name of this project was *videoforge*. The CLI command is still called `vforge` for now.

## License

MIT. See [LICENSE](LICENSE). The Mister Horse catalogs in `misterhorse/` only describe motion
parameters for our own re-implementation. Do not commit paid assets from third parties.
