/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { api, $, t, button, node, mb } from './ui.js';
import { catalog, isPartial, fullSource } from './catalog.js';
import { connectQueue, queueView, track, resetCards } from './queue.js';
import { thumbnail, releasePreviews } from './preview.js';
import { connectBulk, setScope, attachChoice } from './bulk.js';
import { linkPlayers } from './mediaIndex.js';
import { playerAction } from './playerAction.js';
import { rank } from './sniffer.js';
const id =
  Number(new URLSearchParams(location.search).get('tab')) ||
  (await api.tabs.query({ active: true, currentWindow: true }))[0].id;
let expanded = false,
  items = [],
  filter = 'all';
async function add(item) {
  const result = await api.runtime.sendMessage({ type: 'add', id, item });
  if (result?.error) throw Error('download');
}
connectBulk(id);
await connectQueue();
$('manager').onclick = () => queueView($('queue').hidden);
$('url').placeholder = t('direct');
$('search').placeholder = t('search');
$('direct').onsubmit = (e) => {
  e.preventDefault();
  add({ url: $('url').value })
    .then(() => queueView(true))
    .catch(() => ($('notice').textContent = t('failure')));
};
let scanning = false;
let limit = 5;
function probeMedia(item) {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const done = () => {
      if (video.videoHeight) {
        item.height = video.videoHeight;
        item.duration = video.duration;
        item.verified = true;
      }
      item.checked = true;
      clearTimeout(timer);
      video.onloadedmetadata = video.onerror = null;
      video.removeAttribute('src');
      video.load();
      resolve();
    };
    const timer = setTimeout(done, 7000);
    video.preload = 'metadata';
    video.onloadedmetadata = video.onerror = done;
    video.src = fullSource(item.url);
  });
}
async function checkQuality(rows, control) {
  control.disabled = true;
  control.textContent = t('checking');
  const targets = rows.map((row) => items.find((x) => x.url === row.url)).filter(Boolean);
  async function worker() {
    while (targets.length) await probeMedia(targets.shift());
  }
  await Promise.all([worker(), worker()]);
  render();
}
function render() {
  const list = $('items');
  releasePreviews();
  list.replaceChildren();
  resetCards();
  const query = $('search').value.toLowerCase();
  const rows = catalog(items, t, expanded);
  const visible = rows.filter(
    (x) =>
      (filter === 'all' || filter === x.kind) &&
      [x.display, x.title, x.artist, x.name, x.url].join(' ').toLowerCase().includes(query),
  );
  setScope(visible);
  $('filters').firstElementChild.textContent = t('all') + ' · ' + rows.length;
  const unknown = visible
    .filter(
      (x) =>
        x.kind === 'video' &&
        !x.checked &&
        !x.height &&
        /^https?:/.test(x.url) &&
        ['mp4', 'mov', 'webm', 'm4v', ''].includes(x.ext),
    )
    .slice(0, 5);
  if (unknown.length) {
    const control = button('probe', () => checkQuality(unknown, control), 'probe');
    list.append(control);
  }
  if (!visible.length) list.append(node('p', t('empty')));
  for (const item of visible.slice(0, limit)) {
    const card = node('article'),
      row = node('div', null, 'row');
    const link = node('strong', item.display);
    link.title = item.display;
    row.append(link);
    const adaptive = ['m3u8', 'mpd'].includes(item.ext);
    const select = node('select');
    if (adaptive) {
      select.title = t('bestHint');
      select.setAttribute('aria-label', t('quality'));
      for (const n of [0, 2160, 1440, 1080, 720, 480, 360])
        select.add(new Option(n === 2160 ? '4K' : n === 1440 ? '2K' : n ? n + 'p' : t('best'), n));
      row.append(select);
    }
    const audio = node('select');
    if (!adaptive && item.kind === 'video' && !item.url.startsWith('blob:')) {
      const tracks = rows
        .filter((track) => track.kind === 'music' && track.url.startsWith('http'))
        .sort((a, b) => rank(b) - rank(a));
      if (item.audioUrl && !tracks.some((x) => x.url === item.audioUrl))
        tracks.unshift({ url: item.audioUrl, display: t('paired') });
      if (tracks.length) {
        audio.setAttribute('aria-label', t('audio'));
        audio.title = t('audio');
        audio.add(new Option(t('original'), ''));
        for (const track of tracks) audio.add(new Option(track.display, track.url));
        if (item.audioUrl) {
          audio.value = item.audioUrl;
          audio.selectedOptions[0].textContent = t('paired');
        }
        row.append(audio);
      }
    }
    const streamOnly = item.kind === 'video' && item.url.startsWith('blob:');
    if (!streamOnly)
      row.append(
        button(
          'download',
          () => add({ ...item, quality: Number(select.value), audioUrl: audio.value }),
          'primary',
        ),
      );
    if (item.cover && item.kind === 'music')
      row.append(button('cover', () => add({ url: item.cover, kind: 'images' })));
    const info = [
      t(item.kind),
      item.ext?.length < 9 && item.ext.toUpperCase(),
      item.height && item.height + 'p',
      item.width && item.width + 'px',
      item.size >= 5000 && mb(item.size),
      item.checked && !item.verified
        ? t('unknownQuality')
        : isPartial(item) && !item.verified && t('partial'),
    ].filter(Boolean);
    const description = node('div', null, 'description');
    if (item.inferred) info.push(t('possible'));
    const details = node('small', info.join(' · '));
    description.append(link, details);
    if (item.fileBlob) {
      details.textContent += ' · ' + item.blobExt.toUpperCase();
      row.append(
        button(
          'download',
          async () => {
            $('notice').textContent = t(await playerAction(id, item, 'file'));
          },
          'primary',
        ),
      );
    } else if (streamOnly) {
      const message = node(
        'small',
        t(item.recording ? 'recording' : scanning ? 'scanning' : 'streamOnly'),
      );
      description.append(message);
      const actions = node('div', null, 'playerActions');
      if (!scanning && !item.recording) actions.append(button('retrySource', refresh));
      if ((item.canRecord || item.recording) && (!scanning || item.recording)) {
        const hint = node('small', t('recordHelp'));
        hint.hidden = !!item.recording;
        description.append(hint);
        const record = button(
          item.recording ? 'stopClip' : 'record',
          async () => {
            const state = await playerAction(id, item, item.recording ? 'stop' : 'record');
            message.textContent = t(state);
            if (state === 'recording' || state === 'stopping') {
              item.recording = state === 'recording';
              record.textContent = t(item.recording ? 'stopClip' : 'record');
              hint.hidden = item.recording;
              actions
                .querySelector('button:not(.primary)')
                ?.toggleAttribute('hidden', item.recording);
            }
          },
          'primary',
        );
        actions.append(record);
      }
      card.append(actions);
    }
    if (item.audioUrl) details.textContent += ' · ' + t('paired');
    else if (item.hasAudio === false && item.kind === 'video')
      details.textContent += ' · ' + t('noSound');
    row.prepend(description);
    if (item.kind === 'video' || item.kind === 'images') {
      row.prepend(thumbnail(item, items, link, details));
      row.classList.add('clip');
    }
    attachChoice(item, card, select, audio);
    card.prepend(row);
    track(item, card);
    list.append(card);
  }
  if (visible.length > limit)
    list.append(
      button('limited', () => {
        limit += 10;
        render();
      }),
    );
}
for (const key of ['all', 'video', 'music', 'images', 'files']) {
  const control = button(
    key,
    () => {
      filter = key;
      limit = 5;
      for (const el of $('filters').children) el.classList.toggle('selected', el === control);
      render();
    },
    filter === key ? 'selected' : '',
  );
  $('filters').append(control);
}
$('search').oninput = () => {
  limit = 5;
  render();
};
let scanController;
async function refresh() {
  scanController?.abort();
  const controller = (scanController = new AbortController());
  const rows = await api.runtime.sendMessage({ type: 'scan', id });
  if (controller.signal.aborted || !Array.isArray(rows)) return;
  if (!items.length) {
    const main = catalog(rows, t).find((x) => ['video', 'music'].includes(x.kind));
    if (main) $('filters').children[main.kind === 'video' ? 1 : 2].click();
  }
  items = rows;
  scanning = rows.some((x) => x.player && x.url.startsWith('blob:') && !x.fileBlob);
  $('rescan').textContent = t('rescan');
  render();
  await linkPlayers(rows, AbortSignal.any([controller.signal, AbortSignal.timeout(11000)]));
  if (!controller.signal.aborted && scanning) {
    scanning = false;
    render();
  }
}
let timer;
api.storage.onChanged.addListener((changes, area) => {
  const data = changes['tab' + id]?.newValue;
  if (!Array.isArray(data)) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    const count = catalog(data, t).length;
    if (count !== catalog(items, t).length) {
      $('filters').firstElementChild.textContent = t('all') + ' · ' + count;
      $('rescan').textContent = t('rescan') + ' •';
      if (!items.length) refresh();
    }
  }, 350);
});
$('more').onclick = () => {
  expanded = !expanded;
  $('more').textContent = t(expanded ? 'less' : 'more');
  render();
};
$('rescan').onclick = refresh;
await refresh();
if (!items.length) setTimeout(refresh, 700);
