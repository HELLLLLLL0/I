const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const code = fs.readFileSync('games/polytrack/graphics.js', 'utf8');
const key = 'polytrack_v5_prod_settings';

function launcher(storage) {
  const controls = { graphics: { hidden: true }, performance: {}, 'graphics-help': {} };
  let launch;
  vm.runInNewContext(code, {
    document: {
      getElementById: id => controls[id],
      querySelector: () => ({ addEventListener: (_, fn) => { launch = fn; } })
    },
    window: { addEventListener() {} },
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: k => storage.delete(k)
    }
  });
  return { ...controls, launch };
}

test('opting back out restores the original graphics without undoing new sound settings', () => {
  const storage = new Map([[key, JSON.stringify([['RenderScale', '1'], ['MasterVolume', '0.9']])]]);
  let page = launcher(storage);
  assert.equal(page.performance.checked, false);
  page.performance.checked = true;
  page.launch();
  const inGame = new Map(JSON.parse(storage.get(key)));
  assert.equal(inGame.get('RenderScale'), '0.75');
  assert.equal(inGame.get('ScreenPixelDensity'), 'false');
  assert.equal(inGame.get('MasterVolume'), '0.9');
  inGame.set('MasterVolume', '0.2');
  storage.set(key, JSON.stringify([...inGame]));
  page = launcher(storage);
  assert.equal(page.performance.checked, true);
  page.performance.checked = false;
  page.launch();
  assert.deepEqual(new Map(JSON.parse(storage.get(key))), new Map([['RenderScale', '1'], ['MasterVolume', '0.2']]));
});

test('a new player gets lighter graphics and later in-game edits are respected', () => {
  const storage = new Map();
  const first = launcher(storage);
  assert.equal(first.performance.checked, true);
  first.launch();
  const inGame = new Map(JSON.parse(storage.get(key)));
  inGame.set('ShadowQuality', '3');
  storage.set(key, JSON.stringify([...inGame]));
  const next = launcher(storage);
  assert.equal(next.performance.checked, false);
  next.launch();
  assert.deepEqual(new Map(JSON.parse(storage.get(key))), inGame);
});

test('unexpected saved data is left intact and the normal play link still works', () => {
  const storage = new Map([[key, 'unrecognized']]);
  const page = launcher(storage);
  assert.equal(page.graphics.hidden, true);
  page.launch();
  assert.equal(storage.get(key), 'unrecognized');
});
