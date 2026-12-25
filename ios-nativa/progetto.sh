#!/bin/bash
# Genera Palestra.xcodeproj con XcodeGen (versione e impronta fisse: più rapido e ripetibile di Homebrew).
set -euo pipefail
cd "$(dirname "$0")"; V=2.45.4; IMPRONTA=090ec29491aad50aec10631bf6e62253fed733c50f3aab0f5ffc86bc170bdbef
D="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/xcodegen-$V"
if [ ! -x "$D/xcodegen/bin/xcodegen" ]; then
  mkdir -p "$D"; curl -fsSL -o "$D/x.zip" "https://github.com/yonaskolb/XcodeGen/releases/download/$V/xcodegen.zip"
  echo "$IMPRONTA  $D/x.zip" | shasum -a 256 -c - >/dev/null; unzip -qo "$D/x.zip" -d "$D"
fi
"$D/xcodegen/bin/xcodegen" generate
