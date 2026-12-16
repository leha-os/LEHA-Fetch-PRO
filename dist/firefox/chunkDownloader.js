/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { read, write } from './resumeManager.js';
const block = 2 ** 20;
export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}
export async function retry(operation, signal, wait = sleep) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      signal.throwIfAborted();
      if (attempt >= 5 || error.fatal || globalThis.navigator?.onLine === false) throw error;
      await wait(500 * 2 ** attempt, signal);
    }
  }
}
function failure(code) {
  return Object.assign(new Error(code), { fatal: true });
}
export async function request(url, signal, headers = {}) {
  if (!/^https?:\/\//i.test(url)) throw failure('unsupported');
  const timeout = new AbortController();
  const timer = setTimeout(
    () => timeout.abort(new DOMException('TimeoutError', 'TimeoutError')),
    120000,
  );
  let response;
  try {
    response = await fetch(url, {
      headers,
      signal: AbortSignal.any([signal, timeout.signal]),
      credentials: 'omit',
    });
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    response.body?.cancel();
    if ([401, 403, 404, 410].includes(response.status)) throw failure('expired');
    throw new Error('network');
  }
  return response;
}
/** Reserve a shared time slot for each incoming buffer across workers. */
export function limiter(rate, signal) {
  let next = 0;
  return async (bytes) => {
    if (!rate) return;
    next = Math.max(next, performance.now()) + bytes / (rate * 1000);
    await sleep(next - performance.now(), signal);
  };
}
export async function consume(response, limit, budget = Infinity) {
  const parts = [];
  let size = 0;
  for await (const bytes of response.body) {
    size += bytes.length;
    if (size > budget) throw failure('changed');
    await limit(bytes.length);
    parts.push(bytes);
  }
  return new Blob(parts);
}
export async function pool(count, threads, action) {
  let index = 0,
    error;
  async function worker() {
    while (!error && index < count) {
      try {
        await action(index++);
      } catch (reason) {
        error ??= reason;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(threads, count) }, worker));
  if (error) throw error;
}
function validator(response) {
  const tag = response.headers.get('etag');
  return tag && !tag.startsWith('W/') ? tag : response.headers.get('last-modified');
}
/** Validate every byte interval. Refuse to append bytes from a new revision. */
export async function transfer(job, settings, signal, checkpoint, progress) {
  const limit = limiter(settings.rate, signal);
  const probe = await retry(() => request(job.url, signal, { Range: 'bytes=0-0' }), signal);
  const total = Number(probe.headers.get('content-range')?.match(/^bytes 0-0\/(\d+)$/)?.[1]);
  const tag = validator(probe);
  if (job.total && (total !== job.total || tag !== job.tag)) {
    await probe.body?.cancel();
    throw failure('changed');
  }
  const mediaType = probe.headers.get('content-type') || '';
  if (job.kind === 'files' && mediaType.startsWith('video/')) job.kind = 'video';
  if (job.kind === 'files' && /mpegurl|dash\+xml/i.test(mediaType)) {
    await probe.body?.cancel();
    throw failure('unsupported');
  }
  if (
    job.kind === 'video' &&
    /^(text\/|application\/(json|xml|problem\+json))/i.test(probe.headers.get('content-type') || '')
  ) {
    await probe.body?.cancel();
    throw failure('invalidVideo');
  }
  if (probe.headers.get('content-type')?.includes('text/html')) {
    await probe.body?.cancel();
    throw failure('page');
  }
  if (probe.status === 200) {
    job.size = Number(probe.headers.get('content-length'));
    job.done = 0;
    let response = probe;
    return retry(async () => {
      job.done = 0;
      const current = response || (await request(job.url, signal));
      response = null;
      return consume(current, async (n) => {
        await limit(n);
        job.done += n;
        progress();
      });
    }, signal);
  }
  await probe.body?.cancel();
  if (
    !Number.isSafeInteger(total) ||
    !total ||
    probe.headers.get('content-encoding')?.match(/^(?!identity)/)
  )
    throw failure('unsupported');
  if (job.total && !tag) throw failure('unverified');
  job.total = total;
  job.tag = tag;
  job.size = total;
  job.done = 0;
  await checkpoint();
  const parts = [];
  await pool(Math.ceil(total / block), settings.threads, async (index) => {
    const start = index * block,
      end = Math.min(total, start + block) - 1;
    signal.throwIfAborted();
    let data = await read(job.id, index);
    const cached = !!data;
    if (!data) {
      data = await retry(async () => {
        const headers = { Range: 'bytes=' + start + '-' + end };
        if (tag) headers['If-Range'] = tag;
        const response = await request(job.url, signal, headers);
        if (
          response.status !== 206 ||
          validator(response) !== tag ||
          response.headers.get('content-range') !== 'bytes ' + start + '-' + end + '/' + total
        ) {
          await response.body?.cancel();
          throw failure('changed');
        }
        const blob = await consume(response, limit, end - start + 1);
        if (blob.size !== end - start + 1) throw new Error('network');
        return blob;
      }, signal);
      await write(job.id, index, data);
    }
    signal.throwIfAborted();
    parts[index] = data;
    job.done += data.size;
    progress(cached ? data.size : 0);
  });
  return new Blob(parts, { type: job.mime || 'application/octet-stream' });
}
