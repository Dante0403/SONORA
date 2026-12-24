# SONORA

**YOUR MUSIC. YOUR MOMENT.**

A desktop music player with audio visualizations and synchronized lyrics. Developed by Rajat Bhandare.

## Features
- Local playback (MP3, WAV, FLAC, M4A, OGG, Opus, AAC), seek, shuffle, repeat
- Library, search, albums, artists, playlists and recently played
- Favorites and a favorites filter; sort by title, artist, album, year or date added
- Duplicate review (never deletes files)
- Folder import, drag and drop, ID3 tags, import queue and history
- Synced lyrics from [LRCLIB](https://lrclib.net), cached for offline use
- LRC import, timing editor, offset and word tapping
- Constellation and fluid visualizers that react to the audio, with full screen

Word-by-word highlighting needs real word timestamps in the lyrics. Otherwise whole lines are shown.

## Install
Windows, from a release build:
- `SONORA Setup 1.0.0.exe` installs the app.
- `SONORA 1.0.0 Portable.exe` runs without installing.

Both keep your data in the same folder, `%APPDATA%\SONORA`, so they share one library. "Portable" means no installation, not that data travels with the EXE.

The app is not code-signed, so Windows may show a SmartScreen warning.

## Development
Needs the current Node.js LTS.

    npm ci
    npm run dev      # run with live reload
    npm run build    # production build of the interface
    npm run dist     # installer and portable EXE, in release/

`electron/` holds the main process, preload, audio files and lyrics lookup. `src/` holds the React interface.

## Your data
The library and playlists are saved atomically in the app's data folder, with the latest 5 backups in `backups/`. A damaged file is restored from the newest valid backup and a copy of the original is kept. Settings are stored separately by the app and are not part of these backups. `npm test` runs the storage and import tests.

## Privacy
Music files stay on your computer. To find lyrics, the song's title and artist are sent to LRCLIB.

## License
MIT. Third-party licenses are in `THIRD-PARTY-NOTICES.txt`; Chromium's are in `LICENSES.chromium.html` next to the app.

## Testing on Windows
See `RELEASE-TESTING.md`.
