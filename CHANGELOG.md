# Changelog
## 1.0.0 (unreleased)
First public release, based on development build verify16.
- Local playback, library, search, albums, artists, playlists, recently played.
- Favorites, sorting, duplicate review, folder import, drag and drop, import queue and history.
- Synced lyrics (LRCLIB and LRC files), Constellation and Fluid visualizers.
- Windows installer and portable EXE.

Release preparation: third-party notices and license shipped with the app, lyrics requests identify the real version, portable and feature checks added, build tools updated to electron-builder 26.18.1, test fixture no longer ignored by Git.

## verify16
- Library: sort, filter, favorites, duplicate review. Portable EXE build target.
- Not included: online artwork or metadata, manual artwork replacement.
## verify15: branding
- App, EXE, installer, window and taskbar icon and sidebar logo from the supplied artwork (tile cut out, corners transparent).
## verify14: import queue and history
- New Imports screen: per-file status, progress, cancel, retry, 100 files per page.
- Import history (latest 50 runs): date, scanned, imported, skipped, failed and failure reasons.
- The library is written once per import. Cancelling keeps files already read. Closing the app mid-import saves none of that run.
- Added `electron/queue.js`, `src/Imports.jsx`, `verify/queue.test.js`; a `history` store with the same atomic writes and backups.
