# Changelog · تغییرات 🚀

## 1.3.0

- Apply the bilingual Kashi desktop theme and show the verified exit IP and approximate country.
- Add encrypted per-application history with selectable local dates and direct-routing help.
- Check files before installation, retry Windows sharing conflicts and support minimum-version policies.
- Limit bundled Chromium locales to Persian and US English.

## 1.2.0

- Route selected services across applications and optionally bypass the VPN for listed Iranian IPv4 and IPv6 destinations.
- Add searchable subscription groups with encrypted HTTPS links and six-hour refresh while disconnected and unlocked.
- Retry transient engine startup and probe failures once after cleanup.
- Check Windows network lock filters every 15 seconds during protected connections and attempt repair when filters are missing or incomplete.
- Add Mount Damavand artwork and expand routing, DNS, UI and Windows recovery tests.

مسیریابی هفت سرویس، اتصال مستقیم اختیاری به IPهای ایران، اشتراک‌های گروهی، تلاش مجدد اتصال، پایش قفل شبکه و طرح دماوند.

## 1.1.0

- Check for updates at launch with a skippable animation and immediate access to network recovery.
- Redesign the bilingual desktop with Metro tiles, a local Alborz illustration and reduced-motion support.
- Add a dedicated single executable route, retained app lists, matching lock scope and live VPN flow count.
- Persist encrypted daily traffic totals and show weekly and monthly summaries.
- Isolate update requests from renderer network blocking, serialize tray disconnects and surface import errors in the dialog.
- Expand engine checks to 33 configurations and six startup cases.

رابط مترو، اتصال به یک برنامه، تاریخچهٔ مصرف رمزگذاری‌شده و رفع خطاهای ورود پروفایل و به‌روزرسانی.

## 1.0.0

- Release the tested session timers, in-app update center and dismissible notification queue.
- Fix toast dismissal by enabling pointer events while notifications are visible.
- Run UI tests through a loopback fixture with optional isolated screenshots.
- Publish version-tagged releases only after Windows build, networking and installer validation succeed.
- Include the Windows x64 installer, checksums, pinned engine source and Wintun license.

نسخهٔ ۱ شامل تایمر اتصال، مرکز آپدیت داخل برنامه و پیام‌های شناور قابل بستن است.
انتشار فایل‌ها پس از موفقیت آزمون‌های ویندوز و نصب انجام می‌شود. امضای تجاری همچنان موجود نیست.

## 0.5.0 — Preview

- Add in-app stable release checks, verified installer downloads and an explicit install action.
- Add main-process session disconnect timers with a remaining-time display.
- Queue floating notifications with dismiss controls and screen-reader announcements.
- Validate preference requests before changing network protection.
- Block profile mutations while protected and connection changes when lock status is unknown.
- Keep disconnect and Internet recovery available during update downloads.
- Expand the bilingual documentation and regression coverage.

Windows UI, native networking and installer validation are required before publishing binaries.

## 0.4.1 — Preview

- Fix WireGuard UDP6 bind/update failures for IPv4 peers using an automatic source port: use a non-empty direct transport with the core's connected UDP client bind instead of the standard dual socket bind.
- Resolve peer names inside the permitted core; on IPv4-only networks use A records and the UDP4 bind, including reconnect with an active system lock. Preserve saved profiles, inner IPv6 and AllowedIPs.
- Read native IPv6 default-route availability; fail unselected TUN IPv6 quickly when absent while retaining selected IPv6 in the VPN.
- Keep the real core error behind HTTP 504 and preserve the diagnostic stage even when background connection logs are full.
- Try an IPv4 HTTPS health target and a second independent target through the VPN; require a finite non-negative delay and retain honest failure reporting.
- Add a real encrypted WireGuard handshake regression on disposable Windows with physical IPv6 disabled, adapter rebind and wrong-key checks.

رفع خطای bind سوکت IPv6 در اتصال WireGuard به سرورهای IPv4، بهبود آزمون سلامت اتصال و آزمون واقعی تبادل رمزگذاری‌شدهٔ WireGuard در این نسخه اضافه شد.

## 0.4.0 — Preview

- Preserve ordinary LAN/Wi-Fi Internet for unselected apps: disable app-mode DNS hijacking/strict DNS filtering and use the existing network resolver for bootstrap.
- Limit app Kill Switch filters to selected executables; atomically migrate persistent policies from older versions on startup.
- Test the production TUN generator with selected/unselected HTTPS and fresh Windows/shared/raw DNS, including VPN failure and core crash.
- Support reinstall/upgrade with preserved profiles and protection, cooperative shutdown for 0.4+ and a tray/Retry prompt for older versions.
- Add localized finish-page Run and shortcut-to-pin checkboxes, consistent shortcut/AppUserModelID identity and an in-app shortcut action.
- Exercise actual install, repair over a running copy and uninstall on disposable Windows CI.
- Fix GPU/renderer startup rejection under Administrator: use an asInvoker application manifest with explicit UAC relaunch for the supervisor, retaining the renderer/GPU sandbox.

این نسخه اینترنت و DNS عادی برنامه‌های انتخاب‌نشده را حفظ می‌کند؛ نصب مجدد، تیک اجرای پس از نصب و نمایش میانبر برای پین به Start یا تسک‌بار هم اضافه شده است.

## 0.3.0 — Preview

- Safely stop the existing network-lock service during upgrades without unlocking its persistent policy; wait for process exit before replacing its executable.
- Fix sing-box 1.14 startup failure: remove the redundant empty-direct DNS detour and deprecated `independent_cache` setting.
- Execute generated DNS settings in a real core-startup regression test, in both routing modes with TLS/profile DNS.
- Fit the overview to the minimum desktop size; keep header/footer fixed and scroll long content within one pane.
- Show executable icons for running/selected Windows apps with bounded cached extraction and a fallback.
- Search both application lists by name or path, without case sensitivity.
- Add localized GitHub star support cards in the application and outlined SVG banners in both README guides.
- Remove ChatGPT attribution from the application interface; retain the full attribution in README.
- Refresh the project icon and add an optimized Persian promotional WebP only in the Persian README section.

رفع خطای DNS، اصلاح اسکرول، آیکون و جست‌وجوی برنامه‌ها، حمایت با استار و پوستر تازه در این نسخه ارائه شده‌اند.

## 0.2.0 — Preview

- Add optional persistent Windows WFP Kill Switch for exact executable scope or the whole system; protect both IP versions.
- Keep the lock after disconnect, engine failure or application exit; add in-app/tray/Start recovery and safe uninstall behavior.
- Separate engine failure from missing-Kill-Switch messaging; show redacted, copyable diagnostics with stage and exit code.
- Prevent an engine exit during the outbound probe from being reported as a successful connection.
- Add native Wintun and firewall integration checks on an isolated Windows runner, plus connection state and UI regression checks.
- Add bilingual Kill Switch recovery and public code-signing guides. The preview remains unsigned.

## 0.1.0 — Preview

- Add validated WireGuard, modern VMess/VLESS, Shadowsocks, Trojan, Hysteria2, TUIC, OpenVPN TLS/TUN and proxy-link imports.
- Add exact-executable routing and an entire-system TUN mode with documented DNS behavior.
- Add Persian/RTL and English/LTR, local Vazir/Inter fonts, dark/light themes and the “برای ایران ❤️ / For Iran ❤️” footer.
- Add DPAPI storage, restrictive runtime ACLs, authenticated local control and binary integrity checks.
- Add Windows native child supervision, a branded NSIS EXE installer and release automation.
- Document current limitations: no kill switch, no independent audit, and live provider/Windows networking tests still required.
