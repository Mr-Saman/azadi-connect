// Pin the stable release in the HTML so downloads work without the GitHub API.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');

function pinSite(html, release, manifest) {
  const { tag_name: tag, assets } = release;
  assert.equal(release.draft, false);
  assert.equal(release.prerelease, false);
  assert.match(tag, /^v\d+\.\d+\.\d+$/);
  const version = tag.slice(1);
  const prefix = 'https://github.com/Mr-Saman/azadi-connect/releases/download/' + tag + '/';
  const apk = 'Azadi-Connect-' + version + '-Android.apk';
  const exe = 'Azadi-Connect-' + version + '-Windows-x64-Setup.exe';
  const sums = 'SHA256SUMS.txt';
  const lines = manifest.toString('utf8').split(/\r?\n/);
  for (const name of [sums, apk, exe]) {
    const asset = assets.find(item => item.name === name);
    assert.ok(asset && asset.size > 0 && asset.state === 'uploaded', 'Missing asset ' + name);
    assert.equal(asset.browser_download_url, prefix + name);
    assert.match(asset.digest, /^sha256:[a-f0-9]{64}$/);
    if (name === sums) {
      assert.equal(asset.digest, 'sha256:' + createHash('sha256').update(manifest).digest('hex'));
    } else {
      assert.deepEqual(lines.filter(line => line.endsWith('  ' + name)),
        [asset.digest.slice(7) + '  ' + name]);
    }
  }

  const links = { win: exe, 'apk-download': apk, sums };
  for (const [selector, name] of Object.entries(links)) {
    let count = 0;
    html = html.replace(/<a class="([^"]+)"[^>]*>/g, (anchor, classes) => {
      if (!classes.split(' ').includes(selector)) return anchor;
      assert.match(anchor, /href="[^"]+"/);
      count++;
      return anchor.replace(/href="[^"]+"/, 'href="' + prefix + name + '"');
    });
    assert.equal(count, 2, 'Expected two links for ' + selector);
  }
  for (const id of ['version', 'apk-version']) {
    const label = new RegExp('(<b id="' + id + '"[^>]*>)[^<]*</b>');
    assert.match(html, label);
    html = html.replace(label, '$1' + tag + '</b>');
  }
  if (tag.localeCompare('v1.4.0', 'en', { numeric: true }) >= 0) {
    html = html.replace('1.4.0 · PREVIEW', '1.4.0 · WHAT’S NEW').replace('پیش‌نمایش ۱.۴.۰', 'تازه‌های نسخهٔ ۱.۴.۰');
  }
  return html;
}

if (require.main === module) {
  const index = 'dist/pages/index.html';
  const release = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const manifest = fs.readFileSync(process.argv[3]);
  fs.writeFileSync(index, pinSite(fs.readFileSync(index, 'utf8'), release, manifest));
  console.log('Verified and pinned both downloads for', release.tag_name);
}
module.exports = { pinSite };
