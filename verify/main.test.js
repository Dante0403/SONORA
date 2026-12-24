// Runs the real electron/main.js against a stand-in for Electron. This is a simulation, not the packaged app.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), Module = require('module');
const media = require('../electron/media');

async function launch(dir, picked = []) {
  const handlers = {}, notices = [];
  let ready;
  const win = { webContents:{ send:(_c, x) => notices.push(x), setWindowOpenHandler(){}, on(){} }, loadFile(){}, loadURL(){} };
  const BrowserWindow = Object.assign(function () { return win; }, { getAllWindows:() => [win], fromWebContents:() => win });
  const electron = { BrowserWindow, shell:{ openPath(){} },
    app:{ getPath:() => dir, getVersion:() => '1.0.0', requestSingleInstanceLock:() => true, on(){}, quit(){}, whenReady:() => ({ then:f => (ready = f()) }) },
    ipcMain:{ handle:(n, f) => { handlers[n] = f; } }, protocol:{ registerSchemesAsPrivileged(){}, handle(){} },
    dialog:{ showOpenDialog:async () => ({ canceled:false, filePaths:picked }), showMessageBox:async () => ({ response:0 }) } };
  const load = Module._load, real = media.importFiles;
  Module._load = function (request, ...rest) {
    if (request === 'electron') return electron;
    if (request === './media') return { ...media, readTags:async () => ({ album:'Found' }), importFiles:(f, t) => real(f, t, async file => ({ id:path.basename(file), file, title:path.basename(file) })) };
    return load.call(this, request, ...rest);
  };
  try { delete require.cache[require.resolve('../electron/main')]; require('../electron/main'); await ready; }
  finally { Module._load = load; }
  return { call:(name, ...args) => handlers[name]({ sender:{ send(){} } }, ...args), notices };
}
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-main-'));
const songs = (dir, ...names) => names.map(n => { const f = path.join(dir, n); fs.writeFileSync(f, 'x'); return f; });

test('import, remove, playlists and recovery through the IPC handlers', async () => {
  const dir = temp(), files = songs(dir, 'a.mp3', 'b.mp3');
  let app = await launch(dir, files);
  assert.strictEqual((await app.call('library:add')).added, 2);
  await app.call('data:set', { playlists:[{ id:'p', name:'Mix', ids:['a.mp3'] }], recent:['b.mp3'] });
  await app.call('lyrics:prefs', 'a.mp3', { offset:.5 });
  await app.call('library:remove', 'b.mp3');
  assert.ok(app.notices.some(n => /Backup/.test(n.text)));

  fs.writeFileSync(path.join(dir, 'library.json'), 'broken');
  app = await launch(dir);
  const status = await app.call('storage:status');
  assert.strictEqual(status.library, 'recovered');
  assert.ok(!status.messages.join().includes(dir), 'message must not expose paths');
  const tracks = await app.call('library:list');
  assert.deepStrictEqual(tracks.map(t => [t.id, t.offset]), [['a.mp3', .5], ['b.mp3', undefined]]);
  assert.strictEqual((await app.call('data:get')).playlists[0].name, 'Mix');
});

test('a damaged library with no backup blocks import and is left untouched', async () => {
  const dir = temp(), file = path.join(dir, 'library.json');
  fs.writeFileSync(file, 'broken');
  const app = await launch(dir, songs(dir, 'a.mp3'));
  assert.strictEqual((await app.call('storage:status')).library, 'failed');
  assert.ok((await app.call('library:add')).blocked);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), 'broken');
  await app.call('storage:reset', 'library');
  assert.strictEqual((await app.call('library:add')).added, 1);
});

test('a verify5 profile loads unchanged', async () => {
  const dir = temp(), tracks = [{ id:'x', file:'/m/x.mp3', title:'X', artist:'Y', duration:0, lyrics:{ plain:'p' } }];
  fs.writeFileSync(path.join(dir, 'library.json'), JSON.stringify(tracks));
  const app = await launch(dir);
  assert.deepStrictEqual(await app.call('library:list'), tracks);
  assert.deepStrictEqual((await app.call('storage:status')).messages, []);
});

test('refresh keeps ids, paths, lyrics and playlists, and backs up first', async () => {
  const dir = temp(), app = await launch(dir, songs(dir, 'a.mp3'));
  await app.call('library:add');
  await app.call('data:set', { playlists:[{ id:'p', name:'Mix', ids:['a.mp3'] }], recent:['a.mp3'] });
  await app.call('lyrics:save', 'a.mp3', 'my words');
  const r = await app.call('library:refresh');
  assert.strictEqual(r.report.updated, 1);
  const [t] = JSON.parse(fs.readFileSync(path.join(dir, 'library.json'), 'utf8'));
  assert.deepStrictEqual([t.id, t.file, t.album, t.manual], ['a.mp3', path.join(dir, 'a.mp3'), 'Found', 'my words']);
  assert.deepStrictEqual((await app.call('data:get')).recent, ['a.mp3']);
  const backups = fs.readdirSync(path.join(dir, 'backups')).filter(f => f.startsWith('library.'));
  assert.ok(backups.length && !fs.readFileSync(path.join(dir, 'backups', backups.sort().pop()), 'utf8').includes('Found'));
});

test('import history and queue are available through IPC after a restart', async () => {
  const dir = temp(), files = songs(dir, 'a.mp3', 'b.txt');
  let app = await launch(dir, files);
  await app.call('library:add');
  assert.strictEqual((await app.call('import:queue')).counts.failed, 1);
  app = await launch(dir);
  const [entry] = (await app.call('import:queue')).history;
  assert.deepStrictEqual([entry.scanned, entry.imported, entry.failed], [2,1,1]);
});
