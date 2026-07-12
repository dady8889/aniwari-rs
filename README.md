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

## Linux / Mac

> [!NOTE]
> Currently not supported.
