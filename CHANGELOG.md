# Changelog

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Download playable file-backed blobs from the source page, inspect fragmented MP4 timing, suggest a unique matching soundtrack and offer an explicit recording action for eligible players.

- Restored the filtered toolbar count and added image previews, player-first video cards, broader context menu coverage, selection controls and batch downloads.

- Inline download progress and queue controls, background transfers, per-post titles, video thumbnails and explicit player-only states.

- Stable popup snapshots, hidden fragments, grouped CDN ranges and human-readable export names.
- Optional resolution checks and video validation before saving. TikTok credit files are opt-in.

## [1.0.0] - 2026-12-16

Author: LEHA

### Added

- Manifest V3 resource discovery, filters, hover actions and downloads dashboard.
- Parallel HTTP ranges, IndexedDB checkpoints, retry backoff and per-file speed limits.
- Local MP4 remuxing for compatible unencrypted HLS and DASH video on demand.
- English and Vietnamese interface catalogs, light and dark themes.
- Firefox build script, Android and iOS share receiver sources and installable web share target.
- Local integration tests and store artwork.

### Known limitations

- Resume depends on server capabilities. Keep the downloads tab open.
- Mobile builds are unsigned and require device validation.
- Protected media, live recording and platform-specific private APIs are outside this release.
