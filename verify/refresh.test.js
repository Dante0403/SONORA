const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { patchFor, scan } = require('../electron/refresh');
const { createStore } = require('../electron/store');
const media = require('../electron/media');
const song = (id, extra) => ({ id, file:`/music/${id}.mp3`, title:`Song ${id}`, artist:'A', album:'Old', duration:100, lyrics:'kept', manual:'mine', offset:2, ...extra });
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-'));

test('tags are extracted; missing tags stay absent', async () => {
  const full = async () => ({ common:{ title:'T', artist:'A', album:'B', albumartist:'C', year:2001, genre:['Pop'], track:{ no:3 }, disk:{ no:2 }, picture:[{}] }, format:{ duration:5 } });
  assert.deepStrictEqual(await media.readTags('x', full), { title:'T', artist:'A', album:'B', albumArtist:'C', year:2001, genre:'Pop', track:3, disc:2, duration:5 });
  const none = await media.readTags('x', async () => ({ common:{}, format:{} }));
  assert.deepStrictEqual(patchFor(song('1'), none), {});
});

test('empty or invalid values never replace good metadata', () => {
  assert.deepStrictEqual(patchFor(song('1', { track:4 }), { title:'  ', artist:'', album:null, track:0, disc:-1, year:12, duration:NaN }), {});
  assert.deepStrictEqual(patchFor(song('1'), { album:'New', track:2, duration:100.1 }), { album:'New', track:2 });
});

test('large library: every song counted once, errors isolated, nothing duplicated', async () => {
  const tracks = Array.from({ length:3000 }, (_, i) => song(String(i))), before = JSON.stringify(tracks);
  const { patches, report } = await scan(tracks, async f => { if (f.endsWith('/7.mp3')) throw new Error('gone'); return { genre:'Pop' }; });
  assert.deepStrictEqual([report.scanned, report.updated, report.skipped, report.errors, patches.size], [3000,2999,0,1,2999]);
  assert.strictEqual(JSON.stringify(tracks), before);
});

test('cancelling stops the scan and reports it', async () => {
  const stop = new AbortController();
  const r = await scan([song('1'), song('2'), song('3')], async () => { stop.abort(); return {}; }, { signal:stop.signal });
  assert.deepStrictEqual([r.cancelled, r.report.scanned], [true, 1]);
});

test('a forced backup is made for album-only changes and can be restored', async () => {
  const store = createStore(temp(), 'library');
  await store.load();
  await store.save([song('1')]);
  assert.strictEqual(await store.save([song('1', { album:'New' })], true), true);
  const [backup] = await store.backups();
  assert.strictEqual((await store.restore(backup.n))[0].album, 'Old');
});

test('a real tagged MP3 is read and left byte-for-byte unchanged', async t => {
  try { await import('music-metadata'); } catch { return t.skip('music-metadata is not installed'); }
  const frame = (id, value) => { const body = Buffer.from(`\0${value}`, 'latin1'), head = Buffer.alloc(10); head.write(id); head.writeUInt32BE(body.length, 4); return Buffer.concat([head, body]); };
  const tags = Buffer.concat([['TIT2','T'],['TPE1','A'],['TALB','B'],['TPE2','C'],['TRCK','3'],['TPOS','2'],['TYER','2001']].map(x => frame(...x)));
  const head = Buffer.from([73,68,51,3,0,0,0,0,tags.length >> 7, tags.length & 127]);
  const mpeg = Buffer.alloc(417); mpeg.set([0xff,0xfb,0x90,0x00]);
  const file = path.join(temp(), 'tagged.mp3'), bytes = Buffer.concat([head, tags, ...Array(20).fill(mpeg)]);
  fs.writeFileSync(file, bytes);
  const r = await media.readTags(file);
  assert.deepStrictEqual([r.title, r.artist, r.album, r.albumArtist, r.track, r.disc, r.year], ['T','A','B','C',3,2,2001]);
  assert.ok(fs.readFileSync(file).equals(bytes));
});
