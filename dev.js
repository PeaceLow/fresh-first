/* Serveur local : node --env-file=.env dev.js. Sert la page et les fonctions de api/, comme Vercel. */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), api = p.match(/^\/api\/([a-z]+)$/);
  if (api) { const f = path.join(__dirname, 'api', api[1] + '.js'); if (fs.existsSync(f)) return require(f)(req, res); }
  const f = path.join(__dirname, p === '/' ? 'index.html' : p), type = TYPES[path.extname(f)];
  if (!type || !f.startsWith(__dirname + path.sep) || !fs.existsSync(f)) { res.statusCode = 404; return res.end('404'); }
  res.setHeader('Content-Type', type); fs.createReadStream(f).pipe(res);
}).listen(process.env.PORT || 3000, '127.0.0.1', function () { console.log('http://127.0.0.1:' + this.address().port); });
