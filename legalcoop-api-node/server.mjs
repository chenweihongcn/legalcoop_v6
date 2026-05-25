import http from 'node:http';
import viteConfig, { startLprAutoSyncScheduler } from './vite-config-bundle.mjs';

const PORT = process.env.PORT || 3000;

// ── Register middleware ONCE at startup ──
const middlewares = [];
const mockServer = {
  middlewares: {
    use(fn) { middlewares.push(fn); }
  }
};

const plugins = viteConfig.plugins ? viteConfig.plugins.flat(Infinity) : [];
for (const p of plugins) {
  if (p && typeof p.configureServer === 'function') {
    console.log(`[server] Registering plugin: ${p.name}`);
    p.configureServer(mockServer);
  }
}
console.log(`[server] Total middleware registered: ${middlewares.length}`);

// ── HTTP server ──
const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,x-current-team-id,x-team-id,x-teamid,x-team');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  let idx = 0;
  function next(err) {
    if (err) {
      console.error('[server] middleware error:', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: 'ERROR', message: err.message }));
      }
      return;
    }
    if (idx >= middlewares.length) {
      if (!res.headersSent) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: 'NOT_FOUND', message: 'No handler for: ' + req.method + ' ' + (req.url || '').split('?')[0] }));
      }
      return;
    }
    try {
      const fn = middlewares[idx++];
      fn(req, res, next);
    } catch (e) {
      next(e);
    }
  }
  next();
});

server.listen(PORT, () => {
  startLprAutoSyncScheduler();
  console.log(`[legalcoop-api] listening on port ${PORT}`);
});
