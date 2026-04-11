# Aniwari

> [!NOTE]
> More info will be added later.

## Building

### Windows

Ensure you have the Rust toolchain and Node 23+ installed.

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
pnpm install
pnpm run tauri build
```

## Linux / Mac

> [!NOTE]
> Currently not supported.
