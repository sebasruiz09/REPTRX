import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { openDatabase } from './database.mjs';

// Local-only companion. Do not expose this listener through a public tunnel.
// ChatGPT connects to the separate stdio MCP process through Secure MCP Tunnel.
export function createBridge(db) {
  return createServer(async (req, res) => {
    const port = req.socket.localPort;
    const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
    const origins = new Set([
      `http://127.0.0.1:${port}`,
      `http://localhost:${port}`,
      'http://127.0.0.1:4200',
      'http://localhost:4200',
    ]);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const reply = (code, data) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };
    if (
      !hosts.has(req.headers.host) ||
      (req.headers.origin && !origins.has(req.headers.origin)) ||
      req.headers['sec-fetch-site'] === 'cross-site' ||
      req.headers['x-reptrx-client'] !== '1'
    ) {
      reply(403, { error: 'Acceso permitido únicamente desde REPTRX local.' });
      return;
    }
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (req.method === 'GET' && path === '/api/chatgpt/status') {
        reply(200, db.status());
        return;
      }
      if (req.method === 'GET' && path === '/api/chatgpt/inbox') {
        reply(200, { items: db.pending() });
        return;
      }
      if (req.method !== 'POST') {
        reply(404, { error: 'Ruta no disponible.' });
        return;
      }
      if (!req.headers['content-type']?.startsWith('application/json')) {
        reply(415, { error: 'Se requiere JSON.' });
        return;
      }
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (Buffer.byteLength(body) > 2_000_000) {
          reply(413, { error: 'Archivo demasiado grande.' });
          return;
        }
      }
      const input = JSON.parse(body);
      if (path === '/api/chatgpt/enable') {
        reply(200, db.configure(input.profiles));
        return;
      }
      if (path === '/api/chatgpt/disable') {
        reply(200, db.disable());
        return;
      }
      if (path === '/api/chatgpt/ack') {
        if (
          typeof input.key !== 'string' ||
          !Number.isInteger(input.version) ||
          input.version < 1
        ) {
          reply(400, { error: 'Referencia inválida.' });
          return;
        }
        try {
          reply(200, db.acknowledge(input.key, input.version));
        } catch (e) {
          reply(409, { error: e.message });
        }
        return;
      }
      reply(404, { error: 'Ruta no disponible.' });
    } catch (e) {
      reply(400, { error: e instanceof SyntaxError ? 'JSON inválido.' : e.message });
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = openDatabase();
  const server = createBridge(db);
  server.listen(8787, '127.0.0.1', () =>
    console.log(
      'Puente REPTRX disponible en 127.0.0.1:8787. ChatGPT aún requiere vincular el túnel.',
    ),
  );
  const stop = () =>
    server.close(() => {
      db.close();
      process.exit(0);
    });
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
