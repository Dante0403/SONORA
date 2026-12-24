# Windows release testing

Close SONORA first. Copy your real data as a precaution:

    if (Test-Path "$env:APPDATA\SONORA") { Copy-Item "$env:APPDATA\SONORA" "$env:USERPROFILE\Desktop\SONORA-data-backup" -Recurse }

## 1. Automated (builds both EXEs, installs SONORA on this PC, tests)
Unzip `SONORA-v1.0.0-source.zip` on R:, then in PowerShell (change the path and song):

    cd R:\SONORA-v1.0.0-release
    powershell -ExecutionPolicy Bypass -File .\verify\verify-windows.ps1 -Songs "R:\path\to\your-song.mp3"

Send back `verify-report.txt`, `verify-features-installed.txt`, `verify-features-portable.txt` and `verify-hashes.txt`.
The EXEs are in `release\`. If a step fails, later steps do not run.

## 2. By hand, once for EACH package (installer and portable)
- [ ] Starts, with the mascot icon on the window, taskbar and EXE; About shows 1.0.0
- [ ] Import files, import a folder, drag and drop
- [ ] Play, pause, seek, next, shuffle, repeat
- [ ] Search, albums, artists, playlists, recently played, import history
- [ ] Favorite a song, filter favorites, try each sort, find duplicates
- [ ] Lyrics and both visualizers
- [ ] Close and reopen: library, playlists and favorites are still there

Installer only:
- [ ] Choosing a different install folder works; Start menu shortcut works; uninstall works
- [ ] `LICENSE`, `THIRD-PARTY-NOTICES.txt` and `LICENSES.chromium.html` are in the install folder
