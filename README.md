<p align="center"><img src="icons/logo_full_light.png" alt="LEHA Fetch" width="360"></p>

# LEHA Fetch Studio

![Version](https://img.shields.io/badge/version-1.0.0-00795D)
![Manifest](https://img.shields.io/badge/manifest-V3-102943)
![JavaScript](https://img.shields.io/badge/JavaScript-ES_modules-102943)
![License](https://img.shields.io/badge/Apache--2.0-00795D)

Discover media in the current tab, download files in parallel and resume supported transfers from local checkpoints.

**LEHA_Fetch_Studio** is a personal project by LEHA. Version 1.0.0 is an unsigned source release. See [verification](VERIFICATION.md) for the tested scope.

## Features

- Inspect HTTP response metadata, DOM elements, CSS backgrounds and resource timing entries. Filter by video, music, images or files.
- Open the toolbar popup, use the media hover button or choose **Download with LEHA Fetch Studio** from the context menu.
- Discover responsive image candidates, common lazy image attributes, direct files, finite HLS playlists and static DASH manifests.
- Rank detected versions using available dimensions, format, bitrate and preview hints. Capture available Media Session and Open Graph metadata. When enabled in Settings, TikTok video jobs attempt to save a credit text file when the page exposes metadata.
- Select individual rows or select all eligible items in the current category and search results. Download all includes results beyond Show more. Three jobs can run concurrently.
- The toolbar badge counts filtered candidates in the current tab. The popup shows the updated total and marks Refresh when the list changes. Refresh updates the results without automatically moving rows while selecting.
- Right-click a page, frame, link, video, image or audio element to use LEHA. Sites that cancel the native context menu can display a local fallback button.
- Run 8, 16 or 32 parallel byte requests per file. Use per-file and global pause/resume controls, five retries for transient request errors and an optional approximate MB/s limit.
- Package compatible video and audio locally with FFmpeg WebAssembly. No proxy or analytics service.
- English and Vietnamese interface, system light and dark themes.

## Screenshots

| Light | Dark |
| --- | --- |
| ![Light popup](assets/popup.png) | ![Dark popup](assets/popup_dark.png) |

The popup captures use a local demonstration fixture. Mobile screenshots are pending device validation. Store artwork is in [assets](assets/).

## Installation

### Chromium desktop

1. Extract **LEHA-Fetch-PRO-v1.0.0**. Keep the folder in a stable location.
2. Open `chrome://extensions` or `edge://extensions`, enable Developer mode and choose **Load unpacked**.
3. Select the extracted root containing `manifest.json`. Allow access to the sites you want to inspect. Reload any previously opened source pages.

No npm install or remote executable code is needed for the packaged extension.

### Firefox

Use the included `dist/firefox/manifest.json` with **about:debugging → This Firefox → Load Temporary Add-on**. Rebuild it after changes with `npm run firefox`. The Firefox manifest uses background scripts. Its event page lifecycle may interrupt transfers. Normal installation requires a signed package. Firefox Android also requires compatible extension APIs and a supported installation channel. Context menus and download behavior can differ by device.

Stock Chrome for Android does not run desktop Chrome extensions. Prefer [Firefox for Android](https://support.mozilla.org/en-US/kb/find-and-install-add-ons-firefox-android) for extension testing. [Kiwi Browser](https://github.com/kiwibrowser/src.next) is archived.

### Mobile sharing

The extension alone cannot register in every system share sheet. See [mobile setup](mobile/README.md) for separate Android, iOS and Web Share Target builds. A shared page address identifies a page. Start playback in an extension-enabled browser to discover its exposed files.

## Usage

1. Open a page you have permission to download from. Start playback to expose delayed resources.
2. Open the toolbar popup. Video cards use the enclosing post text, a poster or a frame preview. Images also have previews. Visible previews may load media from the source. For players with blob URLs, opening the popup can inspect the first 256 KiB of up to 24 media candidates, retry an initial range and request browser metadata. Unmatched ranges are available under Show hidden items. A unique match by duration and aspect ratio is marked as a possible title. Player-only sources without exposed files are identified separately. The list stays still until you select Refresh or reopen it. Show hidden items reveals smaller files and fragments. Check quality requests metadata for up to five direct video candidates and can consume bandwidth. Select a category and narrow the list with search before using **Best**. Adaptive playlists offer a Best option. Direct downloads preserve the exposed version. No upscaling is applied. Inspect the proposed filename.
3. For an adaptive playlist choose **Best**, 4K, 2K, 1080p, 720p, 480p or 360p. Unavailable resolutions fall back to the highest listed variant. For separate direct tracks select the matching audio file from the video row. Confirm that both tracks belong to the same recording.
4. Click Download on a clip to start it in place. Progress appears underneath. Open the queue in the same popup to pause, resume or remove jobs. Chrome uses a hidden offscreen document so closing the popup does not stop transfers. The browser must remain running.
5. In **Settings**, set the per-file speed limit to zero for unrestricted reads. Settings apply to new attempts. Enable expired-link reload only if you accept reloading a source tab containing unsaved changes.
6. Remove old jobs to discard retained links and temporary blocks. This leaves exported files in place.

## Transfer boundaries

- Use only content you are authorized to save. No DRM decryption, private account APIs, signature generation or watermark removal. For owner-provided originals, enter the official direct URL. No guarantee of full-length or maximum-quality sources on YouTube, TikTok, Facebook, Instagram or any other particular service.
- Direct HTTP requests omit cookies. Private URLs, required referrers, signed tokens, anti-hotlink restrictions, missing permissions and protected browser pages can prevent discovery or saving.
- A stable server validator and valid 206 responses are required for safe range resume. Completed 1 MiB blocks persist. Interrupted blocks are requested again. A 200-only or chunked response is read sequentially and restarts on retry. A changed file or missing validator may require removing the job and starting again.
- Automatic link renewal is limited to a still-open original tab, a matching host and path, and a previously recorded validator. On expiry, replay the source and retry. A new path or expired playlist may require a new job.
- Stream support covers finite clear playlists and common single-period DASH lists/templates. Encrypted streams, live streams, discontinuities, byte-range playlists, incompatible codecs and some fragmented formats are unsupported. FFmpeg copies tracks without transcoding. Memory, storage quota and browser limits constrain large exports.
- File-backed blob links depend on the originating document. A complete file-backed blob is saved from its original page. MediaSource playback handles require a matching file. If the source is unavailable, Record clip explicitly records the playing, unprotected video element in real time from the current position. Keep the source tab open. Stop and save or let playback finish. Recording is re-encoded as MP4 or WebM, can lack audio when the player exposes none and stops at roughly 512 MiB. It never captures the microphone, screen or other applications. Recording is excluded from bulk downloads. Canvas export produces a PNG of accessible pixels. Direct image downloads preserve source bytes. Original resolution, metadata and preview detection depend on available evidence.
- Discovery retains the most recent 500 distinct candidates per tab. Timing, estimates, retry scheduling and bandwidth limits depend on the browser. Stream progress uses segment counts. OS shutdown, storage eviction and interruptions during final export may require manual recovery.

## Privacy

No analytics, telemetry, account or relay server. Site access is used to inspect resources, an offscreen document to assemble downloads, tabs to associate pages with jobs, downloads to save files, and local storage plus IndexedDB to persist jobs and blocks. Request URLs can contain private tokens. Use a trusted profile, control site permissions and remove unnecessary jobs. Source servers and CDNs receive direct requests. The static web companion uses a local service worker to process shared form data.

## Tech stack

Manifest V3, vanilla JavaScript modules, WebExtensions, IndexedDB, Fetch, Web Locks, Web Workers, FFmpeg WebAssembly, Android Java and Swift.

## Project structure

| Path | Responsibility |
| --- | --- |
| background.js, content.js, sniffer.js | Discovery, classification, deduplication and menus |
| downloader.js, chunkDownloader.js, resumeManager.js | Queue, transfers and durable checkpoints |
| streams.js, merger.js, muxWorker.js | Manifest resolution and local remuxing |
| popup.*, options.*, manager.*, ui.js | User interfaces |
| en.json, vi.json, _locales/ | Language resources |
| mobile/ | Independent share receivers |
| scripts/, tests/ | Firefox packaging and regression checks |
| icons/, assets/, vendor/ | Branding and third-party runtime |

## Development

Use Node.js 22 or later. Run `npm ci`, `npm test` and `npm run firefox`. The browser release uses local assets only. For listing copy and release notes see [GitHub metadata](GITHUB.md) and [changelog](CHANGELOG.md).

## Roadmap

- Device validation and signed mobile distribution.
- More adaptive playlist fixtures and low-memory exports.
- Improved matching of related renditions and expired links.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Copyright (c) 2026 LEHA. All rights reserved.

Original project code is available under the [Apache License 2.0](LICENSE). The bundled FFmpeg runtime is separately licensed under GPL-2.0-or-later. Read [third-party notices](vendor/NOTICE.md) before redistribution.

