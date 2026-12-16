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
  const apply = document.getElementById('apply');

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

  function save(enabled) {
    const settings = read(settingsKey) || new Map();
    const previous = read(backupKey);
    if (enabled) {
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
    if (!enabled) localStorage.removeItem(backupKey);
  }

  try {
    // The game opens immediately. Seed the preset only on the first visit.
    if (read(settingsKey) === null) save(true);
    const initial = Boolean(read(backupKey) && isActive(read(settingsKey)));
    checkbox.checked = initial;
    panel.hidden = false;
    checkbox.addEventListener('change', () => {
      apply.hidden = checkbox.checked === initial;
    });
    apply.addEventListener('click', () => {
      try {
        save(checkbox.checked);
        location.reload();
      } catch {
        document.getElementById('graphics-help').textContent = 'Couldn’t save graphics changes.';
      }
    });
  } catch {
    // If storage is unavailable or unreadable, still launch the game.
    panel.hidden = true;
  }
})();
