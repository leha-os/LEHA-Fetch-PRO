/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { videoInfo, pairSources } from '../mediaIndex.js';
import { catalog } from '../catalog.js';
function box(type, ...contents) {
  const head = Buffer.alloc(8);
  const buffer = Buffer.concat([head, ...contents]);
  buffer.writeUInt32BE(buffer.length);
  buffer.write(type, 4);
  return buffer;
}
function segment(time) {
  const data = Buffer.alloc(36);
  data.writeUInt32BE(1000, 8);
  data.writeUInt32BE(time, 12);
  data.writeUInt16BE(1, 22);
  data.writeUInt32BE(1000, 28);
  return box('sidx', data);
}
test('fragmented movie uses the last indexed end time, not the first segment duration', () => {
  const track = Buffer.alloc(84);
  track.writeUInt32BE(720 * 65536, 76);
  track.writeUInt32BE(1280 * 65536, 80);
  const movie = box('moov', box('mvhd', Buffer.alloc(100)), box('trak', box('tkhd', track)));
  const info = videoInfo(Buffer.concat([movie, segment(0), segment(1000), segment(7000)]));
  assert.equal(info.duration, 8);
  assert.equal(info.height, 1280);
  assert.equal(info.aspect, 720 / 1280);
});
test('pair a unique audio stream and a portrait video without query ranges', () => {
  const player = {
    player: true,
    kind: 'video',
    url: 'blob:https://example.org/one',
    duration: 136.03,
    aspect: 9 / 16,
    caption: 'Portrait',
  };
  const video = {
    url: 'https://example.org/sample.mp4',
    kind: 'video',
    ext: 'mp4',
    height: 1280,
    aspect: 9 / 16,
    duration: 136,
    hasAudio: false,
  };
  const audio = { url: 'https://example.org/music.m4a', duration: 136.05, audioOnly: true };
  pairSources([video, audio], [player]);
  const rows = catalog([video, player, audio], (key) => key);
  assert.equal(rows.filter((x) => x.kind === 'video').length, 1);
  const row = rows.find((x) => x.kind === 'video');
  assert.equal(row.url, video.url);
  assert.equal(row.audioUrl, audio.url);
  assert.equal(row.saveAs, 'Portrait.mp4');
});
test('do not guess when multiple soundtracks fit', () => {
  const player = { url: 'blob:https://example.org/p', duration: 23, aspect: 0.56 };
  const video = { duration: 23, aspect: 0.56, hasAudio: false };
  pairSources(
    [
      video,
      ...['a', 'b'].map((name) => ({
        url: 'https://example.org/' + name,
        duration: 23,
        audioOnly: true,
      })),
    ],
    [player],
  );
  assert.equal(video.audioUrl, undefined);
});
