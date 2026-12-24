// Writes THIRD-PARTY-NOTICES.txt from what is really shipped: modules in the interface bundle,
// production dependencies, and the Electron runtime.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
(async () => {
  const { build } = await import('vite');
  const out = await build({ root, logLevel:'silent', build:{ write:false } });
  const dirs = new Set(['node_modules/electron', 'node_modules/vite']);
  for (const chunk of [].concat(out).flatMap(o => o.output)) for (const id of chunk.moduleIds || []) {
    const m = id.replace(/\\/g, '/').match(/.*node_modules\/(?:@[^/]+\/)?[^/]+/);
    if (m) dirs.add(path.relative(root, m[0].replace('\0', '')).replace(/\\/g, '/'));
  }
  const lock = require('../package-lock.json').packages;
  for (const [dir, info] of Object.entries(lock)) if (dir && !info.dev && fs.existsSync(path.join(root, dir))) dirs.add(dir);
  const missing = [];
  const parts = [...dirs].sort().map(dir => {
    const full = path.join(root, dir), p = JSON.parse(fs.readFileSync(path.join(full, 'package.json')));
    const files = fs.readdirSync(full).filter(f => /^(licen[sc]e|notice|copying)/i.test(f));
    if (!files.length) missing.push(p.name);
    return `${'='.repeat(70)}\n${p.name} ${p.version} (${p.license})\n${'='.repeat(70)}\n` +
      files.map(f => fs.readFileSync(path.join(full, f), 'utf8').trim()).join('\n\n');
  });
  fs.writeFileSync(path.join(root, 'THIRD-PARTY-NOTICES.txt'), 'SONORA third-party notices\n\nElectron also bundles Chromium, Node.js and FFmpeg; see LICENSES.chromium.html beside the app.\nThe Windows installer and portable EXE are built with NSIS (https://nsis.sourceforge.io/License).\n\n' + parts.join('\n\n') + '\n');
  console.log(`${parts.length} packages: ${[...dirs].map(d => d.split('node_modules/').pop()).sort().join(', ')}`);
  if (missing.length) { console.error(`No license file: ${missing.join(', ')}`); process.exit(1); }
})();
