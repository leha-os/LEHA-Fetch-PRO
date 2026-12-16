/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import 'fake-indexeddb/auto';
import { classify, rank, safeName } from '../sniffer.js';
import { transfer, retry } from '../chunkDownloader.js';
import { hls } from '../streams.js';
import { read, clear } from '../resumeManager.js';

test('signed URLs and names', () => {
  const url = 'https://example.org/stream?token=a%2Bb';
  assert.equal(classify({ url, mime: 'audio/flac' }).url, url);
  assert.equal(classify({ url, mime: 'application/dash+xml' }).ext, 'mpd');
  assert.equal(classify({ url: 'javascript:alert(1)' }), undefined);
  assert.equal(safeName('../test.zip'), '_test.zip');
});
test('full recording wins over preview', () => {
  assert.ok(
    rank({ kind: 'music', ext: 'wav', url: 'song' }) >
      rank({ kind: 'music', ext: 'flac', url: 'preview' }),
  );
});
test('master playlist chooses resolution and alternate audio', () => {
  const master =
    '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",URI="audio.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=5,RESOLUTION=1280x720\nlo.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=9,RESOLUTION=1920x1080,AUDIO="a"\nhi.m3u8';
  const base = 'https://example.org/';
  assert.deepEqual(hls(master, base), { variant: base + 'hi.m3u8', audio: base + 'audio.m3u8' });
  assert.equal(hls(master, base, 720).variant, base + 'lo.m3u8');
  assert.throws(() => hls('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128\n#EXT-X-ENDLIST', base));
  assert.throws(() => hls('#EXTM3U\nsegment.ts', base));
});
test('five retries with exponential backoff', async () => {
  const waits = [];
  await assert.rejects(
    retry(
      () => {
        throw Error('network');
      },
      new AbortController().signal,
      async (ms) => waits.push(ms),
    ),
  );
  assert.deepEqual(waits, [500, 1000, 2000, 4000, 8000]);
});
test('resume skips committed ranges and refuses changed validators', async (t) => {
  const source = Buffer.alloc(2 ** 21 + 4000);
  for (let i = 0; i < source.length; i++) source[i] = i % 251;
  const calls = [];
  let tag = '"a"';
  const server = createServer((req, res) => {
    const [, first, last] = req.headers.range.match(/bytes=(\d+)-(\d+)/);
    calls.push(req.headers.range);
    res.writeHead(206, {
      ETag: tag,
      'Content-Range': 'bytes ' + first + '-' + last + '/' + source.length,
    });
    res.end(source.subarray(+first, +last + 1));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const job = { id: 'sample', url: 'http://127.0.0.1:' + server.address().port + '/file' };
  const load = (controller, progress = () => {}) =>
    transfer(job, { threads: 1 }, controller.signal, async () => {}, progress);
  const stop = new AbortController();
  await assert.rejects(load(stop, () => stop.abort()));
  assert.equal((await read(job.id, 0)).size, 1048576);
  tag = '"b"';
  await assert.rejects(load(new AbortController()), /changed/);
  tag = '"a"';
  const blob = await load(new AbortController());
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()), source);
  assert.equal(calls.filter((x) => x === 'bytes=0-1048575').length, 1);
  await clear(job.id);
  assert.equal(await read(job.id, 0), undefined);
});
