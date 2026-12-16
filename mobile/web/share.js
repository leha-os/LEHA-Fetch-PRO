/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

navigator.serviceWorker.register('./sw.js');
const lang = navigator.language.startsWith('vi') ? 'vi' : 'en';
const messages = await (await fetch(lang + '.json')).json();
document.querySelector('#hint').textContent = messages.hint;
function render() {
  const open = document.querySelector('#open');
  open.hidden = true;
  document.querySelector('#url').textContent = '';
  try {
    const url = new URL(decodeURIComponent(location.hash.slice(1)));
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return;
    document.querySelector('#url').textContent = url.href;
    open.textContent = messages.open;
    open.href = url.href;
    open.hidden = false;
  } catch {}
}
addEventListener('hashchange', render);
render();
