const test = require('node:test'), assert = require('node:assert');
const t = (id, title, artist, album, track) => ({ id, title, artist, album, track });
const tracks = [t('1','Café','Asha','Dawn',2), t('2','Intro','Asha','Dawn',1), t('3','Intro','Ben','Dawn'), t('4','Loose','Ben','')];
test('grouping and search use only imported metadata', async () => {
  const { albums, artists, search } = await import('../src/library.mjs');
  assert.deepStrictEqual(artists(tracks).map(a => [a.name, a.tracks.length]), [['Asha',2],['Ben',2]]);
  assert.strictEqual(albums(tracks).length, 2); // same album name, different artists
  assert.deepStrictEqual(albums(tracks)[0].tracks.map(x => x.id), ['2','1']);
  assert.deepStrictEqual(search(tracks, 'cafe asha').songs.map(x => x.id), ['1']);
  assert.strictEqual(search(tracks, '  ').songs.length, 0);
});

test('same title and artist: repeated track numbers from different years stay separate', async () => {
  const { albums } = await import('../src/library.mjs');
  const s = (id, track, year, disc) => ({ ...t(id, id, 'W', 'Blue', track), year, disc });
  assert.strictEqual(albums([s('a',1,1994), s('b',1,2001)]).length, 2);
  assert.strictEqual(albums([s('a',1,1970), s('b',2,1984)]).length, 1); // compilation years differ
  assert.deepStrictEqual(albums([s('a',1,2000,2), s('b',undefined,2000,1), s('c',2,2000,1)])[0].tracks.map(x => x.id), ['c','b','a']);
});
