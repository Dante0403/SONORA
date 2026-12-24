const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f));

test('the Windows icon has all sizes, and the build and window use it', () => {
  const ico = read('build/icon.ico');
  const sizes = Array.from({ length:ico.readUInt16LE(4) }, (_, i) => ico[6 + i * 16] || 256).sort((a,b) => a - b);
  assert.deepStrictEqual(sizes, [16,20,24,32,40,48,64,128,256]);
  assert.ok(ico.equals(read('electron/icon.ico')));
  const { build } = JSON.parse(read('package.json'));
  assert.deepStrictEqual([build.win.icon, build.nsis.installerIcon, build.nsis.uninstallerIcon], Array(3).fill('build/icon.ico'));
  assert.match(read('electron/main.js').toString(), /icon:path\.join\(__dirname,'icon\.ico'\)/);
});
