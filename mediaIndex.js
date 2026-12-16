/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { fullSource, isPartial } from './catalog.js';

/** Inspect ISO BMFF metadata, including fragmented files with zero movie duration. */
export function videoInfo(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  function children(start, end, type) {
    const results = [];
    for (let offset = start; offset + 8 <= end;) {
      const size = view.getUint32(offset);
      if (size < 8 || offset + size > end) break;
      if (String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)) === type)
        results.push([offset + 8, offset + size]);
      offset += size;
    }
    return results;
  }
  function first(box, type) {
    return box && children(...box, type)[0];
  }
  function units(offset, end, wide) {
    if (offset + (wide ? 8 : 4) > end) return 0;
    const value = wide ? Number(view.getBigUint64(offset)) : view.getUint32(offset);
    return value === 4294967295 ? 0 : value;
  }
  function timing(box) {
    if (!box) return {};
    const [start, end] = box,
      wide = bytes[start] === 1;
    const offset = start + (wide ? 20 : 12);
    if (offset + 8 > end) return {};
    const scale = view.getUint32(offset);
    return { scale, duration: units(offset + 4, end, wide) / scale };
  }
  function valid(seconds) {
    return Number.isFinite(seconds) && seconds > 0 && seconds <= 864000;
  }
  const root = [0, bytes.length],
    movie = first(root, 'moov');
  if (!movie) return;
  const clock = timing(first(movie, 'mvhd'));
  let duration = clock.duration;
  const extended = first(first(movie, 'mvex'), 'mehd');
  if (!valid(duration) && extended)
    duration = units(extended[0] + 4, extended[1], bytes[extended[0]] === 1) / clock.scale;
  let width = 0,
    height = 0,
    hasAudio = false;
  for (const track of children(...movie, 'trak')) {
    const media = first(track, 'mdia');
    const handler = first(media, 'hdlr');
    if (handler && handler[1] - handler[0] >= 12 && view.getUint32(handler[0] + 8) === 0x736f756e)
      hasAudio = true;
    if (!valid(duration)) duration = timing(first(media, 'mdhd')).duration;
    const box = first(track, 'tkhd');
    if (!box || box[1] - box[0] < 84) continue;
    const w = view.getUint32(box[1] - 8) / 65536,
      h = view.getUint32(box[1] - 4) / 65536;
    if (w && h) {
      width = w;
      height = h;
    }
  }
  if (!valid(duration)) {
    for (const [start, end] of children(...root, 'sidx')) {
      const offset = start + (bytes[start] === 1 ? 28 : 20);
      if (offset + 4 > end) continue;
      const count = view.getUint16(offset + 2);
      if (offset + 4 + 12 * count > end) continue;
      let sum = 0;
      for (let i = 0; i < count; i++) sum += view.getUint32(offset + 8 + i * 12);
      const earliest = units(start + 12, end, bytes[start] === 1);
      const seconds = (earliest + sum) / view.getUint32(start + 8);
      if (valid(seconds)) duration = Math.max(valid(duration) ? duration : 0, seconds);
    }
  }
  if (!width && !hasAudio) return;
  return {
    duration: valid(duration) ? duration : 0,
    height: Math.round(height),
    aspect: height ? width / height : 0,
    hasAudio,
    audioOnly: !height && hasAudio,
  };
}

async function header(url, signal) {
  const response = await fetch(url, {
    headers: { Range: 'bytes=0-262143' },
    credentials: 'omit',
    signal,
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    return;
  }
  const bytes = new Uint8Array(262144);
  let length = 0;
  for await (const chunk of response.body) {
    const piece = chunk.subarray(0, bytes.length - length);
    bytes.set(piece, length);
    length += piece.length;
    if (length === bytes.length) break;
  }
  return videoInfo(bytes.subarray(0, length));
}
function metadata(url, signal) {
  return new Promise((resolve) => {
    if (signal.aborted || typeof document === 'undefined') return resolve();
    const video = document.createElement('video');
    const timer = setTimeout(done, 3000);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      const { duration, videoWidth, videoHeight } = video;
      video.onloadedmetadata = video.onerror = null;
      video.removeAttribute('src');
      video.load();
      resolve(
        Number.isFinite(duration) && duration > 0
          ? {
              duration,
              height: videoHeight,
              aspect: videoHeight ? videoWidth / videoHeight : 0,
              audioOnly: !videoHeight,
            }
          : undefined,
      );
    }
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = video.onerror = done;
    signal.addEventListener('abort', done, { once: true });
    video.src = url;
  });
}
export function samePlayer(source, players) {
  if (!source.duration || !source.aspect) return;
  const matches = players.filter(
    (p) =>
      p.duration > 0 &&
      Math.abs(p.duration - source.duration) < 0.55 &&
      Math.abs(p.aspect - source.aspect) < 0.035,
  );
  return matches.length === 1 ? matches[0] : undefined;
}
export function pairSources(sources, players) {
  const audio = sources.filter((x) => x.audioOnly && x.duration);
  for (const source of sources) {
    if (source.audioOnly) {
      source.kind = 'music';
      source.ext = 'm4a';
      continue;
    }
    const player = samePlayer(source, players);
    if (!player) continue;
    Object.assign(source, {
      post: player.url,
      inferred: true,
      caption: player.caption,
      title: player.title,
      thumbnail: player.thumbnail,
      playing: player.playing,
    });
    if (source.hasAudio === false) {
      const matches = audio.filter((track) => Math.abs(track.duration - source.duration) < 0.35);
      if (matches.length === 1) source.audioUrl = fullSource(matches[0].url);
    }
  }
}
/** Probe actual media resources, including servers that use HTTP Range without URL parameters. */
export async function linkPlayers(rows, signal) {
  const players = rows.filter(
    (x) => x.player && x.url.startsWith('blob:') && x.kind === 'video' && !x.fileBlob,
  );
  if (!players.length) return;
  const candidates = rows
    .filter(
      (x) =>
        !x.player &&
        /^https?:/.test(x.url) &&
        ['video', 'music'].includes(x.kind) &&
        (['mp4', 'm4a', 'mov', 'm4v', 'webm'].includes(x.ext) ||
          /^(audio|video)\/mp4/.test(x.mime || '')),
    )
    .sort(
      (a, b) =>
        Number(isPartial(b)) - Number(isPartial(a)) || (b.observed || 0) - (a.observed || 0),
    )
    .slice(0, 24);
  const pending = candidates.slice();
  async function worker() {
    while (pending.length && !signal.aborted) {
      const source = pending.shift(),
        url = fullSource(source.url);
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(4500)]);
      let info = await header(url, timeout).catch(() => null);
      if (!info && url !== source.url && new URL(source.url).searchParams.get('bytestart') === '0')
        info = await header(source.url, timeout).catch(() => null);
      if (
        (!info?.duration || (!info.audioOnly && !samePlayer(info, players))) &&
        !timeout.aborted
      ) {
        const fallback = await metadata(url, timeout);
        if (fallback) info = { ...info, ...fallback };
      }
      if (info) Object.assign(source, info);
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  pairSources(candidates, players);
}
