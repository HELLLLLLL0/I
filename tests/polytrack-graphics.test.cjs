const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const code = fs.readFileSync('games/polytrack/graphics.js', 'utf8');
const key = 'polytrack_v5_prod_settings';

function launcher(storage) {
  const events = {};
  const control = () => ({ addEventListener(type, fn) { events[type] = fn; } });
  const controls = { graphics: { hidden: true }, performance: control(), apply: control(), 'graphics-help': {} };
  let restarted = false;
  vm.runInNewContext(code, {
    document: { getElementById: id => controls[id] },
    location: { reload: () => { restarted = true; } },
    localStorage: {
      getItem: k => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: k => storage.delete(k)
    }
  });
  return { ...controls, change(enabled) {
    controls.performance.checked = enabled;
    events.change();
    assert.equal(restarted, false, 'toggling alone should not interrupt a race');
    assert.equal(controls.apply.hidden, false);
    events.click();
    assert.equal(restarted, true);
  } };
}

test('opting back out restores the original graphics without undoing new sound settings', () => {
  const storage = new Map([[key, JSON.stringify([['RenderScale', '1'], ['MasterVolume', '0.9']])]]);
  let page = launcher(storage);
  assert.equal(page.performance.checked, false);
  page.change(true);
  const inGame = new Map(JSON.parse(storage.get(key)));
  assert.equal(inGame.get('RenderScale'), '0.75');
  assert.equal(inGame.get('ScreenPixelDensity'), 'false');
  assert.equal(inGame.get('MasterVolume'), '0.9');
  inGame.set('MasterVolume', '0.2');
  storage.set(key, JSON.stringify([...inGame]));
  page = launcher(storage);
  assert.equal(page.performance.checked, true);
  page.change(false);
  assert.deepEqual(new Map(JSON.parse(storage.get(key))), new Map([['RenderScale', '1'], ['MasterVolume', '0.2']]));
});

test('a new player gets lighter graphics and later in-game edits are respected', () => {
  const storage = new Map();
  const first = launcher(storage);
  assert.equal(first.performance.checked, true);
  const inGame = new Map(JSON.parse(storage.get(key)));
  inGame.set('ShadowQuality', '3');
  storage.set(key, JSON.stringify([...inGame]));
  const next = launcher(storage);
  assert.equal(next.performance.checked, false);
  assert.deepEqual(new Map(JSON.parse(storage.get(key))), inGame);
});

test('unexpected saved data is left intact and the graphics toggle is hidden', () => {
  const storage = new Map([[key, 'unrecognized']]);
  const page = launcher(storage);
  assert.equal(page.graphics.hidden, true);
  assert.equal(storage.get(key), 'unrecognized');
});
