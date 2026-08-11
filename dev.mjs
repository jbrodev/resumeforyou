// Local stand-in for Vercel: serves site/index.html and routes POST /api/tailor
// into the real edge function, so both modes can be tested before pushing.
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('.', import.meta.url));   // this folder
const PORT = 8080;
const handler = (await import(new URL('./api/tailor.js', import.meta.url).href)).default;

const SKIP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'host']);

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];

  if (url === '/api/tailor') {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const headers = {};
      for (const [k, v] of Object.entries(req.headers))
        if (!SKIP.has(k.toLowerCase()) && typeof v === 'string') headers[k] = v;

      const out = await handler(new Request('http://127.0.0.1:' + PORT + req.url, {
        method: req.method,
        headers,
        body: (req.method === 'GET' || req.method === 'HEAD')
          ? undefined : Buffer.concat(chunks),
        duplex: 'half'
      }));

      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.flushHeaders();
      if (out.body) {
        const reader = out.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      }
      res.end();
      console.log('  /api/tailor -> ' + out.status);
    } catch (e) {
      console.log('  /api/tailor threw: ' + e.message);
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'dev server error: ' + e.message } }));
    }
    return;
  }

  if (url === '/' || url === '/index.html') {
    const html = fs.readFileSync(SITE + 'index.html');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }
  res.writeHead(404);
  res.end('not found');
});

/* if 8080 is taken (another copy of this already running), step up rather than die */
function listen(server, port, tries) {
  server.once('error', err => {
    if (err.code === 'EADDRINUSE' && tries > 0) {
      console.log('port ' + port + ' busy, trying ' + (port + 1) + '…');
      /* drop this attempt's success callback, or it fires later and prints
         the port we failed to bind */
      server.removeAllListeners('listening');
      listen(server, port + 1, tries - 1);
    } else {
      console.error(err.message);
      process.exit(1);
    }
  });
  server.listen(port, '127.0.0.1', () => {
    console.log('');
    console.log('  Resume Tailor dev server:  http://127.0.0.1:' + port + '/');
    const key = process.env.ANTHROPIC_API_KEY || '';
    if (!key) {
      console.log('  ANTHROPIC_API_KEY not set — the visitor path returns "no API key');
      console.log('  configured". Use the "own API key" link to test that path instead.');
    } else if (!/^sk-ant-/.test(key) || /your.?key|placeholder|xxx/i.test(key)) {
      console.log('  !! ANTHROPIC_API_KEY looks like placeholder text, not a real key:');
      console.log('     "' + key.slice(0, 20) + (key.length > 20 ? '…' : '') + '"');
      console.log('     Anthropic will reject it and the page will say the site key is');
      console.log('     not working. Restart with your real key from console.anthropic.com.');
    } else {
      console.log('  ANTHROPIC_API_KEY set (' + key.slice(0, 11) + '…' + key.slice(-4) +
                  ') — the visitor path will really generate, and really bill.');
    }
    console.log('  Ctrl+C to stop.');
    console.log('');
  });
}

listen(server, PORT, 5);
