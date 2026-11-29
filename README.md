# 🚀 AgentDeck

<div align="center">

[![Android MinSDK](https://img.shields.io/badge/minSdk-26%2B-blue.svg)](https://developer.android.com)
[![Target ABI](https://img.shields.io/badge/ABI-arm64--v8a-green.svg)](https://developer.android.com)
[![PRoot Runtime](https://img.shields.io/badge/PRoot-Native%20Linux-orange.svg)](https://proot.me)
[![License](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)

### **The Ultimate Embedded Linux AI Agent Command Center for Android**
*Run OpenCode, DeepSeek Harness, OpenClaw, and Hermes Agent locally in a zero-dependency PRoot container with a unified PWA web interface.*

</div>

---

## 🌟 Core Architecture

```
 ┌────────────────────────────────────────────────────────┐
 |                  Android Jetpack Compose               |
 |         (MainActivity & MainWebViewActivity)           |
 └───────────────────────────┬────────────────────────────┘
                             │ Local HTTP / PWA WebView
 ┌───────────────────────────▼────────────────────────────┐
 |               PRoot User-Space Linux Container         |
 |   (Alpine / Ubuntu Rootfs + Bind-Mounted /workspace)   |
 └───────────────────────────┬────────────────────────────┘
                             │ Local Node.js Gateway (:4096)
         ┌───────────────────┼───────────────────┐
         ▼                   ▼                   ▼
    [OpenCode]         [DeepSeek DSH]       [OpenClaw]    [Hermes Agent]
```

---

## 🔥 Key Capabilities

- **Zero Termux Dependency:** Bundles PRoot user-space binaries (`libproot.so`, `libproot-loader.so`, `libtalloc.so`) directly inside `jniLibs/arm64-v8a/`.
- **First-Run Linux Downloader:** Securely downloads and extracts Alpine Lite (~15MB) or Ubuntu Full (~85MB) into isolated application storage.
- **Unified Agent Gateway:** Node.js Fastify gateway acting as a process manager, reverse proxy, and WebSocket terminal server.
- **Mobile-First PWA Dashboard:** Instant tab switching between OpenCode, DeepSeek Harness, OpenClaw, Hermes Agent, and Live Terminal.
- **Floating Keyboard Accessory Bar:** One-tap syntax shortcuts (`/`, `@`, `!`, `Tab`, `Esc`, `Ctrl+C`, arrows) docked above the software keyboard.

---

## 🛠️ Build & Quick Start

1. **Clone & Open Project:**
   ```bash
   git clone https://github.com/your-username/agentdeck.git
   cd agentdeck
   ```
2. **Compile Debug APK:**
   ```bash
   gradle assembleDebug
   ```
3. **Install & Run:**
   Install `app/build/outputs/apk/debug/app-debug.apk` onto an arm64 Android device or emulator.
