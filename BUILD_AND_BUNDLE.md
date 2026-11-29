# Build & Bundle Guide for AgentDeck

Follow these instructions to build and package **AgentDeck**:

### 1. PRoot & Native Libraries Setup
Ensure the prebuilt `arm64-v8a` shared objects (`libproot.so`, `libproot-loader.so`, `libtalloc.so`, `libandroid-shmem.so`) are placed in `app/src/main/jniLibs/arm64-v8a/`:
```bash
mkdir -p app/src/main/jniLibs/arm64-v8a
# Copy or download aarch64 ELF binaries for proot, proot-loader, talloc, and android-shmem
```

### 2. Gradle Build & APK Compilation
Run the Gradle build to compile the app and package the assets and jniLibs into the APK:
```bash
gradle assembleDebug
```
The output APK will be available at:
`app/build/outputs/apk/debug/app-debug.apk`
