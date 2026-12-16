/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { rank, safeName } from './sniffer.js';

const ranged = /^(bytestart|byteend|range|startbyte|endbyte)$/i;
const facebook = (host) => /(^|\.)(fbcdn\.net|cdninstagram\.com)$/i.test(host);
const adaptive = (x) => ['m3u8', 'mpd'].includes(x.ext);
const opaque = (s) =>
  !s ||
  /^(?:download|video|audio|playback|videoplayback|index|master|stream|file|media|image|facebook|instagram|tiktok|watch|reels?|\d+)$/i.test(
    s,
  ) ||
  (/[a-z\d_-]{24,}/i.test(s) && !s.includes(' ')) ||
  /^[a-f\d-]{16,}$/i.test(s);
function clean(s) {
  return String(s || '')
    .replace(/^\(\d+\)\s*/, '')
    .replace(/\s*[|–-]\s*(Facebook|Instagram|TikTok|YouTube)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 88);
}
/** Use the path for CDN identity, while keeping the original signed link for transfer. */
export function identity(item) {
  const u = new URL(item.url);
  if (facebook(u.hostname)) return item.kind + ':' + u.pathname;
  u.hash = '';
  for (const key of [...u.searchParams.keys()]) if (ranged.test(key)) u.searchParams.delete(key);
  return u.href;
}
export function fullSource(url) {
  const u = new URL(url);
  if (!facebook(u.hostname)) return url;
  const [base, query] = url.split(/\?(.*)/s);
  if (!query) return url;
  const kept = query.split('&').filter((pair) => !ranged.test(pair.split('=')[0]));
  return base + (kept.length ? '?' + kept.join('&') : '');
}
export function isPartial(x) {
  return [...new URL(x.url).searchParams.keys()].some((k) => ranged.test(k));
}
export function useful(x) {
  if (x.attachment || x.explicit) return true;
  if (x.player && !x.url.startsWith('blob:') && !['ts', 'm4s'].includes(x.ext)) return true;
  if (x.url.startsWith('blob:') || ['m4s', 'ts', 'ico'].includes(x.ext)) return false;
  if (
    /(?:^|[\/_.-])(?:frag(?:ment)?|chunk|seg(?:ment)?|init|part)[-_.]?\d*(?:[._/-]|$)/i.test(
      new URL(x.url).pathname,
    ) &&
    !adaptive(x)
  )
    return false;
  if (x.kind === 'images')
    return (
      !/(?:favicon|avatar|sprite|emoji|pixel|tracking|logo|badge|icon)/i.test(x.url) &&
      (x.width ? x.width >= 320 : x.size >= 50000 || x.original)
    );
  if (x.kind === 'files') return !!x.ext && !['bin', 'octet-stream'].includes(x.ext);
  if (adaptive(x) || x.playing) return true;
  if (isPartial(x)) return facebook(new URL(x.url).hostname);
  if (x.size && x.size < (x.kind === 'video' ? 512000 : 48000)) return false;
  return true;
}
function platform(url) {
  const host = new URL(url).hostname;
  if (/(^|\.)fbcdn\.net$/.test(host)) return 'Facebook';
  if (host.endsWith('.cdninstagram.com')) return 'Instagram';
  if (host.endsWith('.googlevideo.com')) return 'YouTube';
  if (host.endsWith('.tiktokcdn.com')) return 'TikTok';
  return '';
}
export function label(item, t) {
  if (item.kind === 'images' && item.alt && clean(item.alt)) return clean(item.alt);
  if (item.kind === 'video' && item.player && clean(item.caption)) return clean(item.caption);
  const stem = clean(item.name?.replace(/\.[a-z0-9]{1,10}$/i, ''));
  const media = ['video', 'music'].includes(item.kind);
  const title = clean(item.title);
  const text = [media && title, stem, media && clean(item.caption)].find((v) => v && !opaque(v));
  if (text) return [clean(item.artist), text].filter(Boolean).join(' — ');
  return [t(item.kind), platform(item.url)].filter(Boolean).join(' ');
}
export function outputName(item, title) {
  const ext = /^[a-z\d]{1,10}$/i.test(item.ext) ? '.' + item.ext : '';
  return safeName(title.slice(0, 116) + ext);
}
/** Collapse repeated observations without conflating unrelated posts. */
export function catalog(items, t, expanded = false) {
  const groups = new Map();
  const players = items.filter((x) => x.kind === 'video' && x.player && x.url.startsWith('blob:'));
  const linked = new Map();
  for (const x of items)
    if (x.post && (!linked.has(x.post) || rank(x) > rank(linked.get(x.post))))
      linked.set(x.post, x);
  if (!expanded)
    for (const player of players) {
      const source = linked.get(player.url);
      if (source) groups.set(identity(source), { ...source, player: true });
      else groups.set(player.url, player);
    }
  for (const x of items) {
    if (
      !expanded &&
      (x.post || (x.kind === 'video' && players.length && !x.player && isPartial(x)))
    )
      continue;
    if (!expanded && !useful(x)) continue;
    const key = identity(x);
    const old = groups.get(key);
    if (
      !old ||
      (isPartial(old) && !isPartial(x)) ||
      (isPartial(old) === isPartial(x) && rank(x) >= rank(old))
    )
      groups.set(key, x);
  }
  const rows = [...groups.values()].sort(
    (a, b) =>
      Number(!!b.playing) - Number(!!a.playing) ||
      Number(!!b.visible) - Number(!!a.visible) ||
      Number(!!b.player) - Number(!!a.player) ||
      Number(!!b.verified) - Number(!!a.verified) ||
      Number(adaptive(b)) - Number(adaptive(a)) ||
      rank(b) - rank(a),
  );
  const seen = new Map();
  return rows.map((x) => {
    const base = label(x, t);
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    const title = base + (n > 1 ? ' · ' + n : '');
    return { ...x, display: title, saveAs: x.kind === 'files' ? x.name : outputName(x, title) };
  });
}
