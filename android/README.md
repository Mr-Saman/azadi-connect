# Azadi Connect for Android · آزادی کانکت

A native Kotlin / Jetpack Compose companion to the Windows app, with the Windows Damavand artwork, Kashi Firoozeh and Shab tokens, local Kashi/Inter fonts, English/LTR and Persian/RTL, and light/dark themes.

<img src="../docs/screenshots/android/persian-dark.png" alt="Persian dashboard" width="220"> <img src="../docs/screenshots/android/updates.png" alt="Update center" width="220"> <img src="../docs/screenshots/android/applications-light.png" alt="Android app selection" width="220">

## Capabilities

- A mobile connection dashboard with real outbound verification, transfer totals, session duration and latency.
- Encrypted, device-local profiles using an AES-GCM key held in Android Keystore. Backups and device-to-device extraction are excluded.
- Text/file and offline batch import: WireGuard, VLESS/Reality, modern VMess, Shadowsocks, Trojan, Hysteria2, TUIC, TLS/TUN OpenVPN, SOCKS5 and HTTP(S).
- Full-device or selected-app VPN routing through Android's VpnService UID allowlist. No root and no separate VPN app required.
- A foreground notification with Disconnect, safe stop/revoke cleanup and network-interface monitoring.
- Session timers: 15/30/60/120 minutes, cancellation and elapsed-time countdown.
- Dismissible Snackbar messages and persistent, redacted diagnostics.
- A separate Updates tab with direct download, progress, speed and estimated remaining time. It checks the release URL, size, SHA-256, package identity, newer version code **and the installed signing certificate**. Android owns final installation consent.
- A link to Android's **Always-on VPN / Block connections without VPN** controls. A UI toggle cannot silently enable Android's system lock.

## Install and use

Requires **Android 8.0+ (API 26), arm64-v8a or x86_64**. This build does not support 32-bit phones.

