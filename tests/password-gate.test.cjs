const { test } = require('node:test');
const assert = require('node:assert/strict');

const origin = 'https://game.example';
const testPassword = 'test-only-pass';
const auth = import('../server/auth.mjs');
const hash = auth.then(({ hashPassword }) => hashPassword(testPassword));

async function fixture() {
  const { createPasswordGate } = await auth;
  const env = {
    SITE_PASSWORD_HASH: await hash,
    SITE_SESSION_SECRET: 'test-only-signing-key-32-characters-long',
  };
  let time = Date.UTC(2026, 0, 1);
  return {
    gate: createPasswordGate({ env, now: () => time }),
    env,
    advance: milliseconds => { time += milliseconds; },
  };
}

function request(path = '/', { cookie, ...options } = {}) {
  const headers = new Headers(options.headers);
  if (cookie) headers.set('cookie', cookie);
  return new Request(origin + path, { ...options, headers });
}

function login(password = testPassword, next = '/', options = {}) {
  return request('/login', {
    method: 'POST',
    body: new URLSearchParams({ password, next }),
    ...options,
    headers: { origin, ...options.headers },
  });
}

async function signIn(gate, next = '/') {
  const response = await gate(login(testPassword, next));
  assert.equal(response.status, 303);
  return { response, cookie: response.headers.get('set-cookie').split(';')[0] };
}

test('unauthenticated homepage, game pages, and binary files all require login', async () => {
  const { gate } = await fixture();
  for (const path of ['/', '/index.html', '/app.js', '/games.json', '/games/snow-rider-3d/', '/games/snow-rider-3d/Build/game.wasm?version=2']) {
    for (const method of ['GET', 'HEAD']) {
      const response = await gate(request(path, { method, headers: { range: 'bytes=0-15' } }));
      assert.equal(response.status, 303, `${method} ${path}`);
      assert.equal(response.headers.get('location'), `/login?next=${encodeURIComponent(path)}`);
      assert.match(response.headers.get('cache-control'), /no-store/);
    }
  }
});

test('login form is private, wrong passwords are rejected, and correct passwords unlock all routes', async () => {
  const { gate, env } = await fixture();
  const form = await gate(request('/login?next=%2Fgames%2Fsnow-rider-3d%2F'));
  assert.equal(form.status, 200);
  assert.match(form.headers.get('cache-control'), /no-store/);
  assert.match(form.headers.get('content-security-policy'), /form-action 'self'/);
  const html = await form.text();
  assert.match(html, /type="password"/);
  for (const secret of [testPassword, env.SITE_PASSWORD_HASH, env.SITE_SESSION_SECRET]) assert.equal(html.includes(secret), false);

  const rejected = await gate(login('wrong-password', '/games/snow-rider-3d/'));
  assert.equal(rejected.status, 401);
  assert.equal(rejected.headers.has('set-cookie'), false);
  assert.match(await rejected.text(), /Incorrect password/);

  const { response, cookie } = await signIn(gate, '/games/snow-rider-3d/?from=home');
  assert.equal(response.headers.get('location'), '/games/snow-rider-3d/?from=home');
  const attributes = response.headers.get('set-cookie');
  for (const attribute of ['Path=/', 'HttpOnly', 'SameSite=Lax', 'Secure', 'Max-Age=28800']) assert.ok(attributes.includes(attribute), attribute);
  for (const path of ['/', '/games.json', '/games/snow-rider-3d/Build/game.wasm']) {
    assert.equal(await gate(request(path, { cookie })), null);
  }
  const returnVisit = await gate(request('/login?next=%2Fgames.json', { cookie }));
  assert.equal(returnVisit.status, 303);
  assert.equal(returnVisit.headers.get('location'), '/games.json');
});

test('tampered, forged, malformed, and expired sessions do not unlock the site', async () => {
  const { gate, advance } = await fixture();
  const { cookie } = await signIn(gate);
  const value = cookie.slice(cookie.indexOf('=') + 1);
  const [expires, nonce, mac] = value.split('.');
  const invalid = [
    '',
    'true',
    value + '.extra',
    'a'.repeat(300),
    `${expires}.${nonce}.${mac[0] === 'A' ? 'B' : 'A'}${mac.slice(1)}`,
    `${Number(expires) + 1}.${nonce}.${mac}`,
    `${expires}.${'0'.repeat(32)}.${'A'.repeat(43)}`,
  ];
  for (const token of invalid) {
    const denied = await gate(request('/games.json', { cookie: `game_hub_session=${token}` }));
    assert.equal(denied.status, 303, token);
  }
  advance(8 * 60 * 60 * 1000);
  assert.equal((await gate(request('/', { cookie }))).status, 303);
});

