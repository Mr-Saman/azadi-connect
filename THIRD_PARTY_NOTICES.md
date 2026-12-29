# Third-party notices · مجوز وابستگی‌ها

Azadi Connect application source is GPL-3.0-or-later. Its generated application code, UI and documentation were created with ChatGPT. This attribution does not claim authorship of the independent software below.

| Component | Version | License / source |
| --- | --- | --- |
| sing-box | 1.14.3, commit `7054cac5124465ffdb145870d7c01885566711b1` | GPL-3.0-or-later and upstream name/association notice; [pinned source](https://github.com/SagerNet/sing-box/tree/v1.14.3), [notice](licenses/sing-box-notice.txt) |
| Wintun (embedded by the upstream Windows core) | 0.14.1 | Unmodified vendor binary under the [Wintun Prebuilt Binaries License](licenses/Wintun-LICENSE.txt); MIT wrapper in sing-tun. [Official distribution](https://www.wintun.net/builds/wintun-0.14.1.zip). No affiliation or endorsement is implied. |
| Electron | 45.0.0 | MIT and Chromium/third-party notices distributed with Electron; [source](https://github.com/electron/electron/tree/v45.0.0) |
| Vazir | 30.1.0 | SIL Open Font License 1.1; [bundled license](licenses/Vazir-OFL.txt), [original font distribution](https://github.com/rastikerdar/vazir-font/tree/v30.1.0) |
| Inter | Variable font, upstream distribution | SIL Open Font License 1.1; [bundled license](licenses/Inter-OFL.txt), [source](https://github.com/rsms/inter) |
| electron-builder / NSIS | Pinned through package-lock.json | Build tooling; MIT / NSIS upstream licenses |
| StdUtils / WinShell NSIS plug-ins | Bundled by pinned electron-builder NSIS tooling | Installer shell integration; [StdUtils](https://nsis.sourceforge.io/StdUtils_plug-in) / [WinShell](https://nsis.sourceforge.io/WinShell_plug-in); upstream toolset licenses apply |
| resedit / pe-library | Pinned through package-lock.json | MIT; build-time PE resource editing |
| fflate | 0.8.2 | MIT; build-time verified ZIP extraction |
| Playwright | 1.64.1 | Apache-2.0; development tests only |

The installer includes sing-box as a separate executable and leaves Electron’s license/Chromium notices in the installed application directory. `LICENSE` contains the full GPL text. Source for the exact engine version is available at the linked pinned repository and is included as an upstream source archive by the release workflow. No affiliation with or endorsement by WireGuard, SagerNet, OpenVPN or OpenAI is implied.

Archive pin: `sing-box-1.14.3-windows-amd64.zip` → SHA-256 `d8b86ef58936dba9230ec6a57ffa4243933f3c14ef4809828b6c553440ed1518`.

The native guardian is Azadi Connect code and is included in this repository under GPL-3.0-or-later.

فونت‌ها، موتور شبکه و Electron متعلق به سازندگان مستقل خود هستند. عبارت «تولیدشده با ChatGPT» دربارهٔ کد برنامه و مستندات این مخزن است؛ حقوق و مجوز وابستگی‌های بالا محفوظ است.

The v0.1.0 release also provides `Wintun-LICENSE.txt` beside the installer as accompanying third-party redistribution terms. Future source builds include this license in the application package as well.

## Routing data

- [IPverse geo-ip-blocks](https://github.com/ipverse/geo-ip-blocks), CC0 1.0. The bundled Iran snapshot includes the upstream revision and SHA-256.
- Service domain selections adapted from [domain-list-community](https://github.com/v2fly/domain-list-community), [MIT](licenses/domain-list-community-MIT.txt). Telegram network prefixes cross-checked against the [MetaCubeX country and service data](https://github.com/MetaCubeX/meta-rules-dat/blob/meta/geo/geoip/telegram.list).

- [Kashi](https://github.com/Sepantapouya/Kashi/tree/97432964) design tokens and Alert CSS component (MIT) and variable font (SIL OFL 1.1). See licenses/Kashi-MIT.txt, licenses/Kashi-OFL.txt and licenses/Kashi-font-NOTICES.txt.
- [flag-icons 7.10.0](https://github.com/lipis/flag-icons), local 4×3 country SVGs, MIT. See licenses/flag-icons-LICENSE.txt.

## Website geography

The globe uses public-domain Natural Earth 1:110m land data, distributed as
[world-atlas 2.0.2](https://github.com/topojson/world-atlas) in TopoJSON format.
The website loads the bundled Inter and Kashi fonts under the notices in licenses/.


## Offline globe

The sampled land points and approximate country markers in `ui/atlas.js` and
`android/app/src/main/res/raw/atlas.json` are derived from public-domain
[Natural Earth](https://www.naturalearthdata.com/) land and country geometries
via world-atlas 2.0.2 (110m land and 10m countries), with adjustments for
selected country markers. No online map tiles are loaded.
