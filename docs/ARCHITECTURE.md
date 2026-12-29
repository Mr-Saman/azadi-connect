# Architecture · معماری

```mermaid
flowchart TD
    A["Local bilingual interface"] --> B["Validated IPC"]
    B --> C["Importers and encrypted vault"]
    B --> D["Connection supervisor"]
    D --> E["Native Windows guardian"]
    E --> F["Pinned sing-box engine"]
    F --> G["Selected executable rules"]
    G --> H["VPN endpoint"]
    G --> I["Direct outbound"]
```

The Electron renderer is an offline view. Only the main process can read profiles, open native pickers, enumerate executables or start the managed engine. Profiles are normalized by protocol-specific parsers and encrypted by Electron safeStorage/Windows DPAPI.

`buildConfig` produces a fresh TUN configuration. It never executes user-supplied engine JSON. Selected-app mode has explicit process-path rules followed by direct routing. Entire-system mode uses the VPN as its default. Entire-system and selected-service modes intercept DNS and enable strict routes. App mode disables TUN DNS configuration, leaves shared Windows DNS on LAN/Wi-Fi and uses a local direct resolver for bootstrap. App-owned DNS follows the exact executable route.

Before changing OS routes, the supervisor verifies binary hashes and runs the engine configuration checker. It launches the core under a Windows guardian. A successful core startup is followed by an outbound connectivity test; the UI does not call a running process a verified VPN connection. The guardian places the core inside a Job Object before resuming its thread, and observes the parent stdin pipe. A stop/EOF requests CTRL_BREAK, followed by forced job termination if needed. This is lifecycle management. The separate native network-lock helper installs persistent WFP filters when the optional Kill Switch is enabled. It arms once before startup and atomically refreshes with the actual TUN interface LUID after readiness. Stopping the core never removes those filters; explicit recovery does. Its own binary is integrity-checked before each invocation. A minimal automatic-start LocalService process supplies the WFP provider service association needed for persistent policy reload; it has no configuration IPC, vault access or network listener. Filtering changes remain in the elevated helper.

The Windows installer places the application in a machine installation directory and carries local assets and licenses. Reinstall/upgrade reuses that directory, asks 0.4+ instances to quit through the single-instance protocol, safely stops its own helper service and preserves persistent policies. Start/Desktop shortcuts and the app share an explicit AppUserModelID; pinning remains a Windows shell choice. Application secrets live in the current Windows account’s private app-data directory. The browser/supervisor requests UAC through an explicit RunAs relaunch before vault initialization; its single-instance lock is released before that handoff, and the fixed recovery flag is preserved. The application PE uses asInvoker so Chromium can create restricted sandbox children; the installer itself still requires Administrator. The UI browser process is currently elevated along with the network supervisor; a separate privileged service is future work.

در این معماری، رابط محلی به سیستم‌فایل و اجرای دستور دسترسی مستقیم ندارد. ورود پروفایل، رمزگذاری، ساخت قوانین و اجرای موتور در بخش اصلی انجام می‌شوند. موتور از نسخهٔ مشخص دانلود و بررسی می‌شود؛ محافظ بومی ویندوز مدیریت طول‌عمر آن را بر عهده دارد.


The renderer receives only the sanitized connection diagnostic and summarized firewall status. Optional reports use a bounded, allowlisted schema and require explicit consent for a configured private relay. Startup failure, control-API failure and outbound-probe failure are distinct; a child exit during the probe cannot transition into a connected state.

The recovery startup flag is processed before opening the DPAPI vault, so a broken or inaccessible vault does not prevent releasing application-owned filters. Uninstall releases the lock before removing the helper, and aborts without deleting files if recovery fails.

## One app and usage history

`routing.cjs` keeps a separate single executable alongside the multi-app list. The same scope is used for connection and WFP recovery. Before startup the chosen file must still resolve to the saved path. A quoted, anchored, case-insensitive RE2 expression matches the Windows executable path. The default route remains direct.

The main process samples the authenticated local controller every 1.5 seconds and on orderly disconnect. The renderer gets a count of active VPN chains, never the controller connection list. Daily differences of engine-wide counters use local sample dates, including direct traffic the engine handled. A separate DPAPI vault stores dates, executable basenames and byte totals. Live flow deltas are capped by global counters. Bytes without a matching app are shown as unassigned. Older daily aggregates remain readable. Writes serialize every 15 seconds when dirty and flush on disconnect or normal exit. An unreadable history is preserved and an error is surfaced. A new session starts at zero.

The update downloader uses a separate in-memory Electron session. The renderer session continues to block remote requests.