1. Install the [signed Android release](https://mr-saman.github.io/azadi-connect/#download). If migrating from a debug build, save your original configuration files and links before uninstalling it. Uninstalling deletes local data.
2. Add your own profile through Profiles → Add. Enter OpenVPN credentials before choosing a file if required.
3. Choose Entire device or select applications under Apps. The picker lists launchable applications visible to Android; unrestricted package visibility is not requested.
4. Tap Connect and accept Android's VPN consent. **Verified** appears only after a request through the VPN outbound succeeds.
5. Set a disconnect timer in Settings if desired.
6. For persistent blocking, open Android VPN settings and explicitly enable Always-on VPN and Block connections without VPN.

There are no bundled VPN accounts. Actual provider compatibility and reliability on your device still need testing.

### Timer and Kill Switch behavior

The deadline uses monotonic elapsed time, so clock changes do not extend a session. The service checks it and schedules an Android idle-aware alarm. Android may delay inexact alarms during Doze/battery saving; this is not a hard real-time timer.

Disconnecting or expiry stops the tunnel. Android system lockdown remains active until **you** disable it in VPN settings. DNS behavior under lockdown, excluded applications and OEM battery policies are controlled by Android; they are not identical to Windows WFP protection.

### Updates and signing

GitHub Releases distributes the signed APK. Install release APKs from GitHub Releases. CI artifacts include debug builds and a temporary unsigned intermediate. Android and the updater reject a change of signer.

Release certificate SHA-256 for org.azadi.connect

`66dfb44be858fba9eb3bacfbe191a75965a5b0beadd248634039086f13b70a8a`

After preparing the pinned core, run the following from the repository root on the trusted signing machine. Set AZADI_KEYSTORE and AZADI_PASSWORD_FILE to the absolute paths of the protected PKCS12 file (alias azadi) and its password file outside the repository. Never generate a replacement key for updates. Keep independent offline backups.

~~~bash
(cd android && ./gradlew --no-daemon :app:assembleRelease :app:testReleaseUnitTest :app:lintRelease)
android/scripts/sign-release.sh
~~~

The signing script checks the pinned certificate fingerprint, package name and alignment before placing the APK in dist/.

### Automatic releases

Configure the repository Actions secrets `AZADI_KEYSTORE_BASE64` (base64 of the original PKCS12, alias `azadi`) and `AZADI_KEYSTORE_PASSWORD` (its password). Keep an independent encrypted backup. Never commit signing material or paste it into chat.

1. Update the version in the root package and lockfile using `npm version X.Y.Z --no-git-tag-version`. Use a higher stable version. Gradle derives the version name and code from the same package version using `major * 10000 + minor * 100 + patch`. Minor and patch must each be below 100.
2. Add `docs/releases/vX.Y.Z.md`, review and merge into `main`. To rehearse, run `gh workflow run windows.yml --ref main -f verify_release=true`. The rehearsal checks the signer and joint manifest and leaves public releases unchanged.
3. Push the matching `vX.Y.Z` tag on that commit. The workflow runs Windows checks and the Android build, lint, unit and emulator tests. An isolated runner checks the source commit against main, signs with the two secrets and verifies the certificate. Only the signing step receives the secrets. Ordinary pushes and pull requests skip signing.
4. The tag workflow publishes the APK, Windows installer, source and license files and a shared `SHA256SUMS.txt` before refreshing [Pages](../docs/SITE.md). It never replaces existing assets. If an earlier step fails, inspect the run and retry the failed jobs. If only Pages failed, rerun Pages alone.

The update center shares this repository's latest stable release API. A newer Windows-only release is reported as having no Android APK. There is no silent installation or downloaded executable code outside Android's package installer.

## Smart routing and shortcuts

The [bilingual guide](../docs/SMART_CONNECT.md) covers Smart Connect, auto failover, the exit-country globe, live traffic and diagnostics. Choose a trusted profile, add the Azadi Connect widget from your launcher or edit Quick Settings to add its tile. The first connection requires Android VPN consent. The two route switches default to off.

## Reproducible build

Prerequisites: **JDK 21**, **Go 1.25.5**, **Android SDK 35**, **Build Tools 35.0.0**, **NDK 28.1.13356709**. Android Studio can install SDK components. Linux CI uses the official Google archives through scripts/install-sdk-linux.sh, with pinned SHA-256 values and normal archive extraction. The checked-in wrapper pins Gradle 8.13 and its SHA-256.

~~~bash
export ANDROID_HOME=/path/to/Android/Sdk
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/28.1.13356709"
# Set JAVA_HOME and put the Go compiler on PATH.
android/scripts/build-core.sh
cd android
./gradlew :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
~~~

Output: **android/app/build/outputs/apk/debug/app-debug.apk**.

The core script pins **sing-box 1.14.3** to commit **7054cac5124465ffdb145870d7c01885566711b1**, retains Go module checksum verification and builds the mobile bridge from source. It includes gVisor, QUIC, WireGuard, uTLS, Clash API and OpenVPN. The upstream Android linker compatibility flag is retained. The AAR and SDK/build caches are generated, not checked into Git.

Behind an HTTPS proxy, configure Java/Gradle proxy properties and trust the organization's CA through a task-local truststore. Keep TLS, Gradle checksum and Go module verification enabled.

The Android workflow builds the same library, runs unit tests/lint, uploads a debug APK plus checksum, then runs Android 15 device tests using an isolated KVM emulator. Device tests check the real native configuration parser, Keystore tamper detection, failed-endpoint behavior and bilingual UI. Screenshots and test reports are saved as separate artifacts. It does not publish an Android production release.

To run device tests on an isolated emulator:
~~~bash
cd android
./gradlew connectedDebugAndroidTest -Pandroid.testInstrumentationRunnerArguments.allowVpnTest=true
~~~
The allowVpnTest flag explicitly permits the negative VPN test to change the emulator's VPN. Without it that test is skipped. Do not run this network-changing test on your everyday phone.

## Tests and practical limits

Unit tests cover import validation/rejection, preserved WireGuard AllowedIPs, generated routing/DNS, TLS requirements, credential redaction, deadlines and update version/checksum rules. Lint remains enabled; one foreground-service check is scoped out for the documented VPN exemption that does not require exact-alarm permission.

Network handover, sleep/Doze, app routing, Always-on lockdown, real providers and APK upgrades must also be exercised on physical devices. A successful build is not proof of those behaviors across OEMs.

Shared public bootstrap DNS uses **1.1.1.1** directly to resolve the VPN server. Captured application DNS uses profile DNS, where supplied, or DNS-over-TLS through the VPN. WireGuard AllowedIPs are preserved; full-device mode cannot turn a private-only server into a full Internet VPN. Plain SOCKS/HTTP upstreams may not encrypt traffic.

## Licenses and source

GPL-3.0-or-later. Bundled third-party licenses are included in APK assets **licenses/**. The engine's exact source is at <https://github.com/SagerNet/sing-box/tree/v1.14.3>. Build flags and all Android application source are in this repository. Fonts retain their original licenses.

---

## راهنمای فارسی

اپ اندروید بومی است و موتور اتصال داخل APK قرار دارد. رابط فارسی/انگلیسی، تم روشن/تاریک، انتخاب برنامه‌ها، ورود پروفایل، تایمر، پیام‌های شناور و مرکز آپدیت دارد.

نیازمندی: **اندروید ۸ یا جدیدتر، پردازندهٔ ۶۴ بیتی**. نسخهٔ رسمی را از صفحهٔ انتشار دریافت کن. نسخهٔ دیباگ امضای متفاوتی دارد. پیش از حذف آن، فایل‌ها و لینک‌های اصلی پروفایل‌ها را در جای امن نگه دار. با حذف برنامه داده‌های آن پاک می‌شوند.

پروفایل‌ها با Android Keystore رمزگذاری می‌شوند و به گیت‌هاب ارسال نمی‌شوند. اتصال فقط پس از موفقیت درخواست واقعی از VPN تأیید می‌شود.

قفل پایدار را خودت در تنظیمات VPN اندروید با «VPN همیشه روشن» و «مسدودکردن اتصال بدون VPN» فعال کن. تایمر و قطع اتصال این قفل را خاموش نمی‌کنند. اندروید ممکن است اجرای تایمر را در حالت ذخیرهٔ باتری به تأخیر بیندازد.

آزمون روی گوشی واقعی، تعویض Wi-Fi/دیتا، حالت خواب، قفل شبکه و سازگاری سرور همچنان ضروری است. APK آزمایشی، تأیید انتشار نهایی برای همهٔ دستگاه‌ها محسوب نمی‌شود.

## Interface sources

Jetpack Compose maps the [Kashi design system](https://kashi.sepantapouya.com/)
to native controls. The Firoozeh/Shab colors and surface/control radii come from
the same token set as the desktop client. Kashi Medium and Expanded ExtraBold
are bundled from the official Kashi font archive with the OFL notices.
To refresh the local artwork after editing the desktop vectors, run
`AZADI_CHROMIUM=/usr/bin/chromium node scripts/android-art.cjs` from the repository root.
