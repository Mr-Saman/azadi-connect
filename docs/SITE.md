# Azadi Connect on GitHub Pages

Run `bash scripts/site.sh` from the repository root to assemble the static site in
`dist/pages`. Serve that directory over HTTP. After installing the development
dependencies, run `AZADI_CHROMIUM=/usr/bin/chromium node scripts/test-site.cjs`
to check both languages, mobile widths, the globe, downloads and the API fallback.

Select **Settings → Pages → Build and deployment → Source → GitHub Actions**.
The Pages workflow publishes from main on relevant pushes and supports manual
dispatch. The project URL is https://mr-saman.github.io/azadi-connect/.
Only dist/pages is uploaded. No access tokens are required in browser code.

The site reads the latest stable release from GitHub at page load. Attach
`Azadi-Connect-X.Y.Z-Windows-x64-Setup.exe`, a signed
`Azadi-Connect-X.Y.Z-Android.apk` when available, and `SHA256SUMS.txt` to tag
`vX.Y.Z`. Use the Android release signing identity, never an Actions debug key.
If the API or assets are unavailable, the Windows link opens GitHub Releases.
The Android buttons retain the last pinned signed APK and matching checksums.
Refresh the static URLs and version in site/index.html when publishing a new
Android build. Both buttons update automatically when the API returns a valid APK.
