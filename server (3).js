// Servidor estático mínimo para o Strike Zone FPS.
// Sem dependências: funciona no Render com o start command "node server.js".
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt']);

function resolveFile(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  } catch {
    return null;
  }
  // impede sair da pasta do projeto (../, etc.)
  const clean = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  let file = path.join(ROOT, clean);
  if (!file.startsWith(ROOT)) return null;

  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  } catch {
    // rota desconhecida sem extensão cai no index.html (SPA)
    if (!path.extname(file)) file = path.join(ROOT, 'index.html');
    else return null;
  }
  return file;
}

const server = http.createServer((req, res) => {
  const file = resolveFile(req.url || '/');

  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404 - arquivo não encontrado');
  }

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 - arquivo não encontrado');
    }

    const ext = path.extname(file).toLowerCase();
    const type = TYPES[ext] || 'application/octet-stream';
    const headers = {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      // HTML sempre revalidado, assets com cache longo
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=604800',
    };

    const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const compress = acceptsGzip && COMPRESSIBLE.has(ext) && stat.size > 1024;

    if (compress) {
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
    }

    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();

    let stream = fs.createReadStream(file);
    if (compress) {
      const gzip = zlib.createGzip({ level: 6 });
      stream.on('error', () => res.destroy());
      gzip.pipe(res);
      stream.pipe(gzip);
    } else {
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Strike Zone FPS rodando em http://0.0.0.0:${PORT}`);
});

// encerramento limpo quando o Render reinicia o serviço
['SIGTERM', 'SIGINT'].forEach((sig) => {
  process.on(sig, () => server.close(() => process.exit(0)));
});
