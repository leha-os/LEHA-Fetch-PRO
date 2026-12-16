/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, fullSource } from '../catalog.js';
import { inspectVideo } from '../videoCheck.js';
import { classify } from '../sniffer.js';
const t = (key) => (key === 'video' ? 'Video' : key);
const path =
  'https://scontent.example.fbcdn.net/o1/AQOAL1i3TNlv34Q7oM7xGG8hBo5czIWlFYcr0zB2K.mp4?sig=a%2Bb%20x';
test('one CDN item per path, preserving signed parameters', () => {
  const rows = catalog(
    Array.from({ length: 40 }, (_, i) =>
      classify({ url: path + '&bytestart=' + i + '&byteend=' + (i + 10) }),
    ),
    t,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].display, 'Video Facebook');
  assert.equal(fullSource(rows[0].url), path);
  assert.equal(
    fullSource('https://example.org/a.mp4?range=5-15'),
    'https://example.org/a.mp4?range=5-15',
  );
});
test('keep named media and suppress segments, icons and small previews', () => {
  const rows = [
    classify({ url: path, title: 'Coastal morning | Facebook' }),
    ...['seg-01.ts', 'file.m4s', 'favicon.ico', 'avatar.png', 'preview.mp4'].map((name) =>
      classify({ url: 'https://example.org/' + name, size: 9000 }),
    ),
  ];
  assert.equal(catalog(rows, t).length, 1);
  assert.equal(catalog(rows, t)[0].saveAs, 'Coastal morning.mp4');
  assert.equal(catalog(rows, t, true).length, 6);
});
test('text and media fragments cannot be exported as video', async () => {
  for (const text of ['<html>Sign in</html>', '{"error":true}', '#EXTM3U', '0000moof'])
    await assert.rejects(
      inspectVideo(new Blob([text]), new AbortController().signal),
      /invalidVideo/,
    );
});
