const { spawn } = require('child_process');
(async () => {
  const { createServer } = await import('vite');
  const server = await createServer(); await server.listen();
  const child = spawn(require('electron'), ['.'], { stdio:'inherit', env:{ ...process.env, DEV_URL:server.resolvedUrls.local[0] } });
  child.on('close', async () => { await server.close(); process.exit(); });
})();
