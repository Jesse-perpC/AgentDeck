/* AgentDeck · agent workspaces (start/stop + proxied console) */
(function () {
    'use strict';

    var AD = window.AgentDeck;

    var AGENTS = [
        {
            id: 'opencode',
            name: 'OpenCode',
            icon: 'i-code',
            accent: '34, 211, 238',
            tag: 'coding agent',
            port: 4097,
            blurb: 'AI coding assistant and development workflow server.',
            command: 'opencode serve'
        },
        {
            id: 'deepseek',
            name: 'DeepSeek Harness',
            icon: 'i-brain',
            accent: '139, 92, 246',
            tag: 'orchestration',
            port: 4098,
            blurb: 'DeepSeek agent orchestration and web harness.',
            command: 'dsh web'
        },
        {
            id: 'openclaw',
            name: 'OpenClaw',
            icon: 'i-claw',
            accent: '74, 222, 128',
            tag: 'tool gateway',
            port: 4099,
            blurb: 'Multi-agent autonomous tool execution gateway.',
            command: 'openclaw gateway'
        },
        {
            id: 'hermes',
            name: 'Hermes Agent',
            icon: 'i-orbit',
            accent: '251, 191, 36',
            tag: 'task runner',
            port: 4100,
            blurb: 'Hermes autonomous task runner and local LLM bridge.',
            command: 'hermes gateway run'
        }
    ];

    var state = {};

    AGENTS.forEach(function (agent) {
        state[agent.id] = { status: 'idle', message: '', mounted: false };
    });

    function agentById(id) {
        for (var i = 0; i < AGENTS.length; i += 1) {
            if (AGENTS[i].id === id) return AGENTS[i];
        }
        return null;
    }

    function view(id) {
        return document.getElementById('view-' + id);
    }

    function role(id, name) {
        var root = view(id);
        return root ? root.querySelector('[data-role="' + name + '"]') : null;
    }

    function template(agent) {
        return (
            '<section class="view" id="view-' +
            agent.id +
            '" role="tabpanel" aria-labelledby="tab-' +
            agent.id +
            '" data-view="' +
            agent.id +
            '" hidden>' +
            '<div class="agent-hero" style="--accent: rgb(' +
            agent.accent +
            '); --accent-rgb: ' +
            agent.accent +
            ';">' +
            '<div class="agent-id">' +
            '<div class="agent-glyph">' +
            AD.icon(agent.icon) +
            '</div>' +
            '<div class="agent-titles">' +
            '<h1>' +
            AD.escapeHtml(agent.name) +
            '</h1>' +
            '<p>' +
            AD.escapeHtml(agent.blurb) +
            '</p>' +
            '<div class="agent-meta">' +
            '<span class="pill" data-role="status" data-state="idle"><span class="dot"></span><span data-role="statusText">idle</span></span>' +
            '<span class="pill">:' +
            agent.port +
            '</span>' +
            '<span class="pill">' +
            AD.escapeHtml(agent.command) +
            '</span>' +
            '</div>' +
            '</div>' +
            '</div>' +
            '<div class="agent-actions">' +
            '<button class="btn btn-primary" type="button" data-action="start">' +
            AD.icon('i-play') +
            '<span>Start agent</span>' +
            '</button>' +
            '<button class="btn btn-danger" type="button" data-action="stop" disabled>' +
            AD.icon('i-stop') +
            '<span>Stop</span>' +
            '</button>' +
            '</div>' +
            '</div>' +
            '<div class="console">' +
            '<div class="console-head">' +
            '<span class="url-pill"><span class="lock" aria-hidden="true">●</span><span data-role="url">/proxy/' +
            agent.id +
            '/</span></span>' +
            '<div class="panel-actions">' +
            '<button class="icon-btn" type="button" data-action="reload" title="Reload console" aria-label="Reload console">' +
            AD.icon('i-refresh') +
            '</button>' +
            '<button class="icon-btn" type="button" data-action="open" title="Open in a new tab" aria-label="Open console in a new tab">' +
            AD.icon('i-external') +
            '</button>' +
            '</div>' +
            '</div>' +
            '<div class="console-body" data-role="console">' +
            emptyState(agent) +
            '</div>' +
            '</div>' +
            '</section>'
        );
    }

    function emptyState(agent, kind, message) {
        if (kind === 'error') {
            return (
                '<div class="console-empty">' +
                AD.icon('i-alert') +
                '<strong>Could not start ' +
                AD.escapeHtml(agent.name) +
                '</strong>' +
                '<p>' +
                AD.escapeHtml(message || 'The agent process did not report ready.') +
                '</p>' +
                '<button class="btn btn-ghost" type="button" data-action="start">' +
                AD.icon('i-refresh') +
                '<span>Try again</span>' +
                '</button>' +
                '</div>'
            );
        }
        return (
            '<div class="console-empty">' +
            AD.icon(agent.icon) +
            '<strong>Console is idle</strong>' +
            '<p>Start the agent to attach its web interface on <code>:' +
            agent.port +
            '</code>. It runs inside the PRoot container, next to the gateway.</p>' +
            '</div>'
        );
    }

    function setStatus(id, status, label) {
        state[id].status = status;
        var pill = role(id, 'status');
        var text = role(id, 'statusText');
        if (pill) pill.dataset.state = status;
        if (text) text.textContent = label || status;
        syncButtons(id);
    }

    function syncButtons(id) {
        var root = view(id);
        if (!root) return;
        var status = state[id].status;
        var start = root.querySelector('[data-action="start"]');
        var stop = root.querySelector('[data-action="stop"]');
        if (start) start.disabled = status === 'running' || status === 'starting';
        if (stop) stop.disabled = status === 'idle' || status === 'error';
    }

    function consoleBody(id) {
        return role(id, 'console');
    }

    function showLoader(id) {
        var body = consoleBody(id);
        if (!body) return;
        body.innerHTML =
            '<div class="loader"><div class="loader-ring"></div><p>starting process…</p></div>';
    }

    function showError(id, message) {
        var body = consoleBody(id);
        var agent = agentById(id);
        if (!body || !agent) return;
        state[id].mounted = false;
        body.innerHTML = emptyState(agent, 'error', message);
        syncButtons(id);
    }

    function showEmpty(id) {
        var body = consoleBody(id);
        var agent = agentById(id);
        if (!body || !agent) return;
        state[id].mounted = false;
        body.innerHTML = emptyState(agent);
    }

    function mountFrame(id) {
        var body = consoleBody(id);
        var agent = agentById(id);
        if (!body || !agent) return;

        var bust = Date.now();
        body.innerHTML =
            '<div class="loader"><div class="loader-ring"></div><p>attaching console…</p></div>' +
            '<iframe title="' +
            AD.escapeHtml(agent.name) +
            ' console" src="/proxy/' +
            agent.id +
            '/?t=' +
            bust +
            '" referrerpolicy="no-referrer"></iframe>';

        var frame = body.querySelector('iframe');
        var loader = body.querySelector('.loader');
        function done() {
            if (loader && loader.parentNode) loader.parentNode.removeChild(loader);
        }
        if (frame) {
            frame.addEventListener('load', done);
            setTimeout(done, 9000);
        }
        state[id].mounted = true;
    }

    function start(id) {
        var agent = agentById(id);
        if (!agent || state[id].status === 'starting' || state[id].status === 'running') return;

        setStatus(id, 'starting', 'starting…');
        showLoader(id);

        AD.api('/api/agents/' + encodeURIComponent(id) + '/start', { method: 'POST', timeout: 25000 })
            .then(function (data) {
                if (!data || data.success !== true) {
                    throw new Error((data && (data.error || data.message)) || 'Agent did not report ready.');
                }
                setStatus(id, 'running', 'running');
                mountFrame(id);
                AD.toast(agent.name + ' is live on port ' + agent.port, 'success');
            })
            .catch(function (error) {
                setStatus(id, 'error', 'failed');
                showError(id, error.message);
                AD.toast(agent.name + ': ' + error.message, 'error');
            });
    }

    function stop(id) {
        var agent = agentById(id);
        if (!agent) return;
        if (state[id].status === 'idle') return;

        setStatus(id, 'starting', 'stopping…');
        AD.api('/api/agents/' + encodeURIComponent(id) + '/stop', { method: 'POST', timeout: 15000 })
            .then(function () {
                setStatus(id, 'idle', 'idle');
                showEmpty(id);
                AD.toast(agent.name + ' stopped.', 'info');
            })
            .catch(function (error) {
                AD.toast('Could not stop ' + agent.name + ': ' + error.message, 'error');
                setStatus(id, state[id].status === 'starting' ? 'running' : state[id].status, 'running');
            });
    }

    function onAction(event) {
        var button = event.target.closest ? event.target.closest('[data-action]') : null;
        if (!button) return;
        var root = button.closest('[data-view]');
        if (!root) return;

        var id = root.dataset.view;
        var action = button.dataset.action;

        if (action === 'start') start(id);
        else if (action === 'stop') stop(id);
        else if (action === 'reload' && state[id].mounted) mountFrame(id);
        else if (action === 'open') {
            if (state[id].mounted) window.open('/proxy/' + id + '/', '_blank', 'noopener');
            else AD.toast('Start the agent before opening its console.', 'info');
        }
    }

    function spotlight(event) {
        var hero = event.target.closest ? event.target.closest('.agent-hero') : null;
        if (!hero) return;
        var rect = hero.getBoundingClientRect();
        hero.style.setProperty('--mx', event.clientX - rect.left + 'px');
        hero.style.setProperty('--my', event.clientY - rect.top + 'px');
    }

    function render() {
        var host = document.getElementById('agentViews');
        if (!host) return;
        host.innerHTML = AGENTS.map(template).join('');
        host.addEventListener('click', onAction);
        host.addEventListener('pointermove', spotlight);
        AGENTS.forEach(function (agent) {
            syncButtons(agent.id);
        });
    }

    function applyHealth(list) {
        if (!Array.isArray(list)) return;
        list.forEach(function (entry) {
            var id = entry && entry.name;
            if (!id || !state[id]) return;

            if (entry.running) {
                if (state[id].status !== 'running') {
                    setStatus(id, 'running', 'running');
                    if (!state[id].mounted) mountFrame(id);
                }
            } else if (state[id].status === 'running') {
                setStatus(id, 'idle', 'idle');
                showEmpty(id);
            }
        });
    }

    AD.agents = {
        list: AGENTS,
        start: start,
        stop: stop,
        applyHealth: applyHealth,
        status: function (id) {
            return state[id] ? state[id].status : 'idle';
        },
        runningCount: function () {
            return AGENTS.filter(function (agent) {
                return state[agent.id].status === 'running';
            }).length;
        },
        init: render
    };

    AD.onReady(render);
})();
