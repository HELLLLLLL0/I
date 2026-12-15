const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

const fullscreenCode = fs.readFileSync('games/snow-rider-3d/fullscreen.js', 'utf8');
const gameCode = fs.readFileSync('games/snow-rider-3d/game.js', 'utf8');
const origin = 'https://game-hub.example';

function events(target = {}) {
  const listeners = new Map();
  target.addEventListener = (type, handler) => {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(handler);
  };
  target.dispatch = async (type, event = {}) => {
    await Promise.all((listeners.get(type) || []).map(handler => handler(event)));
  };
  return target;
}

function element() {
  const classes = new Set();
  return events({
    attributes: {},
    focusCount: 0,
    classList: {
      toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    setAttribute(name, value) { this.attributes[name] = value; },
    focus() { this.focusCount++; }
  });
}

function fullscreenFixture(mode = 'unsupported') {
  const elements = Object.fromEntries([
    'game-stage', 'game', 'fullscreen', 'exit-fullscreen', 'fullscreen-status'
  ].map(id => [id, element()]));
  const stage = elements['game-stage'];
  const child = { focusCount: 0, focus() { this.focusCount++; } };
  elements.game.contentWindow = child;
  const scrollCalls = [];
  const window = events({ scrollY: 137, scrollTo: (...args) => scrollCalls.push(args) });
  const document = events({
    body: element(),
    fullscreenEnabled: mode !== 'disabled',
    fullscreenElement: null,
    getElementById: id => elements[id]
  });
  let nativeRequests = 0;
  if (mode !== 'unsupported') {
    stage.requestFullscreen = async () => {
      nativeRequests++;
      if (mode === 'rejected') throw new Error('Fullscreen denied by host');
      document.fullscreenElement = stage;
      await document.dispatch('fullscreenchange');
    };
  }
  document.exitFullscreen = async () => {
    document.fullscreenElement = null;
    await document.dispatch('fullscreenchange');
  };
  vm.runInNewContext(fullscreenCode, { window, document, location: { origin } });
  return {
    elements, stage, child, window, document, scrollCalls,
    nativeRequests: () => nativeRequests,
    enter: () => elements.fullscreen.dispatch('click'),
    expanded: () => stage.classList.contains('is-expanded')
  };
}

test('unsupported and disabled fullscreen still expand the game and provide an exit', async t => {
  for (const mode of ['unsupported', 'disabled']) {
    await t.test(mode, async () => {
      const f = fullscreenFixture(mode);
      await f.enter();
      assert.equal(f.expanded(), true);
      assert.equal(f.document.body.classList.contains('game-expanded'), true);
      assert.equal(f.elements.fullscreen.attributes['aria-expanded'], 'true');
      assert.equal(f.child.focusCount, 1);
      assert.equal(f.nativeRequests(), 0);
      await f.elements['exit-fullscreen'].dispatch('click');
      assert.equal(f.expanded(), false);
      assert.equal(f.document.body.classList.contains('game-expanded'), false);
      assert.equal(f.elements.fullscreen.attributes['aria-expanded'], 'false');
      assert.equal(f.elements.fullscreen.focusCount, 1);
      assert.deepEqual(f.scrollCalls, [[0, 137]]);
    });
  }
});

test('a rejected native request preserves the full-window layout and Escape exits it', async () => {
  const f = fullscreenFixture('rejected');
  await f.enter();
  assert.equal(f.nativeRequests(), 1);
  assert.equal(f.expanded(), true);
  assert.equal(f.document.fullscreenElement, null);
  await f.window.dispatch('keydown', { key: 'Escape' });
  // The keyboard handler delegates to an async exit function.
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.expanded(), false);
});

test('native fullscreen exit restores the normal page and permits another entry', async () => {
  const f = fullscreenFixture('native');
  await f.enter();
  assert.equal(f.document.fullscreenElement, f.stage);
  assert.equal(f.expanded(), true);
  // Simulate the browser leaving fullscreen through its own Escape handling.
  f.document.fullscreenElement = null;
  await f.document.dispatch('fullscreenchange');
  assert.equal(f.expanded(), false);
  assert.equal(f.elements.fullscreen.attributes['aria-expanded'], 'false');
  await f.enter();
  assert.equal(f.nativeRequests(), 2);
  await f.elements['exit-fullscreen'].dispatch('click');
  assert.equal(f.document.fullscreenElement, null);
  assert.equal(f.expanded(), false);
});

