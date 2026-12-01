#!/bin/bash
# AgentDeck first-boot bootstrap. Runs inside the PRoot rootfs as root, once.
# It installs the base runtime, the gateway's Node dependencies and the agents
# the user selected during onboarding (SELECTED_AGENTS from /root/.agentdeck.env).
export DEBIAN_FRONTEND=noninteractive
[ -f /root/.agentdeck.env ] && . /root/.agentdeck.env

echo "=== AgentDeck Bootstrap Started ==="

if command -v apk >/dev/null 2>&1; then
    echo "Detected Alpine Linux (apk)"
    apk update
    apk add --no-cache nodejs npm python3 py3-pip git curl bash ca-certificates
elif command -v apt-get >/dev/null 2>&1; then
    echo "Detected Ubuntu/Debian (apt-get)"
    apt-get update
    apt-get install -y nodejs npm python3 python3-pip git curl bash ca-certificates
else
    echo "No supported package manager found; assuming Node.js is already present"
fi

echo "Installing gateway dependencies..."
mkdir -p /opt/agentdeck/gateway /workspace
cd /opt/agentdeck/gateway || exit 1
if [ -f package.json ]; then
    npm install --no-audit --no-fund || echo "Gateway dependency install failed"
else
    npm init -y >/dev/null 2>&1
    npm install --no-audit --no-fund fastify @fastify/static @fastify/websocket @fastify/http-proxy ws ||
        echo "Gateway dependency install failed"
fi

echo "Installing selected agents: ${SELECTED_AGENTS:-none}"
if echo "${SELECTED_AGENTS:-}" | grep -q "opencode"; then
    npm install -g @opencode/cli || echo "OpenCode install failed or mocked"
fi
if echo "${SELECTED_AGENTS:-}" | grep -q "openclaw"; then
    npm install -g openclaw || echo "OpenClaw install failed or mocked"
fi
if echo "${SELECTED_AGENTS:-}" | grep -q "deepseek"; then
    pip install --break-system-packages deepseek-harness || pip install deepseek-harness ||
        echo "DeepSeek harness install failed"
fi
if echo "${SELECTED_AGENTS:-}" | grep -q "hermes"; then
    pip install --break-system-packages hermes-agent || pip install hermes-agent ||
        echo "Hermes agent install failed"
fi

echo "=== AgentDeck Bootstrap Complete ==="
