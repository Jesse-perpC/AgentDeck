/* AgentDeck · live PRoot shell over WebSocket */
(function () {
    'use strict';

    var AD = window.AgentDeck;
    var MAX_LINES = 1500;

    var state = {
        ws: null,
        connected: false,
        manualClose: false,
        retry: 0,
        retryTimer: null,
        pending: '',
        history: AD.store.get('shellHistory', []),
        historyIndex: -1,
        lines: []
    };

    function els() {
        return {
            out: document.getElementById('terminal-output'),
            input: document.getElementById('terminal-input'),
            form: document.getElementById('terminalForm'),
            chip: document.getElementById('termChip'),
            chipLabel: document.getElementById('termChipLabel'),
            metric: document.getElementById('metricTerminal')
        };
    }

    function setStatus(kind, label) {
        var e = els();
        if (e.chip) {
            e.chip.dataset.state = kind;
            if (e.chipLabel) e.chipLabel.textContent = label;
        }
        if (e.metric) {
            e.metric.textContent = kind === 'online' ? 'linked' : kind === 'offline' ? 'offline' : 'linking';
            e.metric.className = kind === 'online' ? 'ok' : kind === 'offline' ? 'bad' : '';
        }
        if (AD.status) AD.status.setTerminal(kind === 'online');
    }

    function pushLine(text, cls) {
        var out = els().out;
        if (!out) return;

        var line = document.createElement('div');
        line.className = 'term-line' + (cls ? ' ' + cls : '');
        line.textContent = text;
        out.appendChild(line);

        state.lines.push(text);
        while (out.childElementCount > MAX_LINES) {
            out.removeChild(out.firstChild);
            state.lines.shift();
        }

        var nearBottom = out.scrollHeight - out.scrollTop - out.clientHeight < 90;
        if (nearBottom || !state.connected) {
            out.scrollTop = out.scrollHeight;
        }
    }

    function banner() {
        pushLine('AgentDeck live shell · PRoot container', 'sys');
        pushLine('working directory: /workspace · type `help` for a few examples', 'sys');
    }

    function clear() {
        var out = els().out;
        if (out) out.innerHTML = '';
        state.lines = [];
        banner();
    }

    function connect() {
        var e = els();
        if (state.retryTimer) {
            clearTimeout(state.retryTimer);
            state.retryTimer = null;
        }
        if (state.ws) {
            state.manualClose = true;
            try {
                state.ws.close();
            } catch (_) {
                /* already closed */
            }
            state.ws = null;
        }
        state.manualClose = false;

        if (!location.host || location.protocol === 'file:') {
            setStatus('offline', 'no gateway');
            pushLine('The gateway is not reachable, so the shell cannot attach.', 'err');
            pushLine('Start AgentDeck on your device to open a live shell.', 'sys');
            return;
        }

        setStatus('pending', 'connecting');
        var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        var socket;
        try {
            socket = new WebSocket(proto + '//' + location.host + '/ws/terminal');
        } catch (error) {
            setStatus('offline', 'failed');
            pushLine('Could not open the shell socket: ' + error.message, 'err');
            return;
        }
        state.ws = socket;

        socket.onopen = function () {
            state.connected = true;
            state.retry = 0;
            setStatus('online', 'linked');
            if (state.lines.length === 0) banner();
            else pushLine('— shell reattached —', 'ok');
        };

        socket.onmessage = function (event) {
            var chunk = typeof event.data === 'string' ? event.data : '';
            if (!chunk) return;

            var parts = (state.pending + chunk).split('\n');
            state.pending = parts.pop();
            for (var i = 0; i < parts.length; i += 1) {
                pushLine(parts[i], '');
            }
            if (state.pending) {
                var out = els().out;
                if (out) {
                    var tail = out.lastElementChild;
                    if (!tail || tail.dataset.tail !== '1') {
                        tail = document.createElement('div');
                        tail.className = 'term-line';
                        tail.dataset.tail = '1';
                        out.appendChild(tail);
                    }
                    tail.textContent = state.pending;
                    out.scrollTop = out.scrollHeight;
                }
            }
        };

        socket.onerror = function () {
            setStatus('offline', 'socket error');
        };

        socket.onclose = function () {
            state.connected = false;
            state.pending = '';
            if (state.manualClose) return;

            setStatus('offline', 'disconnected');
            pushLine('— shell disconnected —', 'err');

            if (state.retry < 5) {
                state.retry += 1;
                var delay = Math.min(8000, 700 * state.retry);
                state.retryTimer = setTimeout(connect, delay);
            } else {
                pushLine('Reconnect attempts exhausted. Use the reconnect button to retry.', 'sys');
            }
        };
    }

    function sendCommand(raw) {
        var command = raw.replace(/\s+$/, '');
        if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
            AD.toast('Shell is not connected yet.', 'error');
            return false;
        }
        pushLine('❯ ' + command, 'cmd');
        state.ws.send(command + '\n');

        if (command) {
            var history = state.history.filter(function (entry) {
                return entry !== command;
            });
            history.push(command);
            state.history = history.slice(-60);
            AD.store.set('shellHistory', state.history);
        }
        state.historyIndex = state.history.length;
        return true;
    }

    function submit(event) {
        if (event) event.preventDefault();
        var input = els().input;
        if (!input) return;
        var value = input.value;

        if (value.trim().toLowerCase() === 'clear') {
            clear();
            input.value = '';
            return;
        }
        if (sendCommand(value)) input.value = '';
    }

    function onKeyDown(event) {
        if (event.key === 'ArrowUp') {
            if (!state.history.length) return;
            event.preventDefault();
            state.historyIndex = Math.max(0, Math.min(state.history.length - 1, state.historyIndex - 1));
            event.target.value = state.history[state.historyIndex] || '';
        } else if (event.key === 'ArrowDown') {
            if (!state.history.length) return;
            event.preventDefault();
            state.historyIndex = Math.min(state.history.length, state.historyIndex + 1);
            event.target.value = state.history[state.historyIndex] || '';
        } else if (event.key === 'Tab') {
            event.preventDefault();
            if (state.ws && state.ws.readyState === WebSocket.OPEN) state.ws.send('\t');
        } else if (event.key === 'l' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            clear();
        }
    }

    /** Keys dispatched from the Android soft-keyboard accessory bar. */
    function sendKey(key) {
        var input = els().input;
        var sequences = { Tab: '\t', Esc: '\u001b', 'Ctrl+C': '\u0003', '↑': '\u001b[A', '↓': '\u001b[B' };

        if (Object.prototype.hasOwnProperty.call(sequences, key)) {
            if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return false;
            state.ws.send(sequences[key]);
            return true;
        }

        if (input && typeof key === 'string') {
            var start = input.selectionStart === null ? input.value.length : input.selectionStart;
            input.value = input.value.slice(0, start) + key + input.value.slice(input.selectionEnd || start);
            var caret = start + key.length;
            input.setSelectionRange(caret, caret);
            input.focus();
            return true;
        }
        return false;
    }

    function copyOutput() {
        var text = state.lines.join('\n');
        if (!text) {
            AD.toast('Nothing to copy yet.', 'info');
            return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(
                function () {
                    AD.toast('Shell output copied.', 'success');
                },
                function () {
                    AD.toast('Clipboard is blocked by the system.', 'error');
                }
            );
        } else {
            AD.toast('Clipboard is not available here.', 'error');
        }
    }

    function wire() {
        var e = els();
        if (e.form) e.form.addEventListener('submit', submit);
        if (e.input) e.input.addEventListener('keydown', onKeyDown);

        var reconnect = document.getElementById('termReconnect');
        if (reconnect) reconnect.addEventListener('click', connect);

        var clearBtn = document.getElementById('termClear');
        if (clearBtn) clearBtn.addEventListener('click', clear);

        var copyBtn = document.getElementById('termCopy');
        if (copyBtn) copyBtn.addEventListener('click', copyOutput);
    }

    AD.terminal = {
        connect: connect,
        clear: clear,
        sendKey: sendKey,
        focus: function () {
            var input = els().input;
            if (input) input.focus();
        },
        isConnected: function () {
            return state.connected;
        },
        init: function () {
            wire();
            connect();
        }
    };

    AD.onReady(AD.terminal.init);
})();
