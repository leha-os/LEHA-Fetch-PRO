/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

/** Offscreen documents only expose runtime. Forward a fixed set of operations to the worker. */
const api = globalThis.browser || chrome;
async function request(operation, value) {
  const result = await chrome.runtime.sendMessage({ type: 'bridge', operation, value });
  if (!result || result.error) throw Error(result?.error || 'failure');
  return result.value;
}
export const client = api.storage?.local
  ? api
  : {
      runtime: chrome.runtime,
      storage: {
        local: {
          get: (value) => request('read', value),
          set: (value) => request('write', value),
          remove: (value) => request('delete', value),
        },
      },
      downloads: {
        download: (value) => request('save', value),
        search: (value) => request('status', value),
        cancel: (value) => request('cancel', value),
      },
      tabs: { get: (value) => request('tab', value), reload: (value) => request('reload', value) },
    };
export async function bridge({ operation, value }) {
  switch (operation) {
    case 'read':
      return api.storage.local.get(value);
    case 'write':
      return api.storage.local.set(value);
    case 'delete':
      return api.storage.local.remove(value);
    case 'save':
      return api.downloads.download(value);
    case 'status':
      return api.downloads.search(value);
    case 'cancel':
      return api.downloads.cancel(value);
    case 'tab':
      return api.tabs.get(value);
    case 'reload':
      return api.tabs.reload(value);
    default:
      throw Error('unsupported');
  }
}
