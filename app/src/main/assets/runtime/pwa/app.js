function switchTab(tabName, btn) {
    document.querySelectorAll('.view-container').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

    const view = document.getElementById(`view-${tabName}`);
    if (view) view.classList.add('active');
    if (btn) btn.classList.add('active');
}

async function startAgent(name) {
    try {
        const res = await fetch(`/api/agents/${name}/start`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
            const container = document.getElementById(`proxy-container-${name}`);
            if (container) {
                container.innerHTML = `<iframe src="/proxy/${name}/" style="width:100%; height:100%; border:none; border-radius:8px;"></iframe>`;
            }
        } else {
            alert(`${name} start status: ${JSON.stringify(data)}`);
        }
    } catch (e) {
        alert(`Failed to start ${name}: ${e.message}`);
    }
}

async function stopAgent(name) {
    try {
        const res = await fetch(`/api/agents/${name}/stop`, { method: 'POST' });
        await res.json();
        const container = document.getElementById(`proxy-container-${name}`);
        if (container) container.innerHTML = '';
    } catch (e) {
        alert(`Failed to stop ${name}: ${e.message}`);
    }
}

// WebSocket Terminal
const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
let ws = null;
const termOutput = document.getElementById('terminal-output');
if (termOutput && location.host !== '') {
    ws = new WebSocket(`${proto}//${location.host}/ws/terminal`);
    ws.onmessage = (event) => {
        termOutput.innerText += event.data;
        termOutput.scrollTop = termOutput.scrollHeight;
    };
    ws.onerror = () => {
        if (termOutput) termOutput.innerText += '\n[terminal connection failed]';
    };
}

function handleTerminalInput(e) {
    if (e.key === 'Enter') {
        const input = e.target;
        if (!ws || ws.readyState !== WebSocket.OPEN) {
            if (termOutput) termOutput.innerText += '\n[terminal not connected]';
            return;
        }
        ws.send(input.value + '\n');
        if (termOutput) termOutput.innerText += `$ ${input.value}\n`;
        input.value = '';
    }
}

// Register Service Worker
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(err => {
        console.log('SW registration failed:', err);
    });
}
