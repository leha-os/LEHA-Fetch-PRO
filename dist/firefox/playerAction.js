/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { api, t } from './ui.js';
import { safeName } from './sniffer.js';
export async function playerAction(id, item, action) {
  const name = safeName(item.display + (item.height ? ' - ' + item.height + 'p' : ''));
  return api.tabs
    .sendMessage(
      id,
      {
        type: 'playerAction',
        url: item.url,
        action,
        name,
        stopLabel: t('recordStop'),
        failureLabel: t('recordFailed'),
      },
      { frameId: item.frame || 0 },
    )
    .catch(() => 'recordFailed');
}
