/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { playerAction } from './playerAction.js';
import { api, $, t, node } from './ui.js';
const chosen = new Set();
const options = new Map();
let available = [],
  pending = false;
function update() {
  $('bulk').hidden = !available.length;
  const count = available.filter((x) => chosen.has(x.url)).length;
  $('allItems').checked = count > 0 && count === available.length;
  $('allItems').indeterminate = count > 0 && count < available.length;
  $('allItems').disabled = pending || !available.length;
  $('selected').disabled = pending || !count;
  $('selected').textContent = t('selected') + ' (' + count + ')';
  $('downloadAll').disabled = pending || !available.length;
  $('downloadAll').textContent = t('downloadAll') + ' (' + available.length + ')';
}
function select(url, value) {
  if (value) chosen.add(url);
  else chosen.delete(url);
}
$('allItems').onchange = (e) => {
  for (const item of available) select(item.url, e.target.checked);
  for (const box of document.querySelectorAll('.pick')) box.checked = e.target.checked;
  update();
};
export function setScope(rows) {
  available = rows.filter((x) => x.fileBlob || /^https?:/.test(x.url));
  update();
}
export function attachChoice(item, card, quality, audio) {
  if (!item.fileBlob && !/^https?:/.test(item.url)) return;
  const box = node('input', null, 'pick');
  box.type = 'checkbox';
  box.checked = chosen.has(item.url);
  box.setAttribute('aria-label', item.display);
  box.onchange = () => {
    select(item.url, box.checked);
    update();
  };
  card.prepend(box);
  card.classList.add('selectable');
  const old = options.get(item.url);
  if (old) {
    quality.value = String(old.quality);
    audio.value = old.audioUrl;
  }
  audio.onchange = quality.onchange = () =>
    options.set(item.url, { quality: Number(quality.value), audioUrl: audio.value });
}
export function connectBulk(id) {
  async function submit(all) {
    if (pending) return;
    const items = available
      .filter((item) => all || chosen.has(item.url))
      .map((item) => {
        const { thumbnail, ...data } = item;
        return { ...data, ...options.get(item.url) };
      });
    if (!items.length) return;
    pending = true;
    update();
    try {
      const local = items.filter((x) => x.fileBlob);
      const result = await api.runtime.sendMessage({
        type: 'batch',
        id,
        items: items.filter((x) => !x.fileBlob),
      });
      for (const item of local)
        if ((await playerAction(id, item, 'file')) === 'sent') result.count++;
      if (!Number.isInteger(result?.count)) throw Error('failure');
      $('notice').textContent = t('added') + ' · ' + result.count;
      for (const item of items) chosen.delete(item.url);
      for (const box of document.querySelectorAll('.pick')) box.checked = false;
    } catch {
      $('notice').textContent = t('failure');
    } finally {
      pending = false;
      update();
    }
  }
  $('selected').onclick = () => submit(false);
  $('downloadAll').onclick = () => submit(true);
}