test('changing either server secret invalidates existing sessions', async () => {
  const { hashPassword } = await auth;
  for (const field of ['SITE_PASSWORD_HASH', 'SITE_SESSION_SECRET']) {
    const { gate, env } = await fixture();
    const { cookie } = await signIn(gate);
    env[field] = field === 'SITE_PASSWORD_HASH'
      ? await hashPassword('different-test-password')
      : 'different-test-signing-key-32-characters-long';
    assert.equal((await gate(request('/', { cookie }))).status, 303);
  }
});

test('cross-origin and missing-origin login or logout submissions are rejected', async () => {
  const { gate } = await fixture();
  for (const path of ['/login', '/logout']) {
    for (const headers of [{}, { origin: 'https://other.example' }, { origin, 'sec-fetch-site': 'cross-site' }]) {
      const response = await gate(request(path, { method: 'POST', headers, body: new URLSearchParams({ password: testPassword }) }));
      assert.equal(response.status, 403);
      assert.equal(response.headers.has('set-cookie'), false);
    }
  }
});

test('login destinations cannot leave the site or loop through authentication routes', async () => {
  const { gate } = await fixture();
  for (const destination of ['https://other.example/', '//other.example/', '/\\other.example/', '/login', '/logout?next=/secret', '/games/../login', '/\n/other.example/', '/a/..//other.example', '/.//other.example', '/%2e//other.example']) {
    const { response } = await signIn(gate, destination);
    assert.equal(response.headers.get('location'), '/', destination);
  }
  const form = await gate(request('/login?next=%2F%22%3E%3Cscript%3E'));
  assert.equal((await form.text()).includes('<script>'), false);
});

test('logout clears the browser cookie and requires a same-origin POST', async () => {
  const { gate } = await fixture();
  const { cookie } = await signIn(gate);
  const response = await gate(request('/logout', { method: 'POST', headers: { origin }, cookie }));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/login');
  assert.match(response.headers.get('set-cookie'), /^game_hub_session=;.*Max-Age=0/);
  assert.equal((await gate(request('/logout', { cookie }))).status, 405);
  assert.equal((await gate(request('/'))).status, 303);
});

test('absent or malformed server configuration fails closed for every path', async () => {
  const { createPasswordGate } = await auth;
  for (const env of [{}, { SITE_PASSWORD_HASH: await hash }, { SITE_PASSWORD_HASH: 'bad', SITE_SESSION_SECRET: 'a'.repeat(32) }, { SITE_PASSWORD_HASH: await hash, SITE_SESSION_SECRET: 'short' }]) {
    const gate = createPasswordGate({ env });
    for (const path of ['/', '/login', '/games/snow-rider-3d/game.js']) {
      const response = await gate(request(path));
      assert.equal(response.status, 503);
      const html = await response.text();
      assert.match(html, /temporarily unavailable/);
      assert.equal(html.includes('<form'), false);
    }
  }
});

test('repeated failed logins are throttled, recover after a minute, and isolate client addresses', async () => {
  const { gate, advance } = await fixture();
  const client = { headers: { 'x-vercel-forwarded-for': '192.0.2.10' } };
  for (let i = 0; i < 5; i++) assert.equal((await gate(login('wrong', '/', client))).status, 401);
  const limited = await gate(login(testPassword, '/', client));
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
  assert.equal(limited.headers.has('set-cookie'), false);
  assert.equal((await gate(login(testPassword, '/', { headers: { 'x-vercel-forwarded-for': '192.0.2.11' } }))).status, 303);
  advance(60000);
  assert.equal((await gate(login(testPassword, '/', client))).status, 303);
});

test('oversized and unsupported request bodies cannot authenticate', async () => {
  for (const options of [
    { body: `password=${testPassword}&padding=${'a'.repeat(4096)}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } },
    { body: new URLSearchParams({ password: 'a'.repeat(257) }) },
    { body: JSON.stringify({ password: testPassword }), headers: { 'content-type': 'application/json' } },
    { body: new URLSearchParams({ password: testPassword }), headers: { 'content-length': '99999' } },
  ]) {
    const { gate } = await fixture();
    const response = await gate(login(testPassword, '/', options));
    assert.equal(response.status, 400);
    assert.equal(response.headers.has('set-cookie'), false);
  }
});
