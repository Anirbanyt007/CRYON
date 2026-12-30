#!/usr/bin/env bash
set -euo pipefail
v=$(node -p "require('./package.json').version")
node scripts/online-setup.mjs
(
  cd online-setup
  zig rc /fo setup.res setup.rc
  zig cc -target x86_64-windows-gnu -Oz -s -municode -Wl,--subsystem,windows \
    setup.c setup.res -lwinhttp -lbcrypt -lcomctl32 -luser32 \
    -o "../release-out/CRYON-CLIENT-Online-Setup-$v.exe"
)
node scripts/online-setup.mjs verify
