const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const media = require('../electron/media');

// The condition seen on Windows: frames present, common fields empty.
const parsed = (frames, common = {}) => async () => ({ common, format:{}, native:{ 'ID3v2.3':Object.entries(frames).map(([id, value]) => ({ id, value })) } });
const pick = r => [r.albumArtist, r.track, r.disc];

test('missing common fields are filled from ID3 frames', async () => {
  assert.deepStrictEqual(pick(await media.readTags('x', parsed({ TPE2:'C', TRCK:'3/12', TPOS:'2/2' }))), ['C',3,2]);
  assert.deepStrictEqual(pick(await media.readTags('x', parsed({ TPE2:'C\0', TRCK:' 03 ', TPOS:'2/' }))), ['C',3,2]);
});

test('invalid frames stay absent, and parser values win', async () => {
  for (const bad of ['', '0', '-1', 'A3', '3.5', '/12'])
    assert.deepStrictEqual(pick(await media.readTags('x', parsed({ TPE2:'  ', TRCK:bad, TPOS:bad }))), [undefined, undefined, undefined], bad);
  const common = { albumartist:'Parser', track:{ no:7 }, disk:{ no:4 } };
  assert.deepStrictEqual(pick(await media.readTags('x', parsed({ TPE2:'C', TRCK:'3', TPOS:'2' }, common))), ['Parser',7,4]);
});

test('import and refresh read a real tagged MP3 without changing it', async t => {
  try { await import('music-metadata'); } catch { return t.skip('music-metadata is not installed'); }
  const frame = (id, value) => { const body = Buffer.from(`\0${value}`, 'latin1'), head = Buffer.alloc(10); head.write(id); head.writeUInt32BE(body.length, 4); return Buffer.concat([head, body]); };
  const tags = Buffer.concat([['TPE2','C'],['TRCK','3/12'],['TPOS','2/2']].map(x => frame(...x)));
  const mpeg = Buffer.alloc(417); mpeg.set([0xff,0xfb,0x90,0x00]);
  const bytes = Buffer.concat([Buffer.from([73,68,51,3,0,0,0,0,0,tags.length]), tags, ...Array(20).fill(mpeg)]);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-tags-')), 'numbered.mp3');
  fs.writeFileSync(file, bytes);
  assert.deepStrictEqual(pick(await media.readTags(file)), ['C',3,2]);
  assert.deepStrictEqual(pick(await media.describe(file)), ['C',3,2]);
  assert.ok(fs.readFileSync(file).equals(bytes));
});
