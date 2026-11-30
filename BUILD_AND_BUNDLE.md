# Build & Bundle Guide for AgentDeck

Follow these instructions to build and package **AgentDeck**.

### 1. PRoot & Native Libraries (already bundled)

The PRoot runtime is checked in under `app/src/main/jniLibs/arm64-v8a/` so the
Android installer extracts it into the exec-permitted `nativeLibraryDir`:

| File | Origin |
| --- | --- |
| `libproot.so` | `proot.static` 5.4.0-r2 (aarch64, statically linked) from Alpine `community/proot-static` |
| `libproot-loader.so` | The loader embedded in that proot build, carved out so it can be executed from `nativeLibraryDir` (Android 10+ blocks executing files from the app's private data dir) |

Notes:

- `app/build.gradle.kts` sets `packaging { jniLibs { useLegacyPackaging = true } }`
  and `abiFilters = ["arm64-v8a"]`; both are required for the binaries to be
  extracted and executable.
- `ProotProcessManager` passes `PROOT_LOADER=<nativeLibraryDir>/libproot-loader.so`
  to proot. Without it, proot tries to extract its embedded loader into the app
  data directory, which Android refuses to execute.
- PRoot is GPL-2.0-or-later. If you redistribute the APK, make the corresponding
  source available (https://github.com/proot-me/proot, Alpine package sources).

To regenerate the binaries:

```bash
# 1. Download the static proot package (Alpine edge/community, aarch64)
wget https://dl-cdn.alpinelinux.org/alpine/edge/community/aarch64/proot-static-5.4.0-r2.apk
tar -xzf proot-static-5.4.0-r2.apk usr/bin/proot.static

# 2. Install proot as libproot.so
cp usr/bin/proot.static app/src/main/jniLibs/arm64-v8a/libproot.so

# 3. Extract the embedded loader (the second ELF image inside proot.static)
#    Offset/size are read from the ELF header found after the first one;
#    for proot-static 5.4.0-r2 (aarch64) they are 268640 / 131896.
dd if=usr/bin/proot.static of=app/src/main/jniLibs/arm64-v8a/libproot-loader.so \
   bs=1 skip=268640 count=131896
chmod 755 app/src/main/jniLibs/arm64-v8a/libproot*.so
```

### 2. Gradle Build & APK Compilation

Run the Gradle build to compile the app and package the assets and jniLibs into the APK:

```bash
./gradlew assembleDebug
```

The output APK will be available at:
`app/build/outputs/apk/debug/app-debug.apk`

The debug build type signs with `${rootDir}/debug.keystore` (gitignored). Create
it locally / in CI with:

```bash
keytool -genkeypair -v -keystore debug.keystore \
  -storepass android -keypass android -alias androiddebugkey \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=Android Debug,O=Android,C=US"
```
