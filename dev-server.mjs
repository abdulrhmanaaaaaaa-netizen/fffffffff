import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3000);
const MAX_BODY_BYTES = 240 * 1024;
const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.ico', 'image/x-icon'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
  ['.ttf', 'font/ttf'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.xml', 'application/xml; charset=utf-8'],
]);

function sendJson(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(value));
}

async function readBody(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) throw Object.assign(new Error('body too large'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function routeApi(request, response, pathname) {
  let functionPath;
  let handlerName;
  if (pathname === '/api/health' && request.method === 'GET') {
    functionPath = './functions/api/health.js';
    handlerName = 'onRequestGet';
  } else if (pathname === '/api/lesson/analyze' && request.method === 'POST') {
    functionPath = './functions/api/lesson/analyze.js';
    handlerName = 'onRequestPost';
  } else if (pathname === '/api/lesson/chat' && request.method === 'POST') {
    functionPath = './functions/api/lesson/chat.js';
    handlerName = 'onRequestPost';
  } else if (pathname === '/api/lesson/grade' && request.method === 'POST') {
    functionPath = './functions/api/lesson/grade.js';
    handlerName = 'onRequestPost';
  } else {
    sendJson(response, 404, { error: 'المسار غير موجود.' });
    return;
  }

  try {
    const moduleUrl = new URL(functionPath, import.meta.url);
    const handlers = await import(moduleUrl.href);
    const handler = handlers[handlerName];
    if (typeof handler !== 'function') throw new Error('Missing Pages handler export');

    const body = request.method === 'GET' || request.method === 'HEAD' ? undefined : await readBody(request);
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    }
    const webRequest = new Request(`http://localhost${request.url}`, {
      method: request.method,
      headers,
      ...(body === undefined ? {} : { body }),
    });
    const result = await handler({ request: webRequest, env: process.env, params: {} });
    const responseHeaders = Object.fromEntries(result.headers.entries());
    response.writeHead(result.status, responseHeaders);
    response.end(request.method === 'HEAD' ? undefined : Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    if (error?.status === 413) {
      sendJson(response, 413, { error: 'بيانات الطلب كبيرة جدًا.' });
      return;
    }
    console.error('API handler failed:', error?.message || 'unknown error');
    sendJson(response, 500, { error: 'تعذر إكمال الطلب الآن.' });
  }
}

async function serveStatic(request, response, pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400);
    response.end('Bad Request');
    return;
  }

  const segments = decodedPath.replaceAll('\\', '/').split('/').filter(Boolean);
  if (segments.some((segment) => segment.startsWith('.') || segment.toLowerCase() === 'node_modules')) {
    response.writeHead(404);
    response.end('Not Found');
    return;
  }

  const relativePath = decodedPath === '/manus-routes.json'
    ? path.join('public', 'manus-routes.json')
    : segments.join(path.sep);
  const candidate = path.resolve(root, relativePath || 'index.html');
  if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  let filePath = candidate;
  let fileInfo;
  try {
    fileInfo = await stat(filePath);
    if (fileInfo.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
      fileInfo = await stat(filePath);
    }
    if (!fileInfo.isFile()) throw new Error('Not a regular file');

    const actualPath = await realpath(filePath);
    if (actualPath !== root && !actualPath.startsWith(`${root}${path.sep}`)) {
      response.writeHead(403);
      response.end('Forbidden');
      return;
    }
    filePath = actualPath;
  } catch {
    // Client-side routes resolve to the app shell; missing assets do not expose
    // paths outside the root and use the same fallback contract as requested.
    filePath = path.join(root, 'index.html');
    fileInfo = await stat(filePath);
  }

  try {
    const content = await readFile(filePath);
    const contentType = MIME_TYPES.get(path.extname(filePath).toLowerCase()) || 'application/octet-stream';
    response.writeHead(200, {
      'content-type': contentType,
      'content-length': content.length,
      'x-content-type-options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch {
    response.writeHead(500);
    response.end('Internal Server Error');
  }
}

const server = createServer(async (request, response) => {
  let url;
  try {
    url = new URL(request.url || '/', 'http://localhost');
  } catch {
    response.writeHead(400);
    response.end('Bad Request');
    return;
  }

  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    await routeApi(request, response, url.pathname);
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { error: 'الطريقة غير مدعومة.' });
    return;
  }
  await serveStatic(request, response, url.pathname);
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Mism3 development server ready on ${port}`);
});
