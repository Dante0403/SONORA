const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { createStore } = require('../electron/store');

const song = (id, extra) => ({ id, file:`/music/${id}.mp3`, title:`Song ${id}`, artist:'A', album:'B', duration:12.5, ...extra });
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-store-'));
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const list = dir => { try { return fs.readdirSync(path.join(dir, 'backups')).sort(); } catch { return []; } };
async function open(dir = temp(), name = 'library') { const s = createStore(dir, name); return { dir, s, r:await s.load() }; }

test('normal save and load, with no temporary file left behind', async () => {
  const { dir, s, r } = await open();
  assert.strictEqual(r.status, 'new');
  await s.save([song('1', { title:'गीत', manual:'[00:01.00]x', offset:.25 })]);
  const again = await open(dir);
  assert.strictEqual(again.r.status, 'ok');
  assert.deepStrictEqual(again.r.value, [song('1', { title:'गीत', manual:'[00:01.00]x', offset:.25 })]);
  assert.ok(!fs.existsSync(s.file + '.tmp'));
});

test('a backup holds the previous version and only the latest 5 are kept', async () => {
  const { dir, s } = await open();
  const all = [];
  for (let i = 1; i <= 9; i++) { all.push(song(String(i))); await s.save([...all]); }
  assert.strictEqual(list(dir).length, 5);
  assert.deepStrictEqual((await s.backups()).map(b => b.count), [8,7,6,5,4]);
});

test('unchanged data and cached lyrics do not rotate backups', async () => {
  const { dir, s } = await open();
  await s.save([song('1')]);
  assert.strictEqual(await s.save([song('1')]), false);
  assert.strictEqual(await s.save([song('1', { auto:{ plain:'x' } })]), false);
  assert.strictEqual(list(dir).length, 0);
  assert.strictEqual(await s.save([song('1', { offset:1 })]), true);
});

for (const [kind, damage] of [['truncated JSON', '[{"id":"1",'], ['zero bytes', ''], ['NUL bytes', '\0\0\0'], ['wrong shape', '{"a":1}'], ['bad entries', '[null]']])
  test(`recovers from ${kind} and keeps the damaged original`, async () => {
    const { dir, s } = await open();
    await s.save([song('1')]); await s.save([song('1'), song('2')]);
    fs.writeFileSync(s.file, damage);
    const { r } = await open(dir);
    assert.strictEqual(r.status, 'recovered');
    assert.deepStrictEqual(r.value, [song('1')]);
    assert.deepStrictEqual(json(s.file), [song('1')]);
    const kept = fs.readdirSync(dir).filter(f => f.includes('damaged'));
    assert.strictEqual(kept.length, 1);
    assert.strictEqual(fs.readFileSync(path.join(dir, kept[0]), 'utf8'), damage);
  });

test('skips a damaged latest backup and uses the one before', async () => {
  const { dir, s } = await open();
  await s.save([song('1')]); await s.save([song('1'), song('2')]); await s.save([song('1'), song('2'), song('3')]);
  fs.writeFileSync(path.join(dir, 'backups', list(dir).at(-1)), 'broken');
  fs.writeFileSync(s.file, 'broken');
  const { r } = await open(dir);
  assert.strictEqual(r.status, 'recovered');
  assert.deepStrictEqual(r.value, [song('1')]);
});

test('with no usable backup the original stays and saving is blocked', async () => {
  const dir = temp(), file = path.join(dir, 'library.json');
  fs.writeFileSync(file, 'broken');
  const { s, r } = await open(dir);
  assert.strictEqual(r.status, 'failed');
  await assert.rejects(s.save([]), { code:'LOCKED' });
  assert.strictEqual(fs.readFileSync(file, 'utf8'), 'broken');
  await open(dir);
  assert.strictEqual(fs.readdirSync(dir).filter(f => f.includes('damaged')).length, 1);
  await s.startFresh();
  assert.deepStrictEqual(json(file), []);
  assert.strictEqual(fs.readdirSync(dir).filter(f => f.includes('damaged')).length, 1);
});

test('a missing file with backups is recovered, not treated as a first run', async () => {
  const { dir, s } = await open();
  await s.save([song('1')]); await s.save([song('1'), song('2')]);
  fs.rmSync(s.file);
  assert.strictEqual((await open(dir)).r.status, 'recovered');
});

test('an unreadable file is never overwritten', async () => {
  const dir = temp(); fs.mkdirSync(path.join(dir, 'library.json'));
  const { s, r } = await open(dir);
  assert.strictEqual(r.status, 'failed');
  await assert.rejects(s.save([song('1')]), { code:'LOCKED' });
});

test('refuses an accidental empty or mass-removal overwrite, but allows removing the last song', async () => {
  const { s } = await open();
  await s.save([song('1'), song('2'), song('3')]);
  await assert.rejects(s.save([]), { code:'REFUSED_DATA_LOSS' });
  await assert.rejects(s.save([song('1')]), { code:'REFUSED_DATA_LOSS' });
  assert.strictEqual(json(s.file).length, 3);
  await s.save([song('1'), song('2')]); await s.save([song('1')]); await s.save([]);
  assert.deepStrictEqual(json(s.file), []);
});

test('does not overwrite a file damaged while the app is running', async () => {
  const { s } = await open();
  await s.save([song('1')]);
  fs.writeFileSync(s.file, 'broken');
  await assert.rejects(s.save([song('1'), song('2')]), { code:'DAMAGED_ON_DISK' });
  assert.strictEqual(fs.readFileSync(s.file, 'utf8'), 'broken');
});

test('playlists and history survive recovery, and history alone makes no backup', async () => {
  const { dir, s } = await open(temp(), 'playlists');
  const one = { playlists:[{ id:'p', name:'Mix', ids:['1','2'] }], recent:['2'] };
  await s.save(one);
  assert.strictEqual(await s.save({ ...one, recent:['1','2'] }), false);
  await s.save({ playlists:[...one.playlists, { id:'q', name:'New', ids:[] }], recent:['1','2'] });
  fs.writeFileSync(s.file, '{');
  const { r } = await open(dir, 'playlists');
  assert.deepStrictEqual(r.value, { ...one, recent:['1','2'] });
});

test('manual restore can be undone, and overlapping saves stay ordered', async () => {
  const { s } = await open();
  await Promise.all([s.save([song('1')]), s.save([song('1'), song('2')])]);
  assert.strictEqual(json(s.file).length, 2);
  await s.restore((await s.backups())[0].n);
  assert.strictEqual(json(s.file).length, 1);
  await s.restore((await s.backups())[0].n);
  assert.strictEqual(json(s.file).length, 2);
});
