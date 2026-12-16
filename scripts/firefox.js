/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { cp, mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
const manifest = JSON.parse(await readFile('manifest.json'));
manifest.permissions = manifest.permissions.filter((p) => p !== 'offscreen');
manifest.background = { scripts: ['background.js'], type: 'module' };
manifest.browser_specific_settings = {
  gecko: {
    id: 'fetch@leha.studio',
    strict_min_version: '140.0',
    data_collection_permissions: { required: ['none'] },
  },
  gecko_android: { strict_min_version: '142.0' },
};
await mkdir('dist/firefox', { recursive: true });
for (const file of await readdir('.')) {
  if (
    /\.(js|html|css)$/.test(file) ||
    ['en.json', 'vi.json', '_locales', 'vendor', 'icons', 'LICENSE'].includes(file)
  )
    await cp(file, 'dist/firefox/' + file, { recursive: true });
}
await writeFile(
  'dist/firefox/runner.js',
  (await readFile('runner.js', 'utf8')).split('*/')[0] +
    '*/\nimport { dispatch } from "./downloader.js";\nexport const run = (action,id) => dispatch({action,id});\n',
);
await writeFile('dist/firefox/manifest.json', JSON.stringify(manifest, null, 2));
