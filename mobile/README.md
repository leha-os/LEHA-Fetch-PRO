# Mobile sharing

These are independent, unsigned source targets. They receive shared links where the sending app offers a compatible share type. They do not share the browser extension's cookies, storage or active download queue.

## Android

Open the android directory in Android Studio with JDK 17, SDK 35 and Gradle 8.9. With Gradle on PATH, run `gradle :app:assembleDebug`. Install the resulting debug APK on an Android 10+ test device. Share text containing an HTTPS URL and choose LEHA Fetch Studio. Choose the system DownloadManager for a direct file or open a playback page in a browser. Sharing a page to the direct-file action may save HTML.

## iOS

On macOS install Xcode and XcodeGen. Run `xcodegen generate` in ios and open LEHA_Fetch_Studio.xcodeproj. Choose a development team, set unique parent and child bundle IDs and run Fetch on the device. Enable LEHA Fetch Studio under More in the share sheet if needed. The embedded share extension accepts a URL or plain text and exports direct HTTPS downloads through the Files picker. Keep it open. iOS can terminate extensions that exceed time or memory budgets.

## Web Share Target

Serve the web directory as static HTTPS content with index.html as the directory index and the correct web manifest MIME type. Install the PWA in a browser with Web Share Target support and open it once to activate the service worker. Share a URL, then tap the displayed action. The worker consumes the POST locally. Browser cross-origin rules can cause navigation instead of downloading. No backend application is required.

## Manual checks

Test a direct HTTPS file, a playback page, plain text without a URL, cancellation, offline mode, language changes and a second share. Check that the displayed hostname matches the intended source before confirming.

