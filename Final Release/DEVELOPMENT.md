# Hayklor V2.3.0
Owner and sole developer Kwrwzky · © 2026 Kwrwzky. Source code under the [zlib License](LICENSE).

Open www/index.html in a modern browser. All runtime files are local. The APK loads those same assets without a web server.
The state stays on schema 2 under life-os-state-v1. Export a backup before updating.
Keep your previous backup. Do not open a 2.3.0 export in older builds that do not know the split storage or task archive.

## Source layout
- www contains the complete static application with its original artwork and fonts.
- android contains the Java WebView shell and release build script. Version code 9. Installed application ID com.hayclor.os.preview.
- icons contains the original artwork and generation script.
- tests contains the regression suite, a Chromium runner, touch tests, the complete 37-step tour check, an upgrade test and test records.
- RELEASE-AR.md documents changes and limitations.

## Working with languages

Open the Language panel directly below Appearance on the Cycle tab. On first launch the app takes the primary language of the device or browser. All regional variants map to ar, en, fr, de, es, ko or zh (Simplified Chinese). Other languages use English. The app stores the selection on this device under hayklor.language.v1, separate from the schedule and its backups.

The www/language.js loader sets the document language and direction and binds static text once. It requests a single local script from www/locales on startup and another only when the language changes. The app works offline. A failed switch leaves the previous language in place. Android file and share dialogs use the system language. Notification text comes from the active pack.

When adding copy, use the same key in all seven packs, preserve numbered placeholders such as {0}, and add a {{key}} binding in index.html or reference L.key in app.js. Use tr for formatted phrases. Keep user names, notes and links out of the translation system. Run tests/language-switch.cjs and tests/locales.cjs after editing copy.

## Data and migration

The current document under life-os-state-v1 includes the live book, 45 recent chart ratios, assignment snapshots, archives and pointers. Settings and the historical journal are stored in separate hayklor.23.prefs and hayklor.23.log slots. A changed layer is written to the unused slot first. A successful root update commits the switch. Reading a current task does not parse the journal. An import stores one full pre-restore document, which is also checked on rollback. Confirmed file writes have their own flag. Sharing, copying or attempting an unconfirmed download does not set it.

Exports retain version 2 task semantics. fileInfo.format 3 adds a timestamp and CRC-32 of the serialized payload before the crc property, using UTF-16LE code units. This detects accidental corruption. An archive keeps the ID, progress, task definition and note. Restoring a task deliberately leaves it unscheduled. Imported legacy tasks have a tracking start instead of a made-up creation date.

Historical rows contain full and half entries, actual lost ticks, actual percentage points lost, due units, credit, peak progress and closing progress. The open book travels with clock checkpoints. Only closed cycles before the active cycle count toward reports. A rewind retains a future row for undo, which is replaced on the next close. After 120 recent detailed cycles, the oldest 30 are folded into a summary with totals, peak and closing values. The journal remains local. Keep backups outside the app.

## Android 2.3.0

The packaged build reuses the 2.2.0 WebView shell with version and manifest changes. ReminderReceiver was assembled separately into classes2.dex on a host without the Android SDK. The Java equivalent is in android/src. A build using build.sh compiles both the shell and receiver from Java. Its binary layout can differ. The shipped APK retains the original signing lineage. Private signing assets are excluded.

IDs 4801 to 4803 carry the live window text. IDs 4901 to 4903 carry recurring localized reminders for the following windows. The receiver stores plans in private preferences, advances late alarms to the next anchored time and rebuilds them after boot or app replacement. Where all rotation groups can rest, the 4901 message carries one bit pattern per group after the first line. Only the first line reaches the notification. Delivery is inexact and requires notification permission. The packaged DEX ran in an API model and the bridge ran in Chromium. No installation on a phone or Android virtual device was tested.


## Building Android from source

The release script targets the original maintainer's signing setup. It expects private keystores, a signing lineage and credentials. None are distributed. A local build signed with your own key cannot update the official installation. Use a distinct application ID for a separate development install.

The toolchain in `android/build.sh` uses aapt, OpenJDK 17, dalvik-exchange, zipalign, apksigner and the Android 23 platform JAR. Set `ANDROID_JAR` if the JAR is in a different location. For independent builds, adapt the signing stage after zipalign to your own keystore. Do not commit signing files or passwords.

For a quick local run, open [www/index.html](www/index.html) in your browser. See [tests/README.md](tests/README.md) for regression tests and [RELEASE-AR.md](RELEASE-AR.md) for release notes.

## Source distribution

The original 2.3.0 runtime, including its historical in-app copyright strings, is preserved. The zlib license in this distribution grants permission to use, modify and redistribute the Hayklor source. The included fonts retain their respective licenses under [www/fonts](www/fonts).
