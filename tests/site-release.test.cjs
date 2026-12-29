const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { pinSite } = require('../scripts/pin-site.cjs');

const html = readFileSync('site/index.html', 'utf8');
const digest = data => createHash('sha256').update(data).digest('hex');
const tag = 'v1.10.2';
const url = 'https://github.com/Mr-Saman/azadi-connect/releases/download/' + tag + '/';
const files = ['Azadi-Connect-1.10.2-Android.apk', 'Azadi-Connect-1.10.2-Windows-x64-Setup.exe'];
const sums = Buffer.from(files.map(name => digest(name) + '  ' + name + '\r\n').join(''));

function fixture() {
  return {
    tag_name: tag, draft: false, prerelease: false,
    assets: [...files, 'SHA256SUMS.txt'].map(name => ({
      name, browser_download_url: url + name, size: 1024, state: 'uploaded',
      digest: 'sha256:' + digest(name === 'SHA256SUMS.txt' ? sums : name)
    }))
  };
}

test('Pages pins two buttons and one checksum per platform without client JavaScript', () => {
  const page = pinSite(html, fixture(), sums);
  for (const name of [...files, 'SHA256SUMS.txt']) {
    assert.equal(page.split('href="' + url + name + '"').length, 3);
  }
  assert.equal(page.split('>' + tag + '</b>').length, 3);
  assert.ok(page.includes('1.4.0 · WHAT’S NEW'));
  assert.ok(!page.includes('1.4.0 · PREVIEW'));
  assert.equal(pinSite(page, fixture(), sums), page);
});

test('Pages rejects invalid releases, mismatched downloads and broken checksums', () => {
  for (const change of [
    r => { r.draft = true; },
    r => { r.prerelease = true; },
    r => { r.tag_name = 'v1.10.2-rc1'; },
    r => { r.assets.shift(); },
    r => { r.assets[0].browser_download_url = 'https://example.org/fake.apk'; },
    r => { r.assets[0].size = 0; },
    r => { r.assets[1].state = 'starter'; },
    r => { r.assets[0].digest = 'sha256:' + digest('other'); },
    r => { r.assets[2].digest = 'sha256:' + digest('tampered'); },
  ]) {
    const release = fixture();
    change(release);
    assert.throws(() => pinSite(html, release, sums), assert.AssertionError);
  }
});
