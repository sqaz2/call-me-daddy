# MusicSubject for Android

Installable Android music app with a local listening interface and an Android Media3 playback service. The app reads the production MusicSubject catalogue on launch, on Refresh, and when returning after two minutes. Publishing through the existing song workflow updates the app without rebuilding it.

Home's Quick picks and the Android catalogue share the release index in `data/songs.js`. Run `node scripts/sync-releases.mjs` after editing the release feed. The generated Android entries travel with the songs, not in a second network request. On the Android asset origin, `catalog-cycle.js` supplies the latest announcement date and featured audio to installed clients before they cache the list. This updates both the visible order and Newest first without changing song IDs, version slots, website defaults, or the queue already playing. Android lists locally playable songs only, with one row per song. Run `node --test tests/android-releases.test.js android/tests/catalog.test.cjs` to verify.

## Included in 0.1.4

- Artwork-first playback, song search, genre filters, local saved songs and exact version selection.
- Newest-first queue and Surprise Me using the website's existing catalogue radio engine, preserving its protected story sequences.
- Android-owned queue, foreground playback, media notification, lock-screen/headset controls, audio focus handling and headphone-disconnect pause.
- Song stories open over the player. Back returns to listening without changing the queue, source or playhead. A separate **Explore the full website** action opens the browser.
- A random album occupies one queue slot. Newest first and direct album taps draw once from the distinct playable tracks. Radio retains the engine’s selection. Tapping a named track or video selects that recording. Tapping artwork while playing draws again for albums or cycles a regular song’s versions.
- The album view follows the Media3 audio source, including after a pause, a queue restore or a track change. Watch uses the matching silent `.picture.mp4` stream with the native position as its clock. Back exits expanded video, then video, then the story.
- Seek, previous/next, Up next and exact recording sharing.
- Last queue and position restored after process death, paused until the listener presses Play.
- Cached catalogue for browsing during connection problems. Songs still stream; no offline downloads.

Ordinary story pages run in a sandboxed frame on the music site’s origin. The native bridge accepts messages only from the packaged top-level app. The app renders album controls from the live catalogue. Saved songs stay in the app’s own storage.

## Build

Requirements: JDK 17, Android SDK platform 36, build tools 35.0.0. Android 8.0 or later, with an up-to-date Android System WebView.

```sh
cd android
./gradlew assembleDebug lintDebug
```

`app/build/outputs/apk/debug/app-debug.apk` installs as `com.musicsubject.player.preview`; CI publishes it as a GitHub Actions artifact. Debug signing is for previews and is not the production app identity.

For the signed app (`com.musicsubject.player`), restore the private MusicSubject Android signing backup and provide:

- `MUSICSUBJECT_KEYSTORE`: absolute keystore path
- `MUSICSUBJECT_STORE_PASSWORD`: private store password
- `MUSICSUBJECT_KEY_PASSWORD`: private key password

Alias: `musicsubject`. Then run `./gradlew assembleRelease bundleRelease lintRelease`. Preserve this signing key for every update and increment `versionCode`. Never commit the keystore or passwords. The first signed installer and the private signing backup are retained separately from the source repository.

## Validation

```sh
node --test android/tests/catalog.test.cjs
node --test tests/playback-sync.test.js
node --test tests/*.test.js tests/*.test.mjs
node scripts/sync-releases.mjs --check
node scripts/build-song-social.mjs
node android/tests/browser-check.cjs
```

`android/tests/browser-check.cjs` uses Playwright. It checks the 393 × 852 interface, loading the repository catalogue, passing playback commands, rendering native next-track state, favourites, search, a newly published song appearing on Refresh, and cached-catalogue retention after a network failure. Set `NODE_PATH` to the Playwright install and optionally `CHROME_PATH` to an existing Chromium executable. For all ten album tracks, a real MP3 clock stands in for native position updates. The test checks Watch synchronization, single-window browsing, Back, and rapid track changes. The bridge is mocked, so Android playback needs separate verification.

Before calling the app device-verified, install the signed APK on a phone and check:

1. Tap artwork once; verify the actual audio, title, version and artwork agree.
2. Lock the screen, wait across the end of a short song, and verify the next recording plays with updated metadata.
3. Use lock-screen and Bluetooth play/pause/next/previous, including rapid skips.
4. Switch apps and rotate the phone; return and verify queue and position are preserved.
5. Unplug headphones, receive an audio interruption, and verify pause/focus handling.
6. Interrupt the network and retry, then refresh the catalogue while music is playing.
7. Close/reopen the activity while playing, and stop/restart the process to check paused restoration.
8. Open **Album & videos** on Gimme a Minute, verify the active row, and tap Watch mid-song. Confirm that Back and closing the story leave the same song playing at the expected position.
9. Try **Random song** several times, then choose a track by name. Confirm that Next advances to another release and Previous returns to the chosen recording.

## Beta distribution

Version 0.1.4 (code 5) uses the release package ID. An installer signed with the original certificate can update the published 0.1.2 (code 3) app in place. Preview builds use a separate package and retain their own saved songs. Update the public download and its checksum together when distributing a new release.
