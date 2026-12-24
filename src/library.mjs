// Views derived from the imported tracks. Nothing here is invented or stored.
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const group = (tracks, keyOf, make) => {
  const map = new Map();
  for (const t of tracks) { const key = keyOf(t); if (!key) continue; if (!map.has(key)) map.set(key, { key, ...make(t), tracks:[] }); map.get(key).tracks.push(t); }
  return [...map.values()].sort((a,b) => a.name.localeCompare(b.name));
};
export const artistKey = t => fold(t.artist);
export const albumKey = t => t.album ? `${fold(t.album)}\n${fold(t.albumArtist || t.artist)}` : '';
export const artists = tracks => group(tracks, artistKey, t => ({ name:t.artist }));
// Same album title and artist, but one track position used in different years: these are different albums.
const clashing = tracks => {
  const seen = new Map(), found = new Set();
  for (const t of tracks) {
    if (!t.album || !t.track || !t.year) continue;
    const slot = `${albumKey(t)}\n${t.disc || 1}.${t.track}`;
    if (seen.has(slot) && seen.get(slot) !== t.year) found.add(albumKey(t)); else seen.set(slot, t.year);
  }
  return found;
};
export const albums = tracks => { const split = clashing(tracks); return group(tracks, t => split.has(albumKey(t)) ? `${albumKey(t)}\n${t.year || ''}` : albumKey(t), t => ({ name:t.album, artist:t.albumArtist || t.artist }))
  .map(a => ({ ...a, tracks:[...a.tracks].sort((x,y) => (x.disc || 1) - (y.disc || 1) || (x.track || 1e4) - (y.track || 1e4)) })); };
export function search(tracks, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return { songs:[], artists:[], albums:[] };
  const hit = (...fields) => { const text = fold(fields.join(' ')); return words.every(w => text.includes(w)); };
  return { songs:tracks.filter(t => hit(t.title, t.artist, t.album)), artists:artists(tracks).filter(a => hit(a.name)), albums:albums(tracks).filter(a => hit(a.name, a.artist)) };
}

const text = (a,b) => String(a || '').localeCompare(String(b || ''), undefined, { sensitivity:'base', numeric:true });
// The library is stored in the order songs were added.
export const SORTS = { added:'Date added', recent:'Recently added', title:'Title', artist:'Artist', album:'Album', year:'Year' };
export function sortTracks(tracks, by, query = '') {
  const q = query.trim().toLowerCase();
  const list = q ? tracks.filter(t => [t.title,t.artist,t.album,t.genre,t.year].join(' ').toLowerCase().includes(q)) : [...tracks];
  if (by === 'recent') return list.reverse();
  if (by === 'title') return list.sort((a,b) => text(a.title,b.title));
  if (by === 'artist') return list.sort((a,b) => text(a.artist,b.artist) || text(a.album,b.album) || (a.disc||0) - (b.disc||0) || (a.track||0) - (b.track||0));
  if (by === 'album') return list.sort((a,b) => text(a.album,b.album) || (a.disc||0) - (b.disc||0) || (a.track||0) - (b.track||0));
  if (by === 'year') return list.sort((a,b) => (b.year||0) - (a.year||0) || text(a.title,b.title));
  return list;
}
