/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { catalog, identity, isPartial, fullSource, label, outputName } from './catalog.js';
import { classify } from './sniffer.js';
const api = globalThis.browser || chrome;
const cache = api.storage.session || api.storage.local;
const local = api.storage.local;
import { run } from './runner.js';
import { bridge } from './bridge.js';
let serial = Promise.resolve();
function enqueue(fn) {
  serial = serial.then(fn).catch((e) => console.warn(e.message));
}
async function list(id) {
  return (await cache.get('tab' + id))['tab' + id] || [];
}
async function capture(id, items, frame = 0, scan = false) {
  if (id < 0) return;
  const map = new Map((await list(id)).map((x) => [identity(x), x]));
  if (scan)
    for (const [key, old] of map)
      if (old.frame === frame && old.player && old.url.startsWith('blob:')) map.delete(key);
  for (let raw of items) {
    let item = classify(raw);
    if (!item) continue;
    const key = identity(item);
    const old = map.get(key);
    if (old && !isPartial(old) && isPartial(item)) continue;
    if (old)
      for (let key in old)
        if (item[key] == null || item[key] === '' || item[key] === 0) item[key] = old[key];
    if (isPartial(item)) item.size = 0;
    map.set(key, { ...item, frame: item.url.startsWith('blob:') ? frame : 0 });
  }
  const data = [...map.values()].slice(-500);
  await cache.set({ ['tab' + id]: data });
  const count = catalog(data, (k) => k).length;
  await api.action.setBadgeText?.({ tabId: id, text: count ? String(count) : '' });
}
api.webRequest.onHeadersReceived.addListener(
  (d) => {
    if (
      d.initiator?.startsWith(api.runtime.getURL('').slice(0, -1)) ||
      d.tabId < 0 ||
      d.method !== 'GET' ||
      d.statusCode >= 300 ||
      d.type === 'main_frame'
    )
      return;
    const headers = Object.fromEntries(
      (d.responseHeaders || []).map((x) => [x.name.toLowerCase(), x.value]),
    );
    const disposition = headers['content-disposition'] || '';
    const item = {
      url: d.url,
      mime: headers['content-type'],
      observed: Date.now(),
      size: Number(headers['content-range']?.split('/')[1] || headers['content-length']) || 0,
      name: disposition.match(/filename="?([^";]+)/i)?.[1],
      attachment: /attachment/i.test(disposition),
      chunked: headers['transfer-encoding'] === 'chunked',
    };
    if (classify(item)) enqueue(() => capture(d.tabId, [item], d.frameId));
  },
  { urls: ['https://*/*', 'http://*/*'] },
  ['responseHeaders'],
);
api.tabs.onRemoved.addListener((id) => enqueue(() => cache.remove(['tab' + id, 'meta' + id])));
api.tabs.onUpdated.addListener((id, change) => {
  if (change.status === 'loading')
    enqueue(async () => {
      await cache.remove(['tab' + id, 'meta' + id]);
      await api.action.setBadgeText?.({ tabId: id, text: '' });
    });
});
async function add(raw, tab, batch = null) {
  const item = classify({ ...raw, kind: raw.kind || 'files' });
  if (!item) return;
  if (item.url.startsWith('blob:') && item.kind === 'video') return api.action.openPopup?.();
  if (item.url.startsWith('blob:'))
    return api.tabs.sendMessage(tab.id, { type: 'saveBlob', item }, { frameId: item.frame || 0 });
  if (item.kind === 'music') {
    const metadata = (await cache.get('meta' + tab.id))['meta' + tab.id] || {};
    for (const key of ['title', 'artist', 'caption']) item[key] ||= metadata[key];
  }
  if (item.kind === 'video' || item.kind === 'music') item.url = fullSource(item.url);
  if (raw.saveAs) item.name = raw.saveAs;
  else if (['music', 'video', 'images'].includes(item.kind)) {
    const { language } = await local.get({ language: 'en' });
    const words = await (
      await fetch(api.runtime.getURL(language === 'vi' ? 'vi.json' : 'en.json'))
    ).json();
    item.name = outputName(
      item,
      label(item, (k) => words[k]),
    );
  }
  delete item.thumbnail;
  const id = crypto.randomUUID();
  const entries = batch || {};
  entries['job:' + id] = {
    ...item,
    id,
    source: tab.url,
    tabId: tab.id,
    state: 'queued',
    done: 0,
    created: Date.now(),
  };
  if (batch) return;
  await local.set(entries);
  await run('start', id);
  return { id };
}
api.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === 'engine') return;
  const tab = sender.tab;
  async function handle() {
    if (tab && /^https?:/.test(sender.url)) {
      if (msg.type === 'metadata' && sender.frameId === 0)
        await cache.set({ ['meta' + tab.id]: msg.data });
      if (msg.type === 'capture') enqueue(() => capture(tab.id, msg.items, sender.frameId));
      if (msg.type === 'hover') return add({ ...msg.item, frame: sender.frameId }, tab);
      if (msg.type === 'show') return api.action.openPopup?.();
      return;
    }
    if (!sender.url?.startsWith(api.runtime.getURL(''))) return;
    if (msg.type === 'bridge' && sender.url === api.runtime.getURL('engine.html'))
      return { value: await bridge(msg) };
    if (msg.type === 'control') return run(msg.action, msg.id);
    if (msg.type === 'scan') {
      const items = await api.tabs
        .sendMessage(msg.id, { type: 'scan' }, { frameId: 0 })
        .catch(() => null);
      if (Array.isArray(items)) enqueue(() => capture(msg.id, items, 0, true));
      await serial;
      return list(msg.id);
    }
    if (msg.type === 'list') {
      await serial;
      return list(msg.id);
    }
    if (msg.type === 'batch') {
      const tab = await api.tabs.get(msg.id);
      const entries = {};
      const busy = new Set(
        Object.values(await local.get(null))
          .filter((j) => j?.id && ['running', 'queued', 'saving'].includes(j.state))
          .map((j) => j.url),
      );
      for (const item of msg.items) {
        if (!/^https?:/.test(item.url) || busy.has(fullSource(item.url))) continue;
        busy.add(fullSource(item.url));
        await add(item, tab, entries);
      }
      const count = Object.keys(entries).length;
      if (count) {
        await local.set(entries);
        await run('batch');
      }
      return { count };
    }
    if (msg.type === 'add') {
      const found = (await list(msg.id)).find((x) => x.url === msg.item.url);
      return add({ ...found, ...msg.item }, await api.tabs.get(msg.id));
    }
  }
  handle().then(
    (value) => reply(value ?? true),
    (error) => reply({ error: error.message }),
  );
  return true;
});
const menus = api.contextMenus || api.menus || globalThis.chrome?.contextMenus;
const menuId = 'fetch';
async function registerMenu() {
  if (!menus) return;
  const entry = {
    title: api.i18n.getMessage('menu') || 'Download with LEHA Fetch Studio',
    contexts: ['page', 'frame', 'selection', 'editable', 'image', 'audio', 'video', 'link'],
  };
  try {
    await menus.update(menuId, entry);
  } catch {
    menus.create({ id: menuId, ...entry });
  }
}
function installMenu() {
  registerMenu().catch((error) => console.warn('Menu registration failed', error.message));
}
api.runtime.onInstalled.addListener(installMenu);
api.runtime.onStartup.addListener(installMenu);
menus?.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== menuId || !tab) return;
  const frame = info.frameId || 0;
  const hit = await api.tabs
    .sendMessage(tab.id, { type: 'target' }, { frameId: frame })
    .catch(() => null);
  const url = info.srcUrl || hit?.url || info.linkUrl;
  const item =
    url &&
    classify({
      ...(hit?.url === url ? hit : {}),
      url,
      frame,
      kind: { image: 'images', video: 'video', audio: 'music' }[info.mediaType] || hit?.kind,
    });
  if (item && !url.startsWith('blob:')) return add(item, tab);
  await api.action.openPopup?.();
});
api.runtime.onStartup.addListener(async () => {
  if (
    Object.values(await local.get(null)).some(
      (j) => j?.id && ['running', 'queued', 'offline', 'saving'].includes(j.state),
    )
  )
    await run('restore');
});
