#!/usr/bin/env bash
# Sign an assembled, tested release on the trusted signing machine only.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
tools="${ANDROID_HOME:?Set ANDROID_HOME}/build-tools/35.0.0"
key="${AZADI_KEYSTORE:?Set AZADI_KEYSTORE to the private PKCS12 path}"
password="${AZADI_PASSWORD_FILE:?Set AZADI_PASSWORD_FILE to the protected password path}"
for input in "$key" "$password"; do
  [[ -f "$input" && "$(realpath "$input")" != "$PWD/"* ]] || {
    echo 'Keep both signing inputs outside the checkout.' >&2
    exit 1
  }
done
src=android/app/build/outputs/apk/release/app-release-unsigned.apk
info=$("$tools/aapt" dump badging "$src")
grep -q "^package: name='org.azadi.connect' " <<<"$info"
if grep -q '^application-debuggable' <<<"$info"; then exit 1; fi
version=$(sed -n "s/^package: .*versionName='\([^']*\)'.*/\1/p" <<<"$info")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
expected=$(node -p "require('./package.json').version")
[[ "$version" == "$expected" ]] || { echo "APK version mismatch" >&2; exit 1; }
code=$(node -p "require('./package.json').version.split('.').reduce((n,x)=>n*100+Number(x),0)")
grep -q "^package: .*versionCode='$code' " <<<"$info"
mkdir -p dist
target="dist/Azadi-Connect-$version-Android.apk"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
"$tools/zipalign" -c -P 16 4 "$src"
"$tools/apksigner" sign --ks "$key" --ks-key-alias azadi --ks-pass "file:$password" \
    --v4-signing-enabled false --out "$tmp/signed.apk" "$src"
report=$("$tools/apksigner" verify --verbose --print-certs "$tmp/signed.apk")
printf '%s\n' "$report"
grep -Fxq 'Number of signers: 1' <<<"$report"
grep -Fxq 'Signer #1 certificate SHA-256 digest: 66dfb44be858fba9eb3bacfbe191a75965a5b0beadd248634039086f13b70a8a' <<<"$report"
"$tools/zipalign" -c -P 16 4 "$tmp/signed.apk"
mv "$tmp/signed.apk" "$target"
(cd dist && sha256sum "$(basename "$target")")
