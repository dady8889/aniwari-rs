# Aniwari

> [!NOTE]
> More info will be added later.

## Watching while downloading

An episode can be played before it is downloaded: press play on its card. The app sends it to your default video player
from an address on your computer and downloads the parts that the player needs first. Jumping ahead works as well, after
a short wait. Another player can be set in the settings.

Windows does not let players from the Microsoft Store, e.g. Media Player or Screenbox, connect to such an address. To
allow it, run the command that the app shows as administrator. It has this form:
```ps1
CheckNetIsolation LoopbackExempt -a -n="<package family name>"
```
The player can then connect to any program on your computer. Use `-d` instead of `-a` to take it back.

## Building

### Windows

Ensure you have the Rust toolchain and [Bun](https://bun.sh) 1.2+ installed.

Download boost sources and unpack them anywhere, then set `BOOST_ROOT` environment variable to the target path. Then:  
```ps1
cd $env:BOOST_ROOT
.\bootstrap.bat
.\b2 headers
```
Install OpenSSL binaries and set `OPENSSL_ROOT` to the target path.  
Ensure that static libs are available.  

With the paths set, now run:
```ps1
bun install
bun run tauri build
```

### Linux

Tested on Ubuntu 24.04. Install [Rust](https://rustup.rs), [Bun](https://bun.sh) 1.2+ and the system libraries:
```sh
sudo apt-get install build-essential pkg-config file patchelf wget xdg-utils \
  libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev \
  libssl-dev libboost-dev libboost-filesystem-dev
```

Then get the sources and build:
```sh
git clone --recurse-submodules https://github.com/dady8889/aniwari-rs.git
cd aniwari-rs
bun install
bun run tauri build
```

The packages are created in `src-tauri/target/release/bundle`:
- `appimage/*.AppImage` runs without installation: make it executable and start it.
- `deb/*.deb` is for Ubuntu 24.04: `sudo apt-get install ./aniwari-rs_*.deb`

The C++ part (libtorrent) needs a lot of memory. If the build runs out of it, limit the number of parallel jobs,
e.g. `CARGO_BUILD_JOBS=4 bun run tauri build`.

On Windows, all of this also works in WSL 2. Clone into the file system of Linux, not into `/mnt/c`.

### macOS

> [!NOTE]
> Currently not supported.

## Releasing

The app updates itself from the latest GitHub release. To publish one:

1. Set the new version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `package.json`.
2. Push a tag with the same version, e.g. `v1.1.0`. The build then creates the release.

Updates are signed. The public key is in `src-tauri/tauri.conf.json`; the build reads the private key from the
`TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets of the repository.

A release is published only if both the Windows and the Linux build succeed. The app updates itself with the kind of
package it was installed by: NSIS, MSI, AppImage or DEB (which asks for the administrator password).
