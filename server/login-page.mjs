function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

export function renderLogin({ next = '/', error = '', unavailable = false } = {}) {
  const errorMessage = error
    ? `<p class="notice error" id="login-error" role="alert">${escapeHtml(error)}</p>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <meta name="color-scheme" content="dark">
  <title>Game Hub</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 24px; background: #14081f; color: #fff; font-family: Arial, sans-serif; }
    main { width: 100%; max-width: 420px; padding: 32px; border: 2px solid #32184a; border-radius: 24px; background: #241133; box-shadow: 0 16px 56px #0004; }
    .eyebrow { margin: 0 0 12px; color: #d5a8ff; font-size: .75rem; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
    h1 { margin: 0; font-size: 2rem; line-height: 1.2; }
    .intro { margin: 12px 0 28px; color: #d4c5e1; line-height: 1.6; }
    label { display: block; margin-bottom: 10px; font-weight: 700; }
    input { width: 100%; min-height: 48px; padding: 12px 14px; border: 2px solid #705087; border-radius: 12px; background: #14081f; color: #fff; font: inherit; }
    input[aria-invalid="true"] { border-color: #ff9fab; }
    input:focus-visible, button:focus-visible { outline: 3px solid #d5a8ff; outline-offset: 4px; }
    button { width: 100%; min-height: 48px; margin-top: 20px; padding: 12px 18px; border: 0; border-radius: 12px; background: #8c00ff; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
    button:hover { background: #a833ff; }
    .notice { margin: 0 0 22px; padding: 14px; border-radius: 12px; color: #e7dbee; background: #14081f; line-height: 1.5; overflow-wrap: anywhere; }
    .error { border: 1px solid #bb6575; color: #ffd0d7; }
    @media (max-width: 420px) { body { padding: 16px; } main { padding: 24px; } }
  </style>
</head>
<body>
  <main aria-labelledby="page-title">
    <p class="eyebrow">Welcome back</p>
    <h1 id="page-title">Game Hub</h1>
    <p class="intro" id="login-help">Enter the password to unlock the games.</p>
    ${errorMessage}
    ${unavailable ? '<p class="notice" role="status">Game Hub is temporarily unavailable. Please try again soon.</p>' : `<form action="/login" method="post">
      <input type="hidden" name="next" value="${escapeHtml(next)}">
      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required maxlength="256" autofocus aria-describedby="login-help${error ? ' login-error' : ''}"${error ? ' aria-invalid="true"' : ''}>
      <button type="submit">Unlock</button>
    </form>`}
  </main>
</body>
</html>`;
}
