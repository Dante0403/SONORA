const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { findDuplicates } = require('../electron/duplicates');

test('identical files and likely copies are grouped, and no file changes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-dup-'));
  const song = (id, data, extra) => { const file = path.join(dir, id); if (data !== null) fs.writeFileSync(file, data); return { id, file, title:'Song', artist:'A', duration:100, ...extra }; };
  const tracks = [song('a','same'), song('b','same'), song('c','diff', { title:' SONG ', duration:101.5 }), song('d','longer version', { duration:140 }),
    song('e','x', { title:undefined, artist:null, duration:0 }), song('f', null, { title:'Gone' })];
  const r = await findDuplicates(tracks);
  assert.deepStrictEqual(r, { exact:[['a','b']], possible:[['a','b','c']], unreadable:1 });
  assert.strictEqual(fs.readFileSync(tracks[0].file, 'utf8'), 'same');
});

test('sorting and filtering 20,000 songs keeps every song and leaves the library order', async () => {
  const { sortTracks, SORTS } = await import('../src/library.mjs');
  const tracks = Array.from({ length:20000 }, (_, i) => ({ id:String(i), title:`Track ${20000 - i}`, artist:i % 2 ? 'B' : undefined, year:i % 50 }));
  for (const by of Object.keys(SORTS)) assert.strictEqual(sortTracks(tracks, by).length, 20000);
  assert.strictEqual(sortTracks(tracks, 'title')[0].title, 'Track 1');
  assert.strictEqual(sortTracks(tracks, 'recent')[0].id, '19999');
  assert.strictEqual(sortTracks(tracks, 'added', 'track 20000').length, 1);
  assert.strictEqual(tracks[0].id, '0');
});

test('favorites are saved and survive a restart', async () => {
  const { createStore } = require('../electron/store');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-fav-'));
  const store = createStore(dir, 'playlists'); await store.load();
  await store.save({ playlists:[], recent:[], favorites:['a'] });
  assert.strictEqual(await store.save({ playlists:[], recent:[], favorites:['a','b'] }), true);
  assert.deepStrictEqual((await createStore(dir, 'playlists').load()).value.favorites, ['a','b']);
});
