# Audio: concatenation and overlap

Status: **implemented** (`src/shared_audio_concat.js`, `audio-only` profile, `templates/13-audio-concat.json`, `example.js audio-concat`). The core also has per-layer audio, fades, overflow policies, ducking and loudnorm.

## Two ways to join audio clips

| Mode | Timeline | Used for |
|---|---|---|
| **concat** | clip B starts when clip A ends | playlists, voice parts |
| **overlap** | clip B starts `overlap` seconds before A ends, with a crossfade | music to music, smooth voice joins |

Total length: `sum(durations) - sum(overlaps)` (same rule as video transitions).

## Template (JSON)

```json
{
  "schemaVersion": "1.0",
  "composition": { "width": 1920, "height": 1080, "fps": 30, "background": "#000000" },
  "scenes": [
    { "id": "main", "duration": "auto", "layers": [
      { "type": "bg", "color": "#101820" }
    ] }
  ],
  "global": [
    { "type": "audio", "id": "a1", "src": "assets/voice.mp3", "role": "voice" },
    { "type": "audio", "id": "a2", "src": "assets/music.mp3", "role": "music",
      "after": "a1", "overlap": 1.5, "fadeIn": 1.5 }
  ]
}
```

New field proposed for audio layers:

| Field | Values | Meaning |
|---|---|---|
| `after` | id of an earlier audio layer | start when that layer ends (exists today) |
| `gap` | seconds, can be `0` | silence between the two (exists today) |
| `overlap` | seconds, `0` or more | start earlier by this amount and crossfade. Must be less than both clip durations. **implemented** |
| `crossfade` | `tri` (default), `qsin`, `esin`, `log` | curve passed to FFmpeg `acrossfade`. **implemented** |

`gap` and `overlap` together are rejected (they mean opposite things).

## Command line option for `example.js`

```bash
node example.js audio-concat --audio a.mp3 --audio b.mp3 --audio c.mp3                 # plain concat
node example.js audio-concat --audio a.mp3 --audio b.mp3 --overlap 1.5                 # overlap 1.5 s
node example.js audio-concat --audio a.mp3 --audio b.mp3 --overlap 1.5 -o /tmp/out.m4a
```

| Option | Meaning |
|---|---|
| `--audio <file>` | repeat for each clip, in order |
| `--overlap <sec>` | overlap between neighbours (default 0 = plain concat) |
| `--crossfade <curve>` | curve name from the table above |
| `--loudnorm <LUFS>` | optional loudness target, for example `-14` |

Audio-only output uses the `audio-only` render profile (`.m4a` AAC, `.mp3` libmp3lame, `.wav` PCM). `example.js audio-concat` automatically chooses `audio-only` when `-o` ends with `.m4a`, `.mp3`, or `.wav`.

## FFmpeg used (for contributors)

- concat: `concat=n=N:v=0:a=1` filter
- overlap: `acrossfade=d=<overlap>:c1=<curve>:c2=<curve>` chained pair by pair
