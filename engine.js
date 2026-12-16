/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */
import { dispatch } from './downloader.js';
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.type !== 'engine' || sender.id !== chrome.runtime.id || sender.tab) return;
  dispatch(message).then(
    () => reply({ ok: true }),
    (error) => reply({ error: error.message }),
  );
  return true;
});
