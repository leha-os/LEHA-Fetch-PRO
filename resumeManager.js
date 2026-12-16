/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

const database = new Promise((resolve, reject) => {
  const request = indexedDB.open('leha-fetch', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('parts');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
/** Acknowledge writes only after the transaction commits. */
async function transaction(mode, operation) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('parts', mode);
    const request = operation(tx.objectStore('parts'));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
export const read = (id, i) => transaction('readonly', (s) => s.get([id, i]));
export const write = (id, i, data) => transaction('readwrite', (s) => s.put(data, [id, i]));
export const clear = (id) =>
  transaction('readwrite', (s) =>
    s.delete(IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])),
  );
