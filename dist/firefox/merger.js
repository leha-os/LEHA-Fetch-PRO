/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

/** Run the local single-threaded core in a disposable worker. */
export function merge(inputs, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('muxWorker.js', import.meta.url), { type: 'module' });
    function close() {
      signal.removeEventListener('abort', abort);
      worker.terminate();
    }
    function abort() {
      close();
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => {
      close();
      if (data instanceof Blob) resolve(data);
      else reject(Error('mux'));
    };
    worker.onerror = () => {
      close();
      reject(Error('mux'));
    };
    worker.postMessage(inputs);
  });
}
