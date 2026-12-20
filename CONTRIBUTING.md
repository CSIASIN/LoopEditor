# Contributing to LoopEditor

Thanks for helping. The project is young, so small, clear changes are the best.

## Set up

```bash
git clone https://github.com/CSIASIN/LoopEditor.git
cd LoopEditor
npm run assets      # needs ffmpeg
npm test
```

You need Node.js 18.3+ and FFmpeg 4.4+ (6.x recommended).

## Workflow

1. Open an issue first for anything bigger than a small fix.
2. Create a branch: `feature/<short-name>` or `fix/<short-name>`.
3. Follow [CODING_STANDARDS.md](CODING_STANDARDS.md). Pull requests that break the five rules will be asked to change.
4. Run `npm test`. Add a test for your change.
5. If you change JSON fields, update [docs/EFFECTS_JSON.md](docs/EFFECTS_JSON.md) (or the matching doc) in the same pull request.
6. Add a line to [CHANGELOG.md](CHANGELOG.md) under "Unreleased".
7. Open the pull request and describe what you tested (include debug log lines if it was a bug).

## Reporting a bug

Please include:
- your OS, Node version (`node -v`), FFmpeg version (`ffmpeg -version`)
- the project JSON (or a small version of it)
- the debug log (debug is on by default; see [docs/DEBUGGING.md](docs/DEBUGGING.md))

## Adding an effect

Read [docs/EFFECTS_PLUGINS.md](docs/EFFECTS_PLUGINS.md). You normally only add a JSON file, no core code.

## License

By contributing you agree that your work is released under the [MIT License](LICENSE).

## Verify with real videos

After every change run:

```bash
npm run verify -- all --note "what you changed"     # all templates, draft quality
npm run verify -- 01 --note "what you changed"      # one template
```

Each run adds `test-output/<template>/<NN>v<k>.mp4` (for example `01v1.mp4`, `01v2.mp4`) and one row in
`test-output/INDEX.md`, so old and new results can be compared by eye. Add `--debug` for the full log.
