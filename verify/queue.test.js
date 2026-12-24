const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { createQueue } = require('../electron/queue');
const { createStore } = require('../electron/store');

function setup(extra = {}) {
  const library = [], history = [], broken = new Set();
  const read = async (file, found) => {
    if (broken.has(file)) return { added:0, skipped:0, failed:[{ reason:'EACCES' }] };
    if (found.some(t => t.file === file)) return { added:0, skipped:1, failed:[] };
    found.push({ file }); return { added:1, skipped:0, failed:[] };
  };
  let writes = 0;
  const queue = createQueue({ library:() => library, read, commit:async x => { writes++; library.push(...x); }, record:async h => { history.push(h); }, ...extra });
  return { queue, library, history, broken, writes:() => writes };
}
const files = n => Array.from({ length:n }, (_, i) => path.resolve(`/m/${i}.mp3`));

test('statuses, duplicate entries, errors and history', async () => {
  const s = setup(), [a, b, c] = files(3);
  s.library.push({ file:a }); s.broken.add(c);
  await s.queue.run(async () => [a, b, b, c]);
  assert.deepStrictEqual(s.queue.page().map(i => [i.status, i.error]), [['skipped', undefined], ['imported', undefined], ['failed', 'EACCES']]);
  const [h] = s.history;
  assert.deepStrictEqual([h.scanned, h.imported, h.skipped, h.failed, h.cancelled], [3,1,1,1,false]);
  assert.ok(!Number.isNaN(Date.parse(h.at)));
});

test('cancel keeps files already read; retry finishes the rest without duplicates', async () => {
  let s, n = 0;
  s = setup({ onChange:() => { if (s?.queue.snapshot().done === 2 && !n++) s.queue.cancel(); } });
  const r = await s.queue.run(async () => files(5));
  assert.deepStrictEqual([r.cancelled, r.added, s.queue.snapshot().counts.waiting], [true,2,3]);
  const rest = s.queue.unfinished();
  await s.queue.run(async () => rest);
  assert.strictEqual(new Set(s.library.map(t => t.file)).size, 5);
  assert.strictEqual(s.library.length, 5);
});

test('a failed file can be retried', async () => {
  const s = setup(), [a] = files(1);
  s.broken.add(a); await s.queue.run(async () => [a]);
  s.broken.clear(); const again = s.queue.unfinished(); await s.queue.run(async () => again);
  assert.deepStrictEqual(s.library, [{ file:a }]);
});

test('a failed save marks files failed and a second run cannot overlap', async () => {
  const s = setup({ commit:async () => { throw new Error('disk full'); } });
  const first = s.queue.run(async () => files(2));
  assert.strictEqual(await s.queue.run(async () => files(1)), null);
  const r = await first;
  assert.deepStrictEqual([r.added, r.failed.length, s.library.length], [0,2,0]);
});

test('10,000 files: one library write, paged view, events keep running', async () => {
  const s = setup(); let ticks = 0;
  const timer = setInterval(() => ticks++, 1);
  await s.queue.run(async () => files(10000));
  clearInterval(timer);
  assert.deepStrictEqual([s.library.length, s.writes(), s.queue.page(9900).length], [10000,1,100]);
  assert.ok(ticks > 0);
});

test('history survives a restart and recovers from damage', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-history-')), entry = at => ({ at, problems:[] });
  const store = createStore(dir, 'history'); await store.load();
  await store.save([entry('1')]); await store.save([entry('2'), entry('1')]);
  fs.writeFileSync(store.file, 'broken');
  const r = await createStore(dir, 'history').load();
  assert.deepStrictEqual([r.status, r.value], ['recovered', [entry('1')]]);
});
