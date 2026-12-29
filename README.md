# Aniwari

> [!NOTE]
> More info will be added later.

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

## Releasing

The app updates itself from the latest GitHub release. To publish one:

1. Set the new version in `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `package.json`.
2. Push a tag with the same version, e.g. `v1.1.0`. The build then creates the release.

Updates are signed. The public key is in `src-tauri/tauri.conf.json`; the build reads the private key from the
`TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets of the repository.
Keep a backup of the private key: without it, installed apps cannot be updated anymore.

## Linux / Mac

> [!NOTE]
> Currently not supported.
