#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
./gradlew --no-daemon connectedDebugAndroidTest -Pandroid.testInstrumentationRunnerArguments.allowVpnTest=true
mkdir -p ../artifacts/android-screenshots
find app/build/outputs/connected_android_test_additional_output -name "*.png" -exec cp {} ../artifacts/android-screenshots/ \;
test -s ../artifacts/android-screenshots/updates.png
