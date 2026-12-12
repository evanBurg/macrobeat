# Macrobeat TV (Android TV shell)

A thin native shell: discovers the Macrobeat server on the LAN (mDNS `_macrobeat._tcp.`),
then shows `http://<host>:<port>/tv?speaker=1` full screen in a WebView. The page renders the
party screen and plays audio through an HTML5 `<audio>` element.

- Package `com.macrobeat.tv`, minSdk 24, compile/target SDK 35, AGP 8.7.3, Kotlin 2.0.21, Gradle 8.10.2.
- No third-party dependencies.

## Build

Android Studio: open the `android-tv/` folder, let it sync (it regenerates
`gradle/wrapper/gradle-wrapper.jar`, which is a binary and not included here), then Run or
Build > Build APK.

Command line (JDK 17 + Android SDK with platform 35 and build-tools; set `ANDROID_HOME` or
`local.properties` with `sdk.dir=...`):

```
cd android-tv
gradle wrapper        # once, only if gradle/wrapper/gradle-wrapper.jar is missing
./gradlew assembleDebug
```

Output: `app/build/outputs/apk/debug/app-debug.apk`.
(If `gradlew` is not executable: `chmod +x gradlew`, or `git update-index --chmod=+x gradlew`.)

## Sideload

1. On the TV: Settings > About, tap Build number 7 times; then Developer options > enable
   USB/ADB debugging (and network debugging if offered).
2. From your computer:

```
adb connect <tv-ip>:5555
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## Usage

- On launch the app browses for Macrobeat servers. Pick one, or choose
  "Enter address manually..." (`host` or `host:port`, default port 5000).
- The last server is remembered and auto-connected on next launch.
- To get back to the picker from the player: press Menu, or long-press Back.
  Short Back exits the app.
- If the page fails to load, a retry screen shows the URL, retries every 5 s, and has
  "Retry now" and "Change server" buttons.

## Web-side hooks

The page may define:

```js
window.macrobeatTv = {
  onKey(name) { /* ... */ },
};
```

The shell calls `window.macrobeatTv?.onKey('<name>')` for these names:
`MEDIA_PLAY_PAUSE` (play, pause and play/pause keys), `MEDIA_NEXT`, `MEDIA_PREVIOUS`,
`DPAD_UP`, `DPAD_DOWN`, `DPAD_LEFT`, `DPAD_RIGHT`, `DPAD_CENTER` (center or Enter).
All of these keys are consumed by the shell (not handled natively) while the page is shown.

A JavaScript interface `MacrobeatAndroid` is injected:

- `MacrobeatAndroid.isTv(): boolean` - true on Android TV / leanback devices.
- `MacrobeatAndroid.appVersion(): string` - the app versionName.

The WebView user agent also has ` MacrobeatTV/<version>` appended. Autoplay without a user
gesture is enabled, and navigation is restricted to the server's host:port.
