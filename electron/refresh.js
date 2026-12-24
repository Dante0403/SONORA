// Re-reads tags for songs already in the library. Only good values replace old ones,
// and nothing is applied unless the whole scan finishes. No Electron imports.
const text = v => typeof v === 'string' && v.trim() && v.length <= 500 ? v.trim() : undefined;
const whole = (min, max) => v => Number.isInteger(v) && v >= min && v <= max ? v : undefined;
const FIELDS = { title:text, artist:text, album:text, albumArtist:text, genre:text, track:whole(1,999), disc:whole(1,99), year:whole(1000,2100),
  duration:v => Number.isFinite(v) && v > 0 && v < 86400 ? v : undefined };

function patchFor(track, tags) {
  const patch = {};
  for (const [key, check] of Object.entries(FIELDS)) {
    const value = check(tags?.[key]);
    if (value === undefined || value === track[key]) continue;
    if (key === 'duration' && Math.abs(value - track[key]) < 0.5) continue;
    patch[key] = value;
  }
  return patch;
}

async function scan(tracks, read, { signal, onProgress = () => {} } = {}) {
  const patches = new Map(), report = { total:tracks.length, scanned:0, updated:0, skipped:0, errors:0, failed:[] };
  for (const t of tracks) {
    if (signal?.aborted) break;
    try {
      const patch = patchFor(t, await read(t.file));
      if (Object.keys(patch).length) { patches.set(t.id, patch); report.updated++; } else report.skipped++;
    } catch {
      report.errors++;
      if (report.failed.length < 5) report.failed.push(t.title);
    }
    report.scanned++;
    onProgress({ ...report });
    await new Promise(setImmediate); // lets playback requests and the window be served between files
  }
  return { patches, report, cancelled:!!signal?.aborted };
}
module.exports = { patchFor, scan };
