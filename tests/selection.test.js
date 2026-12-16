/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../catalog.js';
import { samePlayer, videoInfo } from '../mediaIndex.js';

const player = {
  url: 'blob:https://example.com/player',
  player: true,
  kind: 'video',
  duration: 62.3,
  aspect: 1.777,
  caption: 'A coastal walk',
  thumbnail: 'poster.jpg',
};
const source = {
  kind: 'video',
  name: 'clip.mp4',
  ext: 'mp4',
  url: 'https://cdn.fbcdn.net/clip.mp4?bytestart=0&byteend=256',
  duration: 62.34,
  aspect: 1.778,
};
test('a visible player is retained in the presence of range requests', () => {
  const rows = catalog([player, source], (x) => x);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].display, player.caption);
  assert.equal(rows[0].thumbnail, 'poster.jpg');
  assert.equal(rows[0].url, player.url);
  assert.equal(catalog([player, source], (x) => x, true).length, 2);
});
test('ambiguous matches never receive another post caption', () => {
  assert.equal(samePlayer(source, [player]), player);
  assert.equal(
    samePlayer(source, [player, { ...player, url: 'blob:https://example.com/second' }]),
    undefined,
  );
  assert.equal(samePlayer({ ...source, duration: 20 }, [player]), undefined);
});
test('choose the highest resolution among the matched streams', () => {
  const low = { ...source, height: 480, post: player.url, caption: player.caption };
  const high = { ...low, url: source.url.replace('clip', 'large'), height: 1080 };
  const rows = catalog([low, player, high], (x) => x);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].url, high.url);
  assert.equal(rows[0].saveAs, 'A coastal walk.mp4');
});
test('reject incomplete and malformed MP4 boxes without looping', () => {
  assert.equal(videoInfo(new Uint8Array(8)), undefined);
  assert.equal(videoInfo(Uint8Array.from([0, 0, 0, 98, 109, 111, 111, 118])), undefined);
});
