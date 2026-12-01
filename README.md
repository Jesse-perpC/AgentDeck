# 🚀 AgentDeck

<div align="center">

[![Android MinSDK](https://img.shields.io/badge/minSdk-26%2B-blue.svg)](https://developer.android.com)
[![Target ABI](https://img.shields.io/badge/ABI-arm64--v8a-green.svg)](https://developer.android.com)
[![PRoot Runtime](https://img.shields.io/badge/PRoot-Native%20Linux-orange.svg)](https://proot.me)
[![License](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)

### **The embedded Linux AI agent command center for Android**
*Run OpenCode, DeepSeek Harness, OpenClaw and Hermes locally in a zero-dependency PRoot container, driven from one dashboard.*

</div>

---

## 🌟 Architecture

```
 ┌────────────────────────────────────────────────────────┐
 │                  Android Jetpack Compose               │
 │         (MainActivity & MainWebViewActivity)           │
 └───────────────────────────┬────────────────────────────┘
                             │ Local HTTP / PWA WebView
 ┌───────────────────────────▼────────────────────────────┐
 │               PRoot user-space Linux container         │
 │   (Alpine / Ubuntu rootfs + bind-mounted /workspace)   │
 └───────────────────────────┬────────────────────────────┘
                             │ Local gateway (:4096)
         ┌───────────────────┼───────────────────┐
         ▼                   ▼                   ▼
    [OpenCode]         [DeepSeek DSH]       [OpenClaw]    [Hermes Agent]
```

## 🔥 Key capabilities

- **Zero Termux dependency** — PRoot binaries (`libproot.so`, `libproot-loader.so`) ship inside `jniLibs/arm64-v8a/`.
- **First-run Linux downloader** — pulls Alpine Lite (~15 MB) or Ubuntu Base (~85 MB) into isolated app storage, extracts it safely (zip-slip guarded, permissions and symlinks preserved) and configures DNS.
- **Unified agent gateway** — a Fastify process manager that starts/stops agents, waits for each one to actually open its port, reverse-proxies their web UIs under `/proxy/<agent>/`, and serves a WebSocket shell bound to `/workspace`.
- **Agent command center** — a mobile-first PWA dashboard with live telemetry, per-agent consoles, a command palette and a real shell.
- **Soft-keyboard accessory bar** — one-tap `/ @ ! Tab Esc Ctrl+C ↑ ↓` keys that talk straight to the shell input.

## 🖥️ The dashboard

The PWA in `app/src/main/assets/runtime/pwa/` is the app's user interface:

| Piece | What it does |
| --- | --- |
| Telemetry strip | gateway state + uptime, running agents, request latency sparkline, shell link, local clock |
| Agent workspaces | one panel per agent with live status, port, start/stop and an inline console for the proxied UI |
| Live shell | WebSocket terminal against `/workspace` with command history, clear/copy and reconnect |
| Command palette | `Ctrl K` / `⌘K` — jump to a workspace, start or stop an agent, refresh status |
| Shortcuts | `1`–`5` switch workspaces, `↑`/`↓` walk shell history, `Esc` closes overlays |

Assets are plain HTML/CSS/JS (no build step, classic scripts) so the same files work from the gateway (`http://127.0.0.1:4096/`) and from the bundled `file://` fallback shown while the gateway boots.

## 🔌 Gateway API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/health` | gateway status, uptime, per-agent state |
| `GET` | `/api/agents` | agent list with ports and running state |
| `GET` | `/api/agents/:name/logs` | last lines of an agent's stdout/stderr |
| `POST` | `/api/agents/:name/start` | spawn an agent and wait until its port answers (503 + reason when it cannot) |
| `POST` | `/api/agents/:name/stop` | terminate the agent's whole process group |
| `GET` | `/proxy/:name/*` | reverse proxy to the agent's own web UI |
| `WS` | `/ws/terminal` | interactive `/bin/bash` inside the PRoot container |

## 🛠️ Build & quick start

1. **Clone & open** the project in Android Studio.
2. **Compile a debug APK:**
   ```bash
   ./gradlew assembleDebug
   ```
3. **Install & run** `app/build/outputs/apk/debug/app-debug.apk` on an arm64 device or emulator (API 26+).

The first launch downloads the rootfs, installs the gateway dependencies and the agents you select, then opens the dashboard. See [BUILD_AND_BUNDLE.md](BUILD_AND_BUNDLE.md) for the PRoot binaries and CI signing details.

## 🧪 Running the gateway without a device

The dashboard and gateway are plain Node.js and can run anywhere:

```bash
cd app/src/main/assets/runtime/gateway
npm install
node server.js        # http://127.0.0.1:4096
```

Agent start/stop and the proxy only work where the agent binaries exist (inside the PRoot container); the shell and the dashboard work everywhere. `GATEWAY_PORT`, `GATEWAY_HOST` and `AGENTDECK_WORKSPACE` override the defaults.
