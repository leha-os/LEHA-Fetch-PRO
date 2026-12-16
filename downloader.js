/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { inspectVideo } from './videoCheck.js';
import { transfer } from './chunkDownloader.js';
import { merge } from './merger.js';
import { streams } from './streams.js';
import { clear } from './resumeManager.js';
import { safeName } from './sniffer.js';
import { client as api } from './bridge.js';
const storage = api.storage.local;
export const jobs = new Map();
const active = new Map();
const store = (job) => storage.set({ ['job:' + job.id]: job });
function save(blob, name, signal) {
  const url = URL.createObjectURL(blob);
  return (async () => {
    try {
      signal.throwIfAborted();
      if (!api.downloads?.download) {
        const link = document.createElement('a');
        link.download = safeName(name);
        link.href = url;
        link.click();
        await new Promise((resolve) => setTimeout(resolve, 5000));
        return;
      }
      const id = await api.downloads.download({
        url,
        filename: safeName(name),
        conflictAction: 'uniquify',
      });
      for (;;) {
        const [file] = await api.downloads.search({ id });
        if (file?.state === 'complete') return;
        if (!file || file.state === 'interrupted') throw Error('saveFailed');
        if (signal.aborted) {
          await api.downloads.cancel(id);
          signal.throwIfAborted();
        }
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  })();
}
/** Match a refreshed signed URL only within its original page and path. */
async function renew(job, signal) {
  if (!job.tag || !job.source) return false;
  const tab = await api.tabs.get(job.tabId).catch(() => null);
  if (tab?.url !== job.source) return false;
  const old = new URL(job.url);
  const { refresh } = await storage.get({ refresh: false });
  if (refresh) await api.tabs.reload(tab.id);
  for (let i = 0; i < 10; i++) {
    signal.throwIfAborted();
    const items = await api.runtime.sendMessage({ type: 'list', id: job.tabId });
    const match = items.findLast((item) => {
      const next = new URL(item.url);
      return item.url !== job.url && old.origin === next.origin && old.pathname === next.pathname;
    });
    if (match) {
      job.url = match.url;
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return false;
}
export async function start(job, render) {
  if (active.has(job.id) || job.state === 'complete') return;
  const controller = new AbortController();
  active.set(job.id, controller);
  const { signal } = controller;
  const checkpoint = () => store(job);
  let last = performance.now(),
    bytes = 0;
  function progress(cached = 0) {
    bytes += cached;
    const now = performance.now();
    if (now - last < 500) return;
    job.speed = (Math.max(0, job.done - bytes) * 1000) / (now - last);
    bytes = job.done;
    last = now;
    checkpoint().catch(console.warn);
    render();
  }
  const adaptive = ['m3u8', 'mpd'].includes(job.ext);
  try {
    job.state = 'running';
    job.error = '';
    job.speed = 0;
    render();
    await checkpoint();
    const settings = await storage.get({ threads: 8, rate: 0 });
    if (!navigator.onLine) throw Error('network');
    const run = () => (adaptive ? streams : transfer)(job, settings, signal, checkpoint, progress);
    let file;
    try {
      file = await run();
    } catch (error) {
      if (error.message !== 'expired' || !(await renew(job, signal))) throw error;
      file = await run();
    }
    if (job.audioUrl && !adaptive) {
      job.audio ??= { id: job.id + '-audio', url: job.audioUrl };
      const audio = await transfer(job.audio, settings, signal, checkpoint, () => {});
      file = await merge([file, audio], signal);
    }
    signal.throwIfAborted();
    if (job.kind === 'video' || adaptive || job.audioUrl) {
      const info = await inspectVideo(file, signal);
      const base = job.name.replace(
        /\.(mp4|mpd|m3u8|webm|m4v|mov|mkv|ts|m4s|avi|flv|ogv|mpg|3gp|txt|bin)$/i,
        '',
      );
      job.name = safeName(
        base +
          (info.height && !base.endsWith(info.height + 'p') ? ' - ' + info.height + 'p' : '') +
          '.' +
          info.ext,
      );
      job.height = info.height;
    }
    job.state = 'saving';
    await checkpoint();
    job.speed = 0;
    render();
    await save(file, job.name, signal);
    job.state = 'complete';
    job.size = job.done = file.size;
    await checkpoint();
    await clear(job.id).catch(console.warn);
    if (job.audio) await clear(job.audio.id).catch(console.warn);
    if (
      (await storage.get({ credits: false })).credits &&
      /^https?:\/\/([\w-]+\.)*tiktok\.com\//i.test(job.source) &&
      job.kind === 'video'
    ) {
      const credit = [job.caption || job.title, job.artist, job.source].filter(Boolean).join('\n');
      await save(new Blob([credit], { type: 'text/plain' }), job.name + '.txt', signal).catch(
        () => (job.error = 'saveFailed'),
      );
    }
  } catch (error) {
    const reason = signal.reason;
    controller.abort();
    job.state =
      reason === 'manual'
        ? 'paused'
        : !navigator.onLine ||
            reason === 'offline' ||
            error instanceof TypeError ||
            ['network', 'TimeoutError'].includes(error.message) ||
            error.name === 'TimeoutError'
          ? 'offline'
          : 'paused';
    if (!reason && job.state === 'paused') job.error = error.message;
  } finally {
    job.speed = 0;
    await checkpoint().catch(console.warn);
    active.delete(job.id);
    pump();
    render();
  }
}
export function pause(job, reason = 'manual') {
  const controller = active.get(job.id);
  if (controller) controller.abort(reason);
  else if (job.state !== 'complete') {
    job.state = 'paused';
    return store(job);
  }
}
export async function remove(job) {
  if (active.has(job.id)) return;
  await clear(job.id);
  if (job.audio) await clear(job.audio.id);
  jobs.delete(job.id);
  await storage.remove('job:' + job.id);
}
const render = () => {};
function pump() {
  for (const job of jobs.values()) {
    if (active.size >= 3) break;
    if (job.state === 'queued' && !active.has(job.id)) start(job, render);
  }
}
async function syncJobs() {
  for (const [key, job] of Object.entries(await storage.get(null))) {
    if (!key.startsWith('job:') || jobs.has(job.id)) continue;
    jobs.set(job.id, job);
    if (['running', 'saving', 'offline'].includes(job.state)) job.state = 'queued';
  }
  pump();
}
let ready;
async function restore() {
  await syncJobs();
  addEventListener('offline', () => {
    for (const job of jobs.values()) if (active.has(job.id)) pause(job, 'offline');
  });
  addEventListener('online', () => {
    for (const job of jobs.values()) if (job.state === 'offline') job.state = 'queued';
    pump();
  });
}
export async function dispatch({ action, id }) {
  await (ready ??= restore());
  if (action === 'restore' || action === 'batch') return syncJobs();
  if (id && !jobs.has(id)) {
    const key = 'job:' + id;
    const job = (await storage.get(key))[key];
    if (job) jobs.set(id, job);
  }
  for (const job of jobs.values()) {
    if (id && job.id !== id) continue;
    if (action === 'resume' && !active.has(job.id) && job.state !== 'complete') {
      job.state = 'queued';
      await store(job);
    }
    if (action === 'pause') await pause(job);
    if (action === 'remove') await remove(job);
  }
  pump();
}
