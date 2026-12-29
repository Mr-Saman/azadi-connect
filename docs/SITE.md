# Azadi Connect on GitHub Pages

Run `bash scripts/site.sh` from the repository root to assemble the static site in
`dist/pages`. Serve that directory over HTTP. After installing the development
dependencies, run `AZADI_CHROMIUM=/usr/bin/chromium node scripts/test-site.cjs`
to check both languages, mobile widths, the globe, downloads and the API fallback.

Select **Settings → Pages → Build and deployment → Source → GitHub Actions**.
The Pages workflow publishes from main on relevant pushes and supports manual
dispatch. The project URL is https://mr-saman.github.io/azadi-connect/.
Only dist/pages is uploaded. No access tokens are required in browser code.

After a joint Android and Windows release, the release workflow dispatches
`pages.yml` on main. The deployment reads the latest stable release, checks the
official asset URLs and compares both file digests with `SHA256SUMS.txt` and
the GitHub asset metadata. A missing or inconsistent file stops deployment
and preserves the last working site. The generated HTML contains both direct
links, version labels and matching checksums, including when JavaScript or the
GitHub API is blocked. No manual version edits are needed.

At page load the browser checks the latest stable release again. It accepts
only exact repository URLs and filenames with a checksum asset, and ignores
older API results. To refresh after a failed Pages deployment, run
`gh workflow run pages.yml --ref main`. This does not rebuild or resign the APK.

For an offline development build, `bash scripts/site.sh` uses the original
fallback links. Run `node scripts/pin-site.cjs latest.json SHA256SUMS.txt`
after assembly to exercise the deployment step with saved release metadata
and its original binary checksum file.
