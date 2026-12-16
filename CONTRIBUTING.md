# Contributing

Use Node.js 22 or later. Run `npm install`, then `npm test` and `npm run firefox`. Load the root manifest in a disposable Chromium profile. Test only with synthetic or authorized media.

Keep modules small, use English for code and comments, update both language catalogs and add regression tests. Preserve the project header wherever the file format supports comments. Never commit tokens, private URLs, personal download history or signing files.

A pull request should state the affected browser, reproduction steps, changes, tests and outstanding limitations. Include light and dark screenshots for interface changes. Review any new browser permissions explicitly.

Example commits

- `fix: reject changed validators before resuming a range`
- `test: cover separate audio in HLS master playlists`
- `docs: clarify Android share receiver setup`
