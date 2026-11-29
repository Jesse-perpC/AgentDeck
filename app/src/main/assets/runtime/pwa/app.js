function switchTab(tabName) {
    document.querySelectorAll('.view-container').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

    document.getElementById(`view-${tabName}`).classList.add('active');
    event.target.classList.add('active');
}

async function startAgent(name) {
    try {
        const res = await fetch(`/api/agents/${name}/start`, { method: 'POST' });
        const data = await res.json();
        alert(`${name} start status: ${JSON.stringify(data)}`);
        if (data.success) {
            const container = document.getElementById(`proxy-container-${name}`);
            container.innerHTML = `<iframe src="/proxy/${name}/" style="width:100%; height:100%; border:none; border-radius:8px;"></iframe>`;
        }
    } catch (e) {
        alert(`Failed to start ${name}: ${e.message}`);
    }
}

async function stopAgent(name) {
    try {
        const res = await fetch(`/api/agents/${name}/stop`, { method: 'POST' });
        const data = await res.json();
        alert(`${name} stopped.`);
        document.getElementById(`proxy-container-${name}`).innerHTML = '';
    } catch (e) {
        alert(`Failed to stop ${name}: ${e.message}`);
    }
}

// WebSocket Terminal
const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
const ws = new WebSocket(`${proto}//${location.host}/ws/terminal`);
const termOutput = document.getElementById('terminal-output');

ws.onmessage = (event) => {
    termOutput.innerText += event.data;
    termOutput.scrollTop = termOutput.scrollHeight;
};

function handleTerminalInput(e) {
    if (e.key === 'Enter') {
        const input = e.target;
        ws.send(input.value + '\n');
        termOutput.innerText += `$ ${input.value}\n`;
        input.value = '';
    }
}

// Register Service Worker
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(err => {
        console.log('SW registration failed:', err);
    });
}
