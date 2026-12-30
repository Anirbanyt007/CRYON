# CRYON CLIENT 0.11.37

## Publish from GitHub

1. Keep the existing public repository and updater keys. In a clean checkout of main, pull before copying this ZIP over the source tree. Include the hidden .github directory. Run `node scripts/clean-old-cryon.mjs` to remove any verified old bundled mod files from older checkouts. Commit and push the source.
2. Open Actions → CRYON CLIENT - Publish auto-update → Run workflow. Choose main and ubuntu-24.04. If a previous release run is still queued, cancel that old run first. Do not interrupt a release that is publishing. A push alone runs CI.
3. The default builds a Windows x64 NSIS installer on Ubuntu using Rust, cargo-xwin, LLVM and NSIS. It uses a hash-checked Windows Node executable. The first run may need extra time to download and cache build tools. If Windows cross-compilation fails, choose windows-2022 on a new run. GitHub controls hosted queues and capacity. Publishing and signing use a separate Ubuntu job. The workflow needs the existing CRYON_UPDATER_PUBLIC_KEY variable and TAURI_SIGNING_PRIVATE_KEY secret.
4. After success, open Releases → v0.11.37. Send users **CRYON-CLIENT-Online-Setup-0.11.37.exe**. Download it from the release after publication. The small installer needs internet and the full installer must remain public at the exact release URL.

## Release files

- CRYON-CLIENT-Online-Setup-0.11.37.exe is the Windows x64 download assistant. The build fails if it exceeds 7,000,000 bytes. Its embedded size and SHA-256 must match the full installer. Cancel stops the download and Retry starts a new download. Setup launches after verification. Temporary files are removed after the setup exits.
- CRYON-CLIENT-Setup-0.11.37.exe contains the launcher, bundled mods, Node runtime and wallpaper. Existing Tauri installations use this file and its signature. Windows WebView2, Minecraft files and optional online content may still need network access.
- Keep the .exe.sig, latest.json and SHA256SUMS.txt files. Do not rename or replace the assets after publishing. Use a new version for changes. The online setup is version-specific. The Tauri signature protects app updates. Neither executable has a Windows Authenticode certificate. Only obtain the setup from the trusted public repository.

## Build locally without a hosted queue

Use this route only as an alternative to the hosted release. It targets mamonidas75813-beep/Cryon-Client. Do not publish the same version twice.

Use a Windows x64 build PC with x64 Node.js 24, npm, Python 3 with py and pip, Git, Rust stable MSVC, Visual Studio C++ desktop build tools with Windows SDK, and WebView2. Keep the original launcher.key and launcher.key.pub in %USERPROFILE%\.cryon-signing. Never put them in the project. BUILD-LOCAL.cmd downloads the pinned compiler and dependencies, compiles the launcher and online setup, signs the updater payload locally, verifies the key identity and writes five files to release-out\v0.11.37. It does not publish. Use a fresh output folder for a rebuild.

To publish the local build, push its source to main first. In GitHub Releases, create a draft for tag v0.11.37 on that exact commit, upload all five files from the output folder and publish as the latest stable release. Keep release assets public. Check installation on a Windows test PC, including download progress, cancellation, verification and first launch. The full installer can be tested before publication. The online installer requires public release assets.

## Maintenance

The default build uses Node v24.24.0 for Windows. Update the runtime URL in .github/workflows/cryon-autoupdate.yml and the SHA-256 in scripts/stage-windows-runtime.mjs together when upgrading. Use the official Node release checksums. Run node scripts/bump-launcher.mjs with a higher stable version for each new release.
