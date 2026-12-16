/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import createCore from './vendor/ffmpeg-core.js';
self.onmessage = async ({ data }) => {
  try {
    const core = await createCore({
      wasmBinary: await (
        await fetch(new URL('./vendor/ffmpeg-core.wasm', import.meta.url))
      ).arrayBuffer(),
    });
    const args = [];
    for (const [i, blob] of data.entries()) {
      const name = 'input' + i;
      core.FS.writeFile(name, new Uint8Array(await blob.arrayBuffer()));
      args.push('-i', name);
    }
    if (data.length > 1) args.push('-map', '0:v:0', '-map', '1:a:0');
    if (core.exec(...args, '-c', 'copy', '-movflags', '+faststart', 'output.mp4') !== 0)
      throw Error('mux');
    self.postMessage(new Blob([core.FS.readFile('output.mp4')], { type: 'video/mp4' }));
  } catch {
    self.postMessage(null);
  }
};
