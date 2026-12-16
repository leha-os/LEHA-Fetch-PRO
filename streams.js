/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { consume, request, retry, limiter, pool } from './chunkDownloader.js';
import { read, write } from './resumeManager.js';
import { merge } from './merger.js';
const absolute = (path, base) => new URL(path, base).href;
const attribute = (line, key) =>
  line
    .match(new RegExp('(?:[:,])' + key + '=(?:"([^"]+)"|([^,]+))'))
    ?.slice(1)
    .find(Boolean);
export function choose(options, height) {
  const sorted = options.sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
  return sorted.find((x) => x.height === height) || sorted[0];
}
export function hls(text, base, height) {
  if (
    !text.trim().startsWith('#EXTM3U') ||
    /#EXT-X-(KEY|SESSION-KEY|BYTERANGE|DISCONTINUITY)/.test(text)
  )
    throw Error('unsupported');
  const lines = text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  const variants = [];
  lines.forEach((line, i) => {
    if (line.startsWith('#EXT-X-STREAM-INF:'))
      variants.push({
        url: absolute(lines[i + 1], base),
        height: Number(attribute(line, 'RESOLUTION')?.split('x')[1]) || 0,
        bitrate: Number(attribute(line, 'BANDWIDTH')),
        group: attribute(line, 'AUDIO'),
      });
  });
  if (variants.length) {
    const video = choose(variants, height);
    const audio = lines.find(
      (x) =>
        x.startsWith('#EXT-X-MEDIA:') &&
        attribute(x, 'TYPE') === 'AUDIO' &&
        attribute(x, 'GROUP-ID') === video.group &&
        attribute(x, 'URI'),
    );
    return { variant: video.url, audio: audio && absolute(attribute(audio, 'URI'), base) };
  }
  if (!lines.includes('#EXT-X-ENDLIST')) throw Error('unsupported');
  const urls = lines.filter((x) => !x.startsWith('#')).map((x) => absolute(x, base));
  const init = lines.filter((x) => x.startsWith('#EXT-X-MAP:'));
  if (init.length > 1 || !urls.length) throw Error('unsupported');
  if (init.length) urls.unshift(absolute(attribute(init[0], 'URI'), base));
  return { urls };
}
function duration(value) {
  const match = value?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/);
  return match
    ? Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0)
    : 0;
}
/** Resolve finite DASH tracks, including numbered and timeline templates. */
export function dash(text, base, height) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (
    doc.querySelector(
      'ContentProtection,parsererror,SegmentBase,[mediaRange],MPD[type="dynamic"]',
    ) ||
    doc.querySelectorAll('Period').length !== 1
  )
    throw Error('unsupported');
  const items = [...doc.querySelectorAll('Representation')].map((node) => {
    const parent = node.parentElement;
    const field = (k) => node.getAttribute(k) || parent.getAttribute(k);
    return {
      node,
      kind: (field('contentType') || field('mimeType') || '').split('/')[0],
      height: Number(field('height')),
      bitrate: Number(field('bandwidth')),
    };
  });
  function resolve({ node, bitrate }) {
    let url = base;
    const chain = [];
    for (let el = node; el; el = el.parentElement) chain.unshift(el);
    for (const el of chain) {
      const path = el.querySelector(':scope > BaseURL')?.textContent.trim();
      if (path) url = absolute(path, url);
    }
    const inherited = (key) =>
      node.querySelector(key) || node.parentElement.querySelector(':scope > ' + key);
    const list = inherited('SegmentList');
    if (list)
      return [...list.querySelectorAll('Initialization,SegmentURL')].map((x) =>
        absolute(x.getAttribute('sourceURL') || x.getAttribute('media'), url),
      );
    const template = inherited('SegmentTemplate');
    if (!template) {
      if (url === base) throw Error('unsupported');
      return [url];
    }
    const get = (k) => template.getAttribute(k);
    let number = Number(get('startNumber') || 1),
      time = 0;
    const urls = [];
    const expand = (pattern) =>
      absolute(
        pattern
          .replace(/\$RepresentationID\$/g, node.id)
          .replace(/\$Bandwidth\$/g, bitrate)
          .replace(/\$(Number|Time)(?:%0(\d+)d)?\$/g, (_, key, width) =>
            String(key === 'Time' ? time : number).padStart(Math.min(Number(width) || 0, 16), '0'),
          ),
        url,
      );
    if (get('initialization')) urls.push(expand(get('initialization')));
    function append(count, step) {
      if (count < 1 || !Number.isFinite(count) || count + urls.length > 25000)
        throw Error('unsupported');
      for (let i = 0; i < count; i++) {
        urls.push(expand(get('media')));
        number++;
        time += step;
      }
    }
    const timeline = template.querySelectorAll('S');
    if (timeline.length)
      for (const s of timeline) {
        time = Number(s.getAttribute('t') ?? time);
        append(Number(s.getAttribute('r')) + 1, Number(s.getAttribute('d')));
      }
    else {
      const seconds = duration(
        doc.querySelector('Period').getAttribute('duration') ||
          doc.documentElement.getAttribute('mediaPresentationDuration'),
      );
      append(
        Math.ceil((seconds * Number(get('timescale') || 1)) / Number(get('duration'))),
        Number(get('duration')),
      );
    }
    return urls;
  }
  const tracks = ['video', 'audio']
    .map((kind) =>
      choose(
        items.filter((x) => x.kind === kind),
        height,
      ),
    )
    .filter(Boolean)
    .map(resolve);
  if (!tracks.length) throw Error('unsupported');
  return tracks;
}
export async function streams(job, settings, signal, checkpoint, progress) {
  async function manifest(url) {
    return retry(async () => {
      const response = await request(url, signal);
      return { text: await response.text(), url: response.url };
    }, signal);
  }
  async function playlist(url, depth = 0) {
    if (depth > 3) throw Error('unsupported');
    const file = await manifest(url);
    const result = hls(file.text, file.url, job.quality);
    if (result.urls) return [result.urls];
    const tracks = await playlist(result.variant, depth + 1);
    if (result.audio) tracks.push(...(await playlist(result.audio, depth + 1)));
    return tracks;
  }
  let tracks;
  if (job.ext === 'mpd') {
    const file = await manifest(job.url);
    tracks = dash(file.text, file.url, job.quality);
  } else tracks = await playlist(job.url);
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(tracks))),
    ),
  ).join('.');
  if (job.hash && job.hash !== hash) throw Error('changed');
  job.hash = hash;
  job.segments = tracks.flat().length;
  job.completed = 0;
  job.done = 0;
  await checkpoint();
  const limit = limiter(settings.rate, signal);
  const inputs = [];
  let offset = 0;
  for (const urls of tracks) {
    const parts = [];
    await pool(urls.length, settings.threads, async (i) => {
      signal.throwIfAborted();
      let part = await read(job.id, offset + i);
      const cached = !!part;
      if (!part) {
        part = await retry(async () => {
          const response = await request(urls[i], signal);
          return consume(response, limit);
        }, signal);
        await write(job.id, offset + i, part);
      }
      signal.throwIfAborted();
      parts[i] = part;
      job.completed++;
      job.done += part.size;
      progress(cached ? part.size : 0);
    });
    inputs.push(new Blob(parts));
    offset += urls.length;
  }
  return merge(inputs, signal);
}
