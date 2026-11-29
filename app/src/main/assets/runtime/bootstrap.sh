#!/bin/bash
export DEBIAN_FRONTEND=noninteractive
[ -f /root/.agentdeck.env ] && . /root/.agentdeck.env

echo "=== AgentDeck Bootstrap Started ==="

if command -v apk &> /dev/null; then
    echo "Detected Alpine Linux (apk)"
    apk update
    apk add --no-cache nodejs npm python3 py3-pip git curl bash ca-certificates
elif command -v apt-get &> /dev/null; then
    echo "Detected Ubuntu/Debian (apt-get)"
    apt-get update
    apt-get install -y nodejs npm python3 python3-pip git curl bash ca-certificates
fi

echo "Installing Agent CLIs & Gateway Dependencies..."
mkdir -p /opt/agentdeck/gateway
cd /opt/agentdeck/gateway

# Initialize package.json if not present
if [ ! -f package.json ]; then
    npm init -y
    npm install fastify @fastify/static @fastify/websocket @fastify/http-proxy ws
fi

# Install AI Agents globally or locally
if echo "$SELECTED_AGENTS" | grep -q "opencode"; then
    npm install -g @opencode/cli || echo "OpenCode install failed or mocked"
fi
if echo "$SELECTED_AGENTS" | grep -q "openclaw"; then
    npm install -g openclaw || echo "OpenClaw install failed or mocked"
fi
if echo "$SELECTED_AGENTS" | grep -q "deepseek"; then
    pip install --break-system-packages deepseek-harness || echo "DeepSeek harness install failed"
fi
if echo "$SELECTED_AGENTS" | grep -q "hermes"; then
    pip install --break-system-packages hermes-agent || echo "Hermes agent install failed"
fi

echo "=== AgentDeck Bootstrap Complete ==="
