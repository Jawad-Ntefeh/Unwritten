# Audio credits

Every audio file in `public/audio/` is listed here with its source page and licence.
Only CC0 (public domain) audio is allowed (docs/ART_BIBLE.md, Audio). The System sounds
are synthesized in code (`src/audio/synth.ts`) and use no files.

A unit test (`src/content/audioManifest.test.ts`) fails if a file in `public/audio/` has no
line here. Add one line per file, in this form:

```
- `audio/<genre>/<file>.mp3`: "<title>" by <author>, <source page URL>, CC0 1.0
```

## Files

No audio files yet. Until a genre has its files, the game plays a synthesized pad and noise
bed in that genre's key.
