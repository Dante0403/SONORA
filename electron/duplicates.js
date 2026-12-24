// Finds duplicates for the user to review. Reads files in chunks and never changes or deletes anything.
const fs = require('fs'), crypto = require('crypto');

const hashFile = file => new Promise((done, fail) => {
  const h = crypto.createHash('sha256');
  fs.createReadStream(file).on('data', d => h.update(d)).on('error', fail).on('end', () => done(h.digest('hex')));
});
const group = (list, key) => {
  const m = new Map();
  for (const x of list) { const k = key(x); if (k != null) m.set(k, [...(m.get(k) || []), x]); }
  return [...m.values()].filter(g => g.length > 1);
};
async function findDuplicates(tracks) {
  let unreadable = 0;
  const sized = [];
  for (const t of tracks) {
    try { sized.push({ t, size:(await fs.promises.stat(t.file)).size }); } catch { unreadable++; }
  }
  const exact = [];
  // Only files of equal size can be identical, so only those are hashed.
  for (const same of group(sized, x => x.size)) {
    for (const x of same) { try { x.hash = await hashFile(x.t.file); } catch { unreadable++; } }
    exact.push(...group(same, x => x.hash).map(g => g.map(x => x.t.id)));
  }
  const norm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
  // Same title and artist, lengths within 2 s of each other.
  const possible = [];
  for (const g of group(tracks, t => t.duration > 0 ? JSON.stringify([norm(t.title), norm(t.artist)]) : null)) {
    let run = [];
    const flush = () => { if (run.length > 1 && !exact.some(e => run.every(t => e.includes(t.id)))) possible.push(run.map(t => t.id)); };
    for (const t of [...g].sort((a,b) => a.duration - b.duration)) {
      if (run.length && t.duration - run[0].duration > 2) { flush(); run = []; }
      run.push(t);
    }
    flush();
  }
  return { exact, possible, unreadable };
}
module.exports = { findDuplicates };
