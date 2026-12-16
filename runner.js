/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

let pending;
async function prepare() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({
    url: 'engine.html',
    reasons: ['BLOBS', 'WORKERS'],
    justification:
      'Assemble local media blocks, verify tracks and export downloads after the popup closes.',
  });
}
/** One hidden document per profile, shared by all download jobs. */
export async function run(action, id) {
  pending ??= prepare().finally(() => (pending = null));
  await pending;
  for (let i = 0; i < 12; i++) {
    const response = await chrome.runtime
      .sendMessage({ type: 'engine', action, id })
      .catch(() => null);
    if (response?.ok) return;
    if (response?.error) throw Error(response.error);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw Error('failure');
}
