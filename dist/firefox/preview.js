/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { node, t } from './ui.js';
import { fullSource, label, outputName } from './catalog.js';

/** A media-source URL identifies a player, not a file. Only infer a post from a unique duration and aspect match. */
export function matchPlayer(item, players) {
  if (item.player || !item.duration || !item.aspect) return;
  const matches = players.filter(
    (p) =>
      p.url.startsWith('blob:') &&
      p.player &&
      p.duration > 0 &&
      Math.abs(p.duration - item.duration) < 0.22 &&
      Math.abs(p.aspect - item.aspect) < 0.035,
  );
  if (matches.length !== 1) return;
  const post = matches[0];
  item.caption = post.caption;
  item.title = post.title;
  item.player = true;
  item.inferred = true;
  item.display = label(item, t);
  item.saveAs = outputName(item, item.display);
}

function time(seconds) {
  const length = Math.floor(seconds);
  return Math.floor(length / 60) + ':' + String(length % 60).padStart(2, '0');
}

const observer = new IntersectionObserver((entries) => {
  for (const entry of entries)
    if (entry.isIntersecting) {
      const box = entry.target;
      observer.unobserve(box);
      box.loadPreview();
    }
});
export function releasePreviews() {
  observer.disconnect();
  for (const video of document.querySelectorAll('.preview video')) {
    video.onloadedmetadata = null;
    video.onerror = null;
    video.removeAttribute('src');
    video.load();
  }
}
export function thumbnail(item, players, link, details) {
  const box = node('div', null, 'preview');
  const fallback = () => box.replaceChildren(node('span', t('preview')));
  function duration() {
    if (Number.isFinite(item.duration) && item.duration > 0 && !box.querySelector('time'))
      box.append(node('time', time(item.duration)));
  }
  function direct() {
    if (!/^https?:/.test(item.url) || !['mp4', 'mov', 'webm', 'm4v', ''].includes(item.ext)) {
      fallback();
      return;
    }
    const video = node('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.disablePictureInPicture = true;
    video.onerror = fallback;
    video.onloadedmetadata = () => {
      if (!video.videoWidth) {
        fallback();
        return;
      }
      item.duration = video.duration;
      item.aspect = video.videoWidth / video.videoHeight;
      item.height = video.videoHeight;
      matchPlayer(item, players);
      link.textContent = link.title = item.display;
      if (!details.textContent.includes(item.height + 'p'))
        details.textContent += ' · ' + item.height + 'p';
      if (item.inferred) details.textContent += ' · ' + t('possible');
      if (Number.isFinite(item.duration) && item.duration > 0)
        video.currentTime = Math.min(1, item.duration * 0.12);
      duration();
    };
    box.replaceChildren(video);
    video.src = fullSource(item.url);
  }
  box.loadPreview = () => {
    if (item.kind === 'images') {
      const image = node('img');
      image.referrerPolicy = 'no-referrer';
      image.alt = item.display;
      image.onerror = async () => {
        image.onerror = null;
        try {
          if (!/^https?:/.test(item.url)) throw Error('unsupported');
          const response = await fetch(item.url, {
            credentials: 'omit',
            signal: AbortSignal.timeout(5000),
          });
          if (!response.ok || !response.headers.get('content-type')?.startsWith('image/'))
            throw Error('unsupported');
          const source = URL.createObjectURL(await response.blob());
          image.onload = () => URL.revokeObjectURL(source);
          image.onerror = () => {
            URL.revokeObjectURL(source);
            fallback();
          };
          image.src = source;
        } catch {
          fallback();
        }
      };
      image.src = item.thumbnail || item.url;
      box.replaceChildren(image);
      return;
    }
    if (!/^(https?:|data:image\/(jpeg|png|webp);base64,)/i.test(item.thumbnail || '')) {
      direct();
      return;
    }
    const image = node('img');
    image.referrerPolicy = 'no-referrer';
    image.alt = item.display;
    image.onerror = direct;
    image.src = item.thumbnail;
    box.replaceChildren(image);
    duration();
  };
  observer.observe(box);
  return box;
}
