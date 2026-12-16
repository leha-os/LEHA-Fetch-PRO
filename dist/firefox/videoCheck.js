/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

/** Reject text responses, isolated segments and audio-only MP4 before exporting. */
export async function inspectVideo(blob, signal) {
  const head = new Uint8Array(await blob.slice(0, 256).arrayBuffer());
  const text = new TextDecoder('latin1').decode(head);
  let ext;
  if (/^(ftyp|moov|wide|free|mdat|skip)$/.test(text.slice(4, 8)))
    ext = text.includes('qt  ') ? 'mov' : 'mp4';
  else if (head[0] === 26 && head[1] === 69 && head[2] === 223 && head[3] === 163)
    ext = text.includes('webm') ? 'webm' : 'mkv';
  else if (text.startsWith('OggS')) ext = 'ogv';
  else if (text.startsWith('RIFF') && text.slice(8, 12) === 'AVI ') ext = 'avi';
  else if (text.startsWith('FLV')) ext = 'flv';
  else if (head[0] === 0 && head[1] === 0 && head[2] === 1 && head[3] === 186) ext = 'mpg';
  else throw Error('invalidVideo');
  if (!['mp4', 'mov', 'webm'].includes(ext)) return { ext };
  signal.throwIfAborted();
  const video = document.createElement('video');
  const url = URL.createObjectURL(
    blob.slice(0, blob.size, ext === 'webm' ? 'video/webm' : 'video/mp4'),
  );
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(Error('invalidVideo'));
      const timer = setTimeout(fail, 15000);
      const stop = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        reject(signal.reason);
      };
      signal.addEventListener('abort', stop, { once: true });
      video.preload = 'metadata';
      video.onerror = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        fail();
      };
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        if (!video.videoWidth || !video.videoHeight || !(video.duration > 0)) return fail();
        resolve({ ext, height: video.videoHeight, width: video.videoWidth });
      };
      video.src = url;
    });
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
