# Bass Canyon Signals

A static, searchable archive of three days of Bass Canyon (2026) festival security &
parking radio — captured off-air, machine-transcribed with Whisper, and opened up.

- **`index.html` / `style.css` / `app.js`** — the site (no build step, no dependencies).
- **`data/overs.json`** — every over: id, channel, timestamp, transcript, duration (~765 KB).
- **`data/threads.json`** — hand-curated, verified audio threads.
- **`data/stats.json`** — aggregate counts.
- **`audio/*.ogg`** — 4,366 Opus clips (~67 MB total), lazy-loaded on click.
- **`.nojekyll`** — tells GitHub Pages to serve `data/` and `audio/` verbatim.

## Deploy to GitHub Pages

This folder **is** the site root. From inside it:

```bash
git init -b main
git add .
git commit -m "Bass Canyon Signals archive"
gh repo create bass-canyon-signals --public --source=. --push
# then, once: enable Pages on the main branch, root folder
gh api -X POST repos/:owner/bass-canyon-signals/pages -f "source[branch]=main" -f "source[path]=/"
```

The site will be live at `https://<user>.github.io/bass-canyon-signals/`.
(All paths are relative, so it also works under a project subpath.)

## Regenerating the data (from the recordings)

```bash
python encode_audio.py     # wav/*.wav  -> site/audio/*.ogg  (needs imageio-ffmpeg)
python build_index.py      # -> site/data/overs.json + stats.json
python build_threads.py    # -> site/data/threads.json
```

Transcripts are automated and imperfect (noisy analog FM). When a line reads strangely,
the audio is the record.
