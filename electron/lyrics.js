const norm = s => (s || '').toLowerCase().normalize('NFKC').replace(/\(.*?\)|\[.*?\]|[^\p{L}\p{M}\p{N}]+/gu, '');
// Accept only same title, same artist (when tagged) and duration within 3 s.
function best(list, t) {
  const artist = t.artist === 'Unknown artist' ? '' : norm(t.artist);
  const ok = list.filter(x => norm(x.trackName) === norm(t.title) && (!artist || norm(x.artistName).includes(artist) || artist.includes(norm(x.artistName))) && (!t.duration || Math.abs(x.duration - t.duration) <= 3));
  ok.sort((a,b) => !!b.syncedLyrics - !!a.syncedLyrics || (norm(b.albumName) === norm(t.album)) - (norm(a.albumName) === norm(t.album)));
  return ok.find(x => x.syncedLyrics || x.plainLyrics);
}
const pending = new Map();
function resolve(t, force, request = fetch) {
  if (t.auto !== undefined && !force) return Promise.resolve();
  if (!pending.has(t.id)) pending.set(t.id, (async () => {
    const q = new URLSearchParams({ track_name:t.title });
    if (t.artist !== 'Unknown artist') q.set('artist_name', t.artist);
    const res = await request('https://lrclib.net/api/search?' + q, { headers:{ 'User-Agent':`SONORA/${require('../package.json').version}` }, signal:AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error('LRCLIB ' + res.status);
    const hit = best(await res.json(), t);
    t.auto = hit ? { synced:hit.syncedLyrics, plain:hit.plainLyrics } : null;
  })().finally(() => pending.delete(t.id)));
  return pending.get(t.id);
}
module.exports = { best, resolve };
