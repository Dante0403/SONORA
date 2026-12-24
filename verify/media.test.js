// The streaming function must return exact bytes for whole-file and seek requests (plain Node, not Electron).
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { audio } = require('../electron/media');

test('a file the size of a 60 s WAV is served complete, from any position', async () => {
  const data = Buffer.alloc(44 + 44100 * 60 * 4);
  for (let i = 0; i < data.length; i++) data[i] = i % 251;
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-media-')), 'long.wav');
  fs.writeFileSync(file, data);
  const at40 = 44 + 40 * 176400;
  for (const [range, status, start, end] of [[null, 200, 0], ['bytes=0-', 206, 0], [`bytes=${at40}-`, 206, at40], ['bytes=100-199', 206, 100, 200], [`bytes=${data.length - 10}-${data.length + 99}`, 206, data.length - 10]]) {
    const res = await audio(file, range), body = Buffer.from(await res.arrayBuffer());
    assert.strictEqual(res.status, status, String(range));
    assert.strictEqual(Number(res.headers.get('content-length')), body.length, String(range));
    assert.ok(body.equals(data.subarray(start, end)), String(range));
  }
  assert.strictEqual((await audio(file, `bytes=${data.length}-`)).status, 416);
});
