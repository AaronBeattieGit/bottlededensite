// Small, dependency-free web server for the terrarium website.
// - Serves the pages in /views (with shared header/footer and values from config.json)
// - Serves static files from /public
// - Stores markets and enquiries as JSON files in DATA_DIR
// - Has a password-protected admin API for editing the markets calendar and reading enquiries
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const PUBLIC_DIR = path.join(ROOT, 'public');
const VIEWS_DIR = path.join(ROOT, 'views');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
// The portfolio starts from this file; once you edit it in the admin page it's saved in DATA_DIR.
const STARTER_PORTFOLIO = path.join(PUBLIC_DIR, 'content', 'portfolio.json');
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const SESSION_DAYS = 14;
const COOKIE_NAME = 'tw_admin';

let ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) {
  ADMIN_PASSWORD = crypto.randomBytes(9).toString('base64url');
  console.warn('\n  ADMIN_PASSWORD is not set, so a temporary one was made for this run:');
  console.warn(`    ${ADMIN_PASSWORD}`);
  console.warn('  Set the ADMIN_PASSWORD environment variable to choose your own.\n');
}

// ---------------------------------------------------------------- pages

const PAGES = {
  '/': 'index',
  '/shop': 'shop',
  '/markets': 'markets',
  '/portfolio': 'portfolio',
  '/contact': 'contact',
  '/admin': 'admin',
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function loadConfig() {
  try {
    return JSON.parse(await fsp.readFile(path.join(ROOT, 'config.json'), 'utf8'));
  } catch (err) {
    console.error('Could not read config.json:', err.message);
    return {};
  }
}

async function renderView(name) {
  const config = await loadConfig();
  let html = await fsp.readFile(path.join(VIEWS_DIR, `${name}.html`), 'utf8');
  // Shared pieces: <!-- include:header -->
  const includes = [...html.matchAll(/<!-- include:([a-z-]+) -->/g)];
  for (const [marker, partial] of includes) {
    const text = await fsp.readFile(path.join(VIEWS_DIR, 'partials', `${partial}.html`), 'utf8');
    html = html.replace(marker, text);
  }
  const values = { ...config, year: new Date().getFullYear(), page: name };
  html = html.replace(/\{\{active:([a-z]+)\}\}/g, (_, page) => (page === name ? 'is-active' : ''));
  html = html.replace(/\{\{([a-zA-Z]+)\}\}/g, (_, key) => (key in values ? escapeHtml(values[key]) : ''));
  return html;
}

// ---------------------------------------------------------------- data files

const writeQueues = new Map();

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fsp.readFile(path.join(DATA_DIR, file), 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

// Read-modify-write one data file at a time so two edits can't overwrite each other.
// `fallback` is the starting value when the file doesn't exist yet (or a function that returns it).
function updateJson(file, fallback, change) {
  const previous = writeQueues.get(file) || Promise.resolve();
  const next = previous.catch(() => {}).then(async () => {
    let current = await readJson(file, undefined);
    if (current === undefined) current = typeof fallback === 'function' ? await fallback() : fallback;
    const { data, result } = await change(current);
    await fsp.mkdir(DATA_DIR, { recursive: true });
    const target = path.join(DATA_DIR, file);
    const temp = `${target}.${process.pid}.tmp`;
    await fsp.writeFile(temp, JSON.stringify(data, null, 2));
    await fsp.rename(temp, target);
    return result;
  });
  writeQueues.set(file, next);
  return next;
}

// ---------------------------------------------------------------- validation

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function text(value, field, { max, required = false } = {}) {
  const str = typeof value === 'string' ? value.trim() : value == null ? '' : null;
  if (str === null) throw new HttpError(400, `${field} must be text`);
  if (required && !str) throw new HttpError(400, `Please fill in ${field}`);
  if (str.length > max) throw new HttpError(400, `${field} is too long (max ${max} characters)`);
  return str;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function isRealDate(value) {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function cleanMarket(body) {
  const market = {
    title: text(body.title, 'the market name', { max: 120, required: true }),
    date: text(body.date, 'the date', { max: 10, required: true }),
    endDate: text(body.endDate, 'the end date', { max: 10 }),
    startTime: text(body.startTime, 'the start time', { max: 5 }),
    endTime: text(body.endTime, 'the end time', { max: 5 }),
    venue: text(body.venue, 'the venue', { max: 120 }),
    town: text(body.town, 'the town', { max: 80 }),
    link: text(body.link, 'the link', { max: 300 }),
    notes: text(body.notes, 'the notes', { max: 600 }),
  };
  if (!isRealDate(market.date)) throw new HttpError(400, 'The date must be a real date');
  if (market.endDate) {
    if (!isRealDate(market.endDate)) throw new HttpError(400, 'The end date must be a real date');
    if (market.endDate < market.date) throw new HttpError(400, 'The end date can’t be before the start date');
    if (market.endDate === market.date) market.endDate = '';
  }
  for (const key of ['startTime', 'endTime']) {
    if (market[key] && !TIME_RE.test(market[key])) throw new HttpError(400, 'Times must look like 10:00');
  }
  if (market.link && !/^https?:\/\/[^\s]+$/i.test(market.link)) {
    throw new HttpError(400, 'The link must start with http:// or https://');
  }
  return market;
}

const ENQUIRY_TYPES = ['commission', 'keyring', 'other'];

function cleanEnquiry(body) {
  const enquiry = {
    name: text(body.name, 'your name', { max: 100, required: true }),
    email: text(body.email, 'your email', { max: 200, required: true }),
    phone: text(body.phone, 'your phone number', { max: 40 }),
    type: text(body.type, 'what it’s about', { max: 20, required: true }),
    town: text(body.town, 'where you are based', { max: 80 }),
    size: text(body.size, 'the size', { max: 60 }),
    budget: text(body.budget, 'your budget', { max: 60 }),
    product: text(body.product, 'the product', { max: 120 }),
    message: text(body.message, 'your message', { max: 3000, required: true }),
  };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(enquiry.email)) {
    throw new HttpError(400, 'That email address doesn’t look quite right');
  }
  if (!ENQUIRY_TYPES.includes(enquiry.type)) enquiry.type = 'other';
  return enquiry;
}

// Portfolio pictures must be one of our own files: an upload, or a bundled image in /img.
const UPLOAD_URL_RE = /^\/uploads\/[a-f0-9]{24}\.(jpg|png|webp)$/;
const IMAGE_URL_RE = /^\/(uploads|img)\/[\w-]+\.(jpe?g|png|webp|gif|svg)$/i;

function cleanPortfolio(body) {
  const piece = {
    title: text(body.title, 'a title', { max: 100, required: true }),
    category: text(body.category, 'the category', { max: 40 }),
    description: text(body.description, 'the description', { max: 600 }),
    image: text(body.image, 'a photo', { max: 200, required: true }),
  };
  if (!IMAGE_URL_RE.test(piece.image)) throw new HttpError(400, 'Please upload a photo for this piece');
  return piece;
}

async function readPortfolio() {
  const saved = await readJson('portfolio.json', null);
  if (saved) return saved;
  const starter = JSON.parse(await fsp.readFile(STARTER_PORTFOLIO, 'utf8'));
  return starter.map((piece, i) => ({ id: `starter-${i + 1}`, ...piece }));
}

async function removeUpload(url) {
  if (!UPLOAD_URL_RE.test(url || '')) return;
  await fsp.unlink(path.join(UPLOAD_DIR, path.basename(url))).catch(() => {});
}

// Work out the real file type from its first bytes rather than trusting the browser.
function imageType(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

// ---------------------------------------------------------------- sessions & rate limits

const sessions = new Map(); // token -> expiry time (ms)

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function isAuthed(req) {
  const token = parseCookies(req)[COOKIE_NAME];
  if (!token) return false;
  const expiry = sessions.get(token);
  if (!expiry || expiry < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function requireAuth(req) {
  if (!isAuthed(req)) throw new HttpError(401, 'Please log in again');
}

function passwordMatches(attempt) {
  const a = crypto.createHash('sha256').update(String(attempt)).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

function isSecure(req) {
  return Boolean(req.socket.encrypted) || (TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https');
}

function clientIp(req) {
  if (TRUST_PROXY && req.headers['x-forwarded-for']) {
    return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

const hits = new Map(); // "bucket:ip" -> [timestamps]

function rateLimit(req, bucket, limit, windowMs) {
  const key = `${bucket}:${clientIp(req)}`;
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    throw new HttpError(429, 'Too many attempts – please wait a little and try again');
  }
  recent.push(now);
  hits.set(key, recent);
}

setInterval(() => {
  const now = Date.now();
  for (const [token, expiry] of sessions) if (expiry < now) sessions.delete(token);
  for (const [key, times] of hits) if (!times.some((t) => now - t < 60 * 60 * 1000)) hits.delete(key);
}, 10 * 60 * 1000).unref();

// ---------------------------------------------------------------- http helpers

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "img-src 'self' data: blob: https:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

function sendJson(res, status, data, headers = {}) {
  send(res, status, JSON.stringify(data), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
}

function readBody(req, limit = 20 * 1024) {
  return new Promise((resolve, reject) => {
    const type = req.headers['content-type'] || '';
    if (!type.startsWith('application/json')) {
      reject(new HttpError(415, 'Expected JSON'));
      return;
    }
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, 'That’s too much text to send in one go'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'Couldn’t read that request'));
      }
    });
    req.on('error', reject);
  });
}

// Photo uploads arrive as the raw image bytes (the browser resizes them first).
function readImageBody(req) {
  return new Promise((resolve, reject) => {
    if (!(req.headers['content-type'] || '').startsWith('image/')) {
      reject(new HttpError(415, 'Please choose a photo'));
      return;
    }
    if (Number(req.headers['content-length']) > MAX_UPLOAD_BYTES) {
      reject(new HttpError(413, 'That photo is too big – please choose a smaller one'));
      return;
    }
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_UPLOAD_BYTES) {
        reject(new HttpError(413, 'That photo is too big – please choose a smaller one'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

async function serveStatic(req, res, pathname, rootDir = PUBLIC_DIR) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  const filePath = path.resolve(rootDir, `.${decoded}`);
  if (!filePath.startsWith(rootDir + path.sep)) return false;
  let stat;
  try {
    stat = await fsp.stat(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
  // Files are edited by hand (photos, products.json…), so browsers re-check each time
  // and get a quick "not modified" if nothing has changed.
  const lastModified = new Date(Math.floor(stat.mtimeMs / 1000) * 1000).toUTCString();
  const cacheHeaders = { 'Cache-Control': 'no-cache', 'Last-Modified': lastModified };
  const since = Date.parse(req.headers['if-modified-since'] || '');
  if (!Number.isNaN(since) && since >= Date.parse(lastModified)) {
    res.writeHead(304, { ...SECURITY_HEADERS, ...cacheHeaders });
    res.end();
    return true;
  }
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    ...cacheHeaders,
    'Content-Type': type,
    'Content-Length': stat.size,
  });
  if (req.method === 'HEAD') {
    res.end();
  } else {
    fs.createReadStream(filePath).pipe(res);
  }
  return true;
}

function sortMarkets(list) {
  return [...list].sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')));
}

// ---------------------------------------------------------------- api

async function handleApi(req, res, pathname) {
  const method = req.method;
  const idMatch = pathname.match(/^\/api\/(markets|enquiries)\/([\w-]{1,64})$/);

  if (pathname === '/api/session' && method === 'GET') {
    return sendJson(res, 200, { authenticated: isAuthed(req) });
  }

  if (pathname === '/api/login' && method === 'POST') {
    rateLimit(req, 'login', 10, 15 * 60 * 1000);
    const body = await readBody(req);
    if (!passwordMatches(body.password || '')) throw new HttpError(401, 'That password isn’t right');
    const token = crypto.randomBytes(32).toString('base64url');
    const maxAge = SESSION_DAYS * 24 * 60 * 60;
    sessions.set(token, Date.now() + maxAge * 1000);
    const cookie = [
      `${COOKIE_NAME}=${token}`,
      'HttpOnly',
      'SameSite=Strict',
      'Path=/',
      `Max-Age=${maxAge}`,
      isSecure(req) ? 'Secure' : '',
    ].filter(Boolean).join('; ');
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookie });
  }

  if (pathname === '/api/logout' && method === 'POST') {
    sessions.delete(parseCookies(req)[COOKIE_NAME]);
    return sendJson(res, 200, { ok: true }, {
      'Set-Cookie': `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
    });
  }

  // ---- markets
  if (pathname === '/api/markets' && method === 'GET') {
    return sendJson(res, 200, sortMarkets(await readJson('markets.json', [])));
  }

  if (pathname === '/api/markets' && method === 'POST') {
    requireAuth(req);
    const market = { id: crypto.randomUUID(), ...cleanMarket(await readBody(req)) };
    await updateJson('markets.json', [], (list) => ({ data: sortMarkets([...list, market]) }));
    return sendJson(res, 201, market);
  }

  if (idMatch && idMatch[1] === 'markets' && (method === 'PUT' || method === 'DELETE')) {
    requireAuth(req);
    const id = idMatch[2];
    const changes = method === 'PUT' ? cleanMarket(await readBody(req)) : null;
    const result = await updateJson('markets.json', [], (list) => {
      const index = list.findIndex((m) => m.id === id);
      if (index === -1) throw new HttpError(404, 'That market couldn’t be found – it may have been deleted');
      const copy = [...list];
      if (changes) copy[index] = { id, ...changes };
      else copy.splice(index, 1);
      return { data: sortMarkets(copy), result: changes ? copy[index] : { ok: true } };
    });
    return sendJson(res, 200, result);
  }

  // ---- enquiries
  if (pathname === '/api/enquiries' && method === 'POST') {
    const body = await readBody(req);
    // Hidden "website" field: real people leave it empty, spam bots tend to fill it in.
    if (body.website) return sendJson(res, 201, { ok: true });
    rateLimit(req, 'enquiry', 5, 60 * 60 * 1000);
    const enquiry = {
      id: crypto.randomUUID(),
      receivedAt: new Date().toISOString(),
      read: false,
      ...cleanEnquiry(body),
    };
    await updateJson('enquiries.json', [], (list) => ({ data: [enquiry, ...list] }));
    console.log(`New enquiry from ${enquiry.name} (${enquiry.type})`);
    return sendJson(res, 201, { ok: true });
  }

  if (pathname === '/api/enquiries' && method === 'GET') {
    requireAuth(req);
    return sendJson(res, 200, await readJson('enquiries.json', []));
  }

  if (idMatch && idMatch[1] === 'enquiries' && (method === 'PATCH' || method === 'DELETE')) {
    requireAuth(req);
    const id = idMatch[2];
    const body = method === 'PATCH' ? await readBody(req) : null;
    await updateJson('enquiries.json', [], (list) => {
      const index = list.findIndex((e) => e.id === id);
      if (index === -1) throw new HttpError(404, 'That message couldn’t be found');
      const copy = [...list];
      if (body) copy[index] = { ...copy[index], read: Boolean(body.read) };
      else copy.splice(index, 1);
      return { data: copy };
    });
    return sendJson(res, 200, { ok: true });
  }

  // ---- photo uploads (admin only)
  if (pathname === '/api/uploads' && method === 'POST') {
    requireAuth(req);
    rateLimit(req, 'upload', 100, 60 * 60 * 1000);
    const buf = await readImageBody(req);
    const ext = imageType(buf);
    if (!ext) throw new HttpError(415, 'Please choose a JPEG, PNG or WebP photo');
    const name = `${crypto.randomBytes(12).toString('hex')}.${ext}`;
    await fsp.mkdir(UPLOAD_DIR, { recursive: true });
    await fsp.writeFile(path.join(UPLOAD_DIR, name), buf);
    return sendJson(res, 201, { url: `/uploads/${name}` });
  }

  // ---- portfolio
  const pieceMatch = pathname.match(/^\/api\/portfolio\/([\w-]{1,64})(\/move)?$/);

  if (pathname === '/api/portfolio' && method === 'GET') {
    return sendJson(res, 200, await readPortfolio());
  }

  if (pathname === '/api/portfolio' && method === 'POST') {
    requireAuth(req);
    const piece = { id: crypto.randomUUID(), ...cleanPortfolio(await readBody(req)) };
    // New pieces go first so the latest work is at the top.
    await updateJson('portfolio.json', readPortfolio, (list) => ({ data: [piece, ...list] }));
    return sendJson(res, 201, piece);
  }

  if (pieceMatch && pieceMatch[2] && method === 'POST') {
    requireAuth(req);
    const { direction } = await readBody(req);
    const step = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
    if (!step) throw new HttpError(400, 'Direction must be up or down');
    await updateJson('portfolio.json', readPortfolio, (list) => {
      const index = list.findIndex((p) => p.id === pieceMatch[1]);
      if (index === -1) throw new HttpError(404, 'That piece couldn’t be found');
      const target = index + step;
      const copy = [...list];
      if (target >= 0 && target < copy.length) [copy[index], copy[target]] = [copy[target], copy[index]];
      return { data: copy };
    });
    return sendJson(res, 200, { ok: true });
  }

  if (pieceMatch && !pieceMatch[2] && (method === 'PUT' || method === 'DELETE')) {
    requireAuth(req);
    const id = pieceMatch[1];
    const changes = method === 'PUT' ? cleanPortfolio(await readBody(req)) : null;
    const { result, oldImage } = await updateJson('portfolio.json', readPortfolio, (list) => {
      const index = list.findIndex((p) => p.id === id);
      if (index === -1) throw new HttpError(404, 'That piece couldn’t be found – it may have been deleted');
      const copy = [...list];
      const previous = copy[index];
      if (changes) copy[index] = { id, ...changes };
      else copy.splice(index, 1);
      const replaced = !changes || changes.image !== previous.image;
      return { data: copy, result: { result: changes ? copy[index] : { ok: true }, oldImage: replaced ? previous.image : null } };
    });
    await removeUpload(oldImage); // tidy away a photo that's no longer used
    return sendJson(res, 200, result);
  }

  throw new HttpError(404, 'Not found');
}

// ---------------------------------------------------------------- router

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let pathname = url.pathname;
  if (pathname.length > 1 && pathname.endsWith('/')) pathname = pathname.slice(0, -1);

  try {
    if (pathname.startsWith('/api/')) {
      await handleApi(req, res, pathname);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed');

    const legacy = pathname.match(/^\/(index|shop|markets|portfolio|contact|admin)\.html$/);
    if (legacy) {
      send(res, 301, '', { Location: legacy[1] === 'index' ? '/' : `/${legacy[1]}` });
      return;
    }

    if (PAGES[pathname]) {
      const html = await renderView(PAGES[pathname]);
      send(res, 200, req.method === 'HEAD' ? '' : html, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      return;
    }

    if (pathname.startsWith('/uploads/')) {
      if (await serveStatic(req, res, pathname.slice('/uploads'.length), UPLOAD_DIR)) return;
    } else if (await serveStatic(req, res, pathname)) {
      return;
    }

    send(res, 404, await renderView('404'), { 'Content-Type': 'text/html; charset=utf-8' });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    if (status === 500) console.error(err);
    const message = status === 500 ? 'Something went wrong on our side – please try again' : err.message;
    if (res.headersSent) {
      res.end();
    } else if (pathname.startsWith('/api/')) {
      sendJson(res, status, { error: message });
    } else {
      send(res, status, escapeHtml(message), { 'Content-Type': 'text/plain; charset=utf-8' });
    }
  }
});

server.listen(PORT, () => {
  console.log(`Terrarium site running at http://localhost:${PORT}`);
  console.log(`Data is stored in ${DATA_DIR}`);
});
