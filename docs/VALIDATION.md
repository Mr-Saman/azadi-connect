# Validation · اعتبارسنجی

## 1.4.0

- Desktop passed 78 unit tests and 30 bilingual UI checks. [Windows](https://github.com/Mr-Saman/azadi-connect/actions/runs/52547553340) exercised the installer, repair, system filters and routing. The landing page was checked in both languages at 320, 390, 768, 820 and 1440 pixels.
- [Android](https://github.com/Mr-Saman/azadi-connect/actions/runs/52547553172) passed all four Android 15 emulator tests on the second attempt after an emulator package installation error on the first attempt. Local debug and release builds each passed 23 JVM tests. The widget and Quick Settings tile still need launcher, lock screen and consent-flow testing on physical phones.
- [macOS and Linux](https://github.com/Mr-Saman/azadi-connect/actions/runs/52547553196) packaged both Mac architectures and the Linux x64 build. They verified native startup, shutdown and an isolated TUN. macOS additionally checked the ad hoc app signature and DMG integrity. Gatekeeper, interactive admin prompts and real-provider routing still require testing on physical Macs.
- On Linux, run `node scripts/unix-assets.mjs`, then `node scripts/smart-smoke.cjs`. Two loopback HTTP proxy fixtures return different HTTPS response times. The faster route is selected. Stopping that fixture tests failover after two failed checks. All test traffic stays local. Neither connection quality on a public provider nor recovery after a core crash is inferred from this result.

## Earlier checks

Checks for **1.3.0**. Engine: **sing-box 1.14.3**.

## Previous development build

[Windows CI run 52460167175](https://github.com/Mr-Saman/azadi-connect/actions/runs/52460167175) passed for code commit `05eec4d`. The development installer measured 179,576,924 bytes compared with 191,046,041 bytes for the v1.2.0 download. This measures the compressed installer only. No release was published.

The installer test deliberately held an open handle to resources/app.asar, checked silent installer exit 32, released the handle and completed a repair without rebooting. The previous installation's data marker and active WFP policy survived. This reproduces a Windows sharing conflict. The original user incident lacks a diagnostic code, and the full interactive upgrade from v1.2.0 remains a separate check.

A separate local exercise used a synthetic HTTPS trace endpoint behind the real sing-box HTTP inbound and a loopback VPN fixture. The displayed country and IP were parsed from the trace, and incorrect inbound credentials failed. No real provider account was used.

## Checks

| Check | What it establishes |
| --- | --- |
| `npm test` | 67 checks including minimum versions, exit lookup, app attribution, service allowlists, direct precedence, scope checks, recovery and repair, one retry after startup failure, subscription parsing and refresh isolation, usage persistence, calendar boundaries, exact single-app scope, protocol parsing, rejected unsafe/unsupported inputs, exact app-path rules, DNS routing policy and redaction behavior |
| `npm run check:engine` | 44 generated profile/mode combinations accepted by the pinned engine’s checker |
| `npm run test:ui` | 27 checks including the Kashi theme, country flags, mandatory updates, app history, service selection, Iran bypass, lock status, group cards and filtering, temporary retry feedback, update splash outcomes, skip, lock recovery, one-app selection, usage, reduced motion, RTL/LTR, local fonts, themes, fixed chrome, overview fitting 980×740 and 1240×850, scrolling long lists, search, icons/fallback, localized support and shortcut/pin action, errors and safe text rendering |
| `npm run test:startup` | Eight actual generated DNS/mode combinations initialize without deprecated cache warnings or the invalid direct-detour fatal error; synthetic WireGuard endpoint, no TUN or host DNS/route changes |
| `node scripts/site-routing-smoke.cjs` | Eight local HTTP and TLS checks using production matchers, two synthetic loopback exits, Telegram ranges, negative matches and Iranian destination priority |
| `node scripts/guardian-smoke.cjs` (Windows) | Managed child exits and local API closes after normal parent stop and abrupt guardian termination |
| `node scripts/network-lock-smoke.cjs` (disposable Windows runner only) | Real Wintun startup, TCP through an isolated /32 route, TUN permit, persistent per-app/system WFP block after core crash, unselected app access, malformed-policy preservation, engine exception, staged helper replacement with protection preserved, site lock repair and explicit recovery |
| `node scripts/app-routing-smoke.cjs` (disposable Windows runner only) | Actual production app-mode default TUN routes; selected HTTPS through a synthetic HTTP CONNECT upstream, unrelated HTTPS plus fresh Windows shared DNS and physical UDP DNS, lock off/on, upstream loss and core crash |
| `node scripts/installer-smoke.cjs` (disposable Windows runner only) | Real silent install, version/location/shortcut AppUserModelID, repair over a running installed app, persistent policy and per-user marker preservation, uninstall preserving unrelated files |
| `node scripts/wireguard-smoke.cjs` (disposable Windows runner only) | Production Engine + TUN, real WireGuard key exchange and certificate-validated HTTPS over a local encrypted UDP4 link with physical IPv6 temporarily unbound, adapter rebind recovery and wrong-key rejection; restores adapter bindings in finally |
| Windows workflow | Native compilation, the checks above, installer generation and checksums on a Windows runner |

Core configuration validation does not establish a successful protocol handshake with a real provider. Application icon UI tests use mock IPC PNGs; real icon extraction uses Electron’s Windows executable-icon API and still needs a desktop visual check. UI tests use an explicit mock IPC bridge; screenshots show mocked UI states, including error/recovery examples, not a live provider session. Native lock checks use a synthetic direct outbound and numeric public test IP (1.1.1.1:443). The production app-routing regression uses a local HTTP CONNECT upstream forwarding a fixed HTTPS fixture, with normal certificate validation; it proves executable routing and unrelated DNS/HTTPS survival, not provider interoperability. Installer checks preserve a dummy per-user marker, not a real provider vault.

## Manual real-device release checks still needed

- Visually verify finish-page launch/shortcut checkboxes and manual Start/taskbar pinning on Windows 10 build 19045 and Windows 11 x64.
- Upgrade from the 0.3 installer and verify the tray/Retry prompt.
- Verify UAC, DPAPI persistence and account switching.
- Test a live server for every supported protocol, including OpenVPN authentication variants within scope.
- Compare exit IPs from a selected app and an unselected app in each mode.
- Check UDP, IPv6, ordinary DNS, browser DoH, helper executables, existing connections and local network access.
- Check persistent lock after reboot, prior TCP/UDP flows, new network adapters and third-party firewall interactions.
- Verify disconnect, app Quit, network loss, Windows sleep/resume and forced process termination; inspect resulting adapters/routes/DNS.

No independent penetration test, code-signing certificate or zero-leak guarantee is included. See [SECURITY.md](../SECURITY.md).

آزمون‌های خودکار به معنای آزمون اتصال واقعی تمام ارائه‌دهنده‌ها نیستند. برای اطمینان از مسیریابی، DNS، IPv6 و رفتار کرش باید نسخهٔ نصب‌شده روی ویندوز با سرور واقعی آزمایش شود. این نسخهٔ اولیه به‌عنوان محصول ممیزی‌شده یا دارای جلوگیری قطعی از نشت معرفی نمی‌شود.


Live IPv6 traffic is exercised by the native script only if the runner has a usable public IPv6 route; otherwise the log explicitly records that limitation. IPv6 filters are installed in either case. This test intentionally changes routing/filtering on an ephemeral CI machine and refuses to run as a normal desktop test.

Linux validation used the official sing-box 1.14.3 Linux x64 executable via `AZADI_TEST_CORE` for the checker and all eight startup cases. The Windows workflow tests its own pinned Windows binary and native routing. Verify end-to-end in-app updates manually between installed releases.

Installer packaging uses solid zlib. The pinned builder enforces a four-minute NSIS compiler timeout; solid LZMA exceeded it on a shared Windows runner. The compressor change trades a larger installer for predictable build time.

WireGuard peer names stay in the core’s configured bootstrap resolver. The CI fixture uses fresh synthetic keys, a local WireGuard gateway and a publicly certificate-validated HTTPS destination. It changes only verbose logging in the generated client configuration; no custom trust root, certificate-store import or TLS bypass is used. Production health checks use HTTPS with normal certificate validation and never use direct-outbound fallback. This test does not validate a user’s server, UDP reachability, credentials or provider policy.

An explicitly fixed WireGuard `ListenPort` is preserved and retains the core’s standard bind, because sing-box forbids combining that field with a detour. On a machine affected by the UDP6 bind failure, use an automatic source port (`ListenPort=0` or omit it) when the provider permits, or repair the machine’s native IPv6 path. IPv6-only peer endpoints also require native IPv6.
