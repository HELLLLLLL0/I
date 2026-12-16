import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { renderLogin } from './login-page.mjs';

const scrypt = promisify(scryptCallback);
const COOKIE = 'game_hub_session';
const SESSION_SECONDS = 8 * 60 * 60;
const MAX_BODY_BYTES = 4096;

export const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'CDN-Cache-Control': 'no-store',
  'Vercel-CDN-Cache-Control': 'no-store',
};

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64);
  return `scrypt:${salt}:${hash.toString('hex')}`;
}

function safeNext(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\x00-\x20]/.test(value)) return '/';
  const url = new URL(value, 'https://game-hub.invalid');
  if (url.origin !== 'https://game-hub.invalid' || url.pathname.startsWith('//') || /^\/(login|logout)\/?$/.test(url.pathname)) return '/';
  return url.pathname + url.search;
}

function equal(a, b) {
  const first = Buffer.from(a);
  const second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
}

function html(options, status = 200, headers = {}) {
  return new Response(renderLogin(options), {
    status,
    headers: {
      ...privateHeaders,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      ...headers,
    },
  });
}

function redirect(location, headers = {}) {
  return new Response(null, { status: 303, headers: { ...privateHeaders, Location: location, ...headers } });
}

async function readForm(request) {
  if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return null;
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}

// One gate handles every URL, including direct links to game data and scripts.
// Attempts are throttled per warm server instance; the map is not a shared store.
export function createPasswordGate({ env = process.env, now = Date.now } = {}) {
  const attempts = new Map();
  function signature(payload) {
    return createHmac('sha256', env.SITE_SESSION_SECRET).update(`${env.SITE_PASSWORD_HASH}:${payload}`).digest('base64url');
  }
  function hasSession(request) {
    const token = request.headers.get('cookie')?.split(';').map(item => item.trim()).find(item => item.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    if (!token || token.length > 256) return false;
    const [expires, nonce, mac, extra] = token.split('.');
    if (extra !== undefined || !/^\d{10,13}$/.test(expires) || !/^[a-f0-9]{32}$/.test(nonce) || !/^[\w-]{43}$/.test(mac)) return false;
    const seconds = Math.floor(now() / 1000);
    return Number(expires) > seconds && Number(expires) <= seconds + SESSION_SECONDS && equal(mac, signature(`${expires}.${nonce}`));
  }
  function cookie(request, token, seconds) {
    return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;
  }
  return async function protect(request) {
    if (!/^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(env.SITE_PASSWORD_HASH || '') || (env.SITE_SESSION_SECRET || '').length < 32) {
      return html({ unavailable: true }, 503);
    }
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';
    const nextPath = safeNext(url.searchParams.get('next'));
    const authenticated = hasSession(request);
    if (path === '/login' || path === '/logout') {
      if (request.method === 'POST') {
        if (request.headers.get('origin') !== url.origin || request.headers.get('sec-fetch-site') === 'cross-site') {
          return html({ error: 'Please open this website and try again.' }, 403);
        }
        if (path === '/logout') return redirect('/login', { 'Set-Cookie': cookie(request, '', 0) });
        // Vercel overwrites this header with the connecting client address.
        const address = request.headers.get('x-vercel-forwarded-for') || 'local';
        const timestamp = now();
        for (const [key, attempt] of attempts) if (attempt.until <= timestamp) attempts.delete(key);
        if (attempts.size >= 10000 && !attempts.has(address)) return html({ error: 'Too many attempts. Try again in a minute.' }, 429, { 'Retry-After': '60' });
        const attempt = attempts.get(address) || { count: 0, until: timestamp + 60000 };
        if (attempt.count >= 5) return html({ next: nextPath, error: 'Too many attempts. Try again in a minute.' }, 429, { 'Retry-After': String(Math.ceil((attempt.until - timestamp) / 1000)) });
        attempt.count++;
        attempts.set(address, attempt);
        let form;
        try { form = await readForm(request); } catch { form = null; }
        const destination = safeNext(form?.get('next'));
        const password = form?.get('password');
        if (!password || Buffer.byteLength(password) > 256) return html({ next: destination, error: 'Enter a valid password.' }, 400);
        const [, salt, expected] = env.SITE_PASSWORD_HASH.split(':');
        const actual = await scrypt(password, salt, 64);
        if (!equal(actual, Buffer.from(expected, 'hex'))) return html({ next: destination, error: 'Incorrect password. Try again.' }, 401);
        attempts.delete(address);
        const payload = `${Math.floor(now() / 1000) + SESSION_SECONDS}.${randomBytes(16).toString('hex')}`;
        return redirect(destination, { 'Set-Cookie': cookie(request, `${payload}.${signature(payload)}`, SESSION_SECONDS) });
      }
      if (path === '/login' && (request.method === 'GET' || request.method === 'HEAD')) {
        return authenticated ? redirect(nextPath) : html({ next: nextPath });
      }
      return new Response('Method not allowed', { status: 405, headers: { ...privateHeaders, Allow: path === '/login' ? 'GET, HEAD, POST' : 'POST' } });
    }
    if (!authenticated) return redirect(`/login?next=${encodeURIComponent(safeNext(url.pathname + url.search))}`);
    return null;
  };
}
