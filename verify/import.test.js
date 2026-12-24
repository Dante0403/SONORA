// Import logic without Electron or the native picker. Usage: node --test verify/import.test.js
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { importFiles } = require('../electron/media');

test('multi-file import adds, skips and reports failures without stopping', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-import-'));
  const file = name => { const f = path.join(dir, name); fs.writeFileSync(f, 'x'); return f; };
  const old = file('old.mp3'), one = file('one.MP3'), two = file('two वाद्य.flac'), bad = file('notes.txt'), gone = path.join(dir, 'gone.mp3');
  const tracks = [{ file:old }];
  const r = await importFiles([old, one, gone, bad, two, one], tracks, async f => ({ file:f }));
  assert.deepStrictEqual(tracks.map(t => t.file), [old, one, two]);
  assert.strictEqual(r.added, 2);
  assert.strictEqual(r.skipped, 2);
  assert.deepStrictEqual(r.failed, [{ name:'gone.mp3', reason:'ENOENT' }, { name:'notes.txt', reason:'unsupported file type' }]);
  fs.rmSync(dir, { recursive:true });
});

test('folders are searched for audio; directly chosen files are kept so failures are reported', async () => {
  const { expand } = require('../electron/media');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-folder-'));
  fs.mkdirSync(path.join(dir, 'sub'));
  for (const f of ['a.mp3', 'sub/b.FLAC', 'sub/cover.jpg']) fs.writeFileSync(path.join(dir, f), 'x');
  const note = path.join(dir, 'sub', 'cover.jpg');
  assert.deepStrictEqual(await expand([dir]), [path.join(dir, 'a.mp3'), path.join(dir, 'sub', 'b.FLAC')]);
  assert.deepStrictEqual(await expand([note]), [note]);
  assert.strictEqual((await expand([dir], 1)).length, 1);
  fs.rmSync(dir, { recursive:true });
});
