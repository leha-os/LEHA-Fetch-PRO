/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { api, $, t } from './ui.js';
const options = await api.storage.local.get({
  language: 'en',
  threads: 8,
  rate: 0,
  floating: true,
  refresh: false,
  credits: false,
});
for (const [key, value] of Object.entries(options))
  $(key)[typeof value === 'boolean' ? 'checked' : 'value'] = value;
$('settings').onsubmit = async (event) => {
  event.preventDefault();
  try {
    await api.storage.local.set({
      language: $('language').value,
      threads: Number($('threads').value),
      rate: Number($('rate').value),
      floating: $('floating').checked,
      refresh: $('refresh').checked,
      credits: $('credits').checked,
    });
    if (options.language !== $('language').value) location.reload();
    else $('notice').textContent = t('saved');
  } catch {
    $('notice').textContent = t('failure');
  }
};
