# Release verification

LEHA Fetch Studio 1.0.0 · 2026-12-16

## Executed

- Node.js 26 on Windows. JavaScript syntax checks and all five Node tests passed. The test suite covers signed URL preservation, filename sanitization, preview ranking, HLS variant and alternate audio selection, rejection of encrypted and live examples, five retries, durable checkpoints and changed ETag rejection.
- Chrome 159 in a fresh local test profile. Loaded the unpacked extension, exercised resource discovery on a loopback page and started a ZIP job from the popup. Paused at 8,388,608 bytes, reloaded the manager and resumed. The next attempt probed the server again and skipped the first eight committed blocks. The final 14,680,742 bytes matched the source byte for byte.
- Local FFmpeg worker combined separately synthesized H.264 and AAC inputs. The resulting 12,366-byte MP4 contained both video and sound handler identifiers.
- A local finite HLS fixture with one synthetic MPEG-TS segment passed through the stream engine and FFmpeg. The 12,664-byte output contained MP4 file type, video and sound identifiers. These are container checks, not playback or synchronization tests.
- The DASH parser resolved a static four-second template to one initialization resource and two numbered media resources. No end-to-end DASH playback test.
- Captured light and dark popup screenshots and confirmed that selecting the Vietnamese catalog changed the options document language.
- Built the alternate Firefox manifest and copied its runtime files. The Android, iOS and PWA projects are source targets.

## Outstanding validation

No live social network, music service, protected source or account testing. No guarantee of a particular rendition or complete metadata. No measured throughput benchmark, actual power loss, operating system restart, quota exhaustion or live signed-link renewal test. No runtime validation of Firefox, Edge, Android, iOS or installed web sharing. No extension store review, app signing, GitHub publication or legal clearance of third-party redistribution.

## Reproduce

Run `npm ci` and `npm test`. For a manual browser check, serve a test file larger than 10 MiB over loopback with byte ranges, an ETag and a delayed second half. Load the extension, start the file, pause, reload the manager and resume. Compare the original and exported file hashes and inspect the requested intervals. Repeat with a changed ETag to verify refusal.


## Popup and video export revision

Eight automated tests passed. A Chrome fixture with 40 byte-range links for one simulated Facebook CDN path produced a single candidate. The popup detected a locally generated 1920 × 1080 MP4 with H.264 and AAC, saved one file with its title and resolution and preserved the source bytes. The video validator rejected JSON, audio-only MP4 and a detached fragment. A live Facebook session was not tested.

## In-place download revision

A local page with two independent posts was loaded in Chrome. The popup page at 325 CSS pixels showed two post captions, one poster image and one canvas frame extracted from a video without a poster. The second download was paused and resumed in place, then the popup page was closed. The queue view showed completion after reopening. The final filename contained the second caption and 1080p, and the bytes matched the synthetic source. No additional visible download tab was created. This exercised the unpacked Chrome extension with its popup document in a test page. A live social feed, Firefox background lifetime and mobile behavior remain unverified.

## Selection and discovery revision

Tested in a temporary Chrome profile using a local feed with a blob video, post caption, five simulated CDN paths and image resources. The item retained the post title and frame and matched one synthetic MP4 by its header. The toolbar count changed from 8 to 9 when a new image appeared. Five visible preview images loaded. Chrome confirmed the context menu entry existed, and a page that cancelled the native menu displayed the local LEHA command after a right-click. Native menu placement in the user's browser was not inspected.

Two selected images, a filtered single result and eight images in a separate Download all action produced eleven completed browser download records. This fixture did not use an authenticated Facebook feed. A server may withhold headers or the player may restrict frame extraction. Matches based on dimensions and timing are suggestions.

## Player export revision

Fifteen automated tests passed, including regressions for multi-index MP4 timing and ambiguous audio matches. A Chrome test with a real MediaSource player backed by local fixtures exercised these paths:

- The file-backed blob download matched the original 18,089 bytes.
- Separate portrait video and audio with no range query parameters were matched, merged and exported. Reopening the MP4 in Chrome yielded 720 × 1280, eight seconds, advancing playback and decoded audio.
- A manual partial recording from a playing test element produced a playable 720 × 1280 MP4 with decoded audio (about 1.51 seconds before manual stop).

The tests used synthetic fixtures. They do not establish availability of any specific social media clip. Recording re-encodes playback and only works with accessible, unprotected media.
