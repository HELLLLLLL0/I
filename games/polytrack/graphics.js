// PolyTrack 0.6.3 stores its options as [name, value] string pairs.
(() => {
  const settingsKey = 'polytrack_v5_prod_settings';
  const backupKey = 'gameHub.polytrack.previousGraphics';
  const preset = new Map([
    ['ScreenPixelDensity', 'false'], ['RenderScale', '0.75'],
    ['ShadowQuality', '0'], ['Antialiasing', 'false'],
    ['CloudsEnabled', 'false'], ['ParticlesEnabled', 'false']
  ]);
  const checkbox = document.getElementById('performance');
  const panel = document.getElementById('graphics');

  function read(key) {
    const value = localStorage.getItem(key);
    if (value === null) return null;
    const pairs = JSON.parse(value);
    if (!Array.isArray(pairs) || !pairs.every(pair => Array.isArray(pair) &&
        pair.length === 2 && pair.every(item => typeof item === 'string'))) {
      throw new Error('Unrecognized settings');
    }
    return new Map(pairs);
  }

  function isActive(settings) {
    return settings && [...preset].every(([key, value]) => settings.get(key) === value);
  }

  function refresh() {
    try {
      const settings = read(settingsKey);
      const previous = read(backupKey);
      checkbox.checked = settings === null || Boolean(previous && isActive(settings));
      panel.hidden = false;
    } catch {
      // Leave unreadable settings alone. The regular Play link still works.
      panel.hidden = true;
    }
  }
  refresh();
  window.addEventListener('pageshow', refresh);

  document.querySelector('.play').addEventListener('click', event => {
    if (panel.hidden || checkbox.disabled) return;
    try {
      const settings = read(settingsKey) || new Map();
      const previous = read(backupKey);
      if (checkbox.checked) {
        if (previous && isActive(settings)) return;
        const original = [...settings].filter(([key]) => preset.has(key));
        localStorage.setItem(backupKey, JSON.stringify(original));
        for (const [key, value] of preset) settings.set(key, value);
      } else if (previous && isActive(settings)) {
        // Keep changes to controls, sound, language and other options.
        for (const key of preset.keys()) {
          if (previous.has(key)) settings.set(key, previous.get(key));
          else settings.delete(key);
        }
      } else return;
      localStorage.setItem(settingsKey, JSON.stringify([...settings]));
      if (!checkbox.checked) localStorage.removeItem(backupKey);
    } catch {
      event.preventDefault();
      checkbox.disabled = true;
      document.getElementById('graphics-help').textContent =
        'Couldn’t save graphics changes. Press Play again to use your current settings.';
    }
  });
})();