test('only the game iframe at the current origin can request fullscreen exit', async () => {
  const f = fullscreenFixture();
  await f.enter();
  const data = { type: 'snow-rider-exit-fullscreen' };
  for (const event of [
    { origin: 'https://unrelated.example', source: f.child, data },
    { origin, source: {}, data },
    { origin, source: f.child, data: { type: 'unrelated-message' } }
  ]) {
    await f.window.dispatch('message', event);
    assert.equal(f.expanded(), true);
  }
  await f.window.dispatch('message', { origin, source: f.child, data });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.expanded(), false);
});

function gameFixture() {
  const elements = Object.fromEntries(['loading', 'progress', 'status', 'retry'].map(id => [id, element()]));
  const canvas = Object.assign(element(), { width: 300, height: 150, clientWidth: 1280, clientHeight: 689 });
  const animationFrames = [];
  const resizeCalls = [];
  const messages = [];
  const window = events({ parent: { postMessage: (...args) => messages.push(args) } });
  let loader;
  let options;
  const document = {
    documentElement: { clientWidth: 1280, clientHeight: 689 },
    getElementById: id => elements[id],
    querySelector: selector => selector === 'canvas' ? canvas : null,
    createElement: () => ({}),
    head: { appendChild: script => { loader = script; } }
  };
  const UnityLoader = {
    instantiate(container, configuration, suppliedOptions) {
      options = suppliedOptions;
      return {
        SendMessage() {},
        Module: {
          canvas,
          setCanvasSize(width, height) {
            resizeCalls.push([width, height]);
            canvas.width = width;
            canvas.height = height;
          }
        }
      };
    }
  };
  vm.runInNewContext(gameCode, {
    window, document, UnityLoader, console,
    location: { origin, reload() {} },
    requestAnimationFrame: callback => animationFrames.push(callback)
  });
  return {
    window, document, canvas, resizeCalls, messages, elements,
    start() { loader.onload(); options.Module.onRuntimeInitialized(); },
    flushFrames() { while (animationFrames.length) animationFrames.shift()(); }
  };
}

test('Unity drawing buffer tracks the viewport through fullscreen entry and exit', async () => {
  const f = gameFixture();
  await f.window.dispatch('resize');
  f.flushFrames(); // Resizing before Unity loads must be safe.
  assert.deepEqual(f.resizeCalls, []);
  f.start();
  assert.equal(f.elements.loading.hidden, true);
  assert.deepEqual(f.resizeCalls, [[1280, 689]]);
  for (const height of [800, 689]) {
    f.canvas.clientHeight = height;
    await f.window.dispatch('resize');
    f.flushFrames();
    assert.equal(f.canvas.width, 1280);
    assert.equal(f.canvas.height, height);
  }
  assert.deepEqual(f.resizeCalls, [[1280, 689], [1280, 800], [1280, 689]]);
  await f.window.dispatch('resize');
  f.flushFrames();
  assert.equal(f.resizeCalls.length, 3, 'unchanged dimensions must not reset the canvas');
  f.canvas.clientHeight = 0;
  await f.window.dispatch('resize');
  f.flushFrames();
  assert.equal(f.canvas.height, 689, 'a transient zero-size viewport must not erase the buffer');
});

test('Escape inside the game asks its parent to exit while game arrows keep their normal handling', async () => {
  const f = gameFixture();
  let prevented = 0;
  await f.window.dispatch('keydown', { key: 'Escape', code: 'Escape', preventDefault() { prevented++; } });
  assert.equal(f.messages.length, 1);
  assert.equal(f.messages[0][0].type, 'snow-rider-exit-fullscreen');
  assert.equal(f.messages[0][1], origin);
  assert.equal(prevented, 0);
  await f.window.dispatch('keydown', { key: 'ArrowUp', code: 'ArrowUp', preventDefault() { prevented++; } });
  assert.equal(prevented, 1);
  assert.equal(f.messages.length, 1);
});
