/* AgentDeck · app shell: navigation, telemetry, shortcuts */
(function () {
    'use strict';

    var AD = window.AgentDeck;
    var TABS = ['opencode', 'deepseek', 'openclaw', 'hermes', 'terminal'];
    var POLL_MS = 5000;

    var state = {
        tab: 'opencode',
        latency: [],
        terminalOnline: false,
        pollTimer: null
    };

    /* ---------------------------------------------------------- navigation */

    function moveGlider() {
        var glider = document.getElementById('tabGlider');
        var active = document.querySelector('.tab[aria-selected="true"]');
        if (!glider || !active || !active.offsetWidth) return;
        glider.style.width = active.offsetWidth + 'px';
        glider.style.transform = 'translateX(' + active.offsetLeft + 'px)';
    }

    function setTab(tab, silent) {
        if (TABS.indexOf(tab) === -1) tab = TABS[0];
        state.tab = tab;

        TABS.forEach(function (id) {
            var panel = document.getElementById('view-' + id);
            if (panel) panel.hidden = id !== tab;
        });

        AD.$$('.tab').forEach(function (button) {
            var active = button.dataset.tab === tab;
            button.setAttribute('aria-selected', active ? 'true' : 'false');
            button.tabIndex = active ? 0 : -1;
        });

        AD.$$('.mnav').forEach(function (button) {
            if (button.dataset.tab === tab) button.setAttribute('aria-current', 'page');
            else button.removeAttribute('aria-current');
        });

        moveGlider();

        if (!silent && location.hash.slice(1) !== tab) {
            try {
                history.replaceState(null, '', '#' + tab);
            } catch (_) {
                /* file:// and odd WebView contexts can reject history updates */
            }
        }
    }

    function wireNavigation() {
        AD.$$('.tab').forEach(function (button) {
            button.addEventListener('click', function () {
                setTab(button.dataset.tab);
            });
            button.addEventListener('keydown', function (event) {
                var index = TABS.indexOf(button.dataset.tab);
                if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    var next = TABS[(index + 1) % TABS.length];
                    setTab(next);
                    var target = document.querySelector('.tab[data-tab="' + next + '"]');
                    if (target) target.focus();
                } else if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    var prev = TABS[(index - 1 + TABS.length) % TABS.length];
                    setTab(prev);
                    var targetPrev = document.querySelector('.tab[data-tab="' + prev + '"]');
                    if (targetPrev) targetPrev.focus();
                }
            });
        });

        AD.$$('.mnav').forEach(function (button) {
            button.addEventListener('click', function () {
                setTab(button.dataset.tab);
            });
        });

        window.addEventListener('hashchange', function () {
            setTab(location.hash.slice(1), true);
        });

        window.addEventListener('resize', moveGlider);
    }

    /* ---------------------------------------------------------- telemetry */

    function sparkline(values) {
        var line = document.getElementById('sparkLine');
        if (!line) return;

        if (values.length < 2) {
            line.setAttribute('points', '0,26 120,26');
            return;
        }

        var max = Math.max.apply(null, values);
        var min = Math.min.apply(null, values);
        var span = Math.max(1, max - min);
        var points = values.map(function (value, index) {
            var x = (index / (values.length - 1)) * 120;
            var y = 26 - ((value - min) / span) * 22;
            return x.toFixed(1) + ',' + y.toFixed(1);
        });
        line.setAttribute('points', points.join(' '));
    }

    function setGateway(online, data, message) {
        var chip = document.getElementById('gatewayChip');
        var label = document.getElementById('gatewayLabel');
        var status = document.getElementById('metricStatus');
        var uptime = document.getElementById('metricUptime');

        if (chip) chip.dataset.state = online ? 'online' : 'offline';
        if (label) label.textContent = online ? 'Gateway online' : 'Gateway offline';
        if (status) {
            status.textContent = online ? 'online' : 'offline';
            status.className = online ? 'ok' : 'bad';
        }
        if (uptime) {
            uptime.textContent = online && data ? 'uptime ' + AD.formatDuration(data.uptime) : 'no signal';
        }

        if (!online) {
            if (message) AD.toast('Gateway unreachable — ' + message, 'error', 6000);
            return;
        }

        var agents = (data && data.agents) || [];
        var running = agents.filter(function (agent) {
            return agent.running;
        }).length;

        var metricAgents = document.getElementById('metricAgents');
        var hint = document.getElementById('metricAgentsHint');
        if (metricAgents) metricAgents.textContent = String(running);
        if (hint) hint.textContent = running === 0 ? 'all idle' : running + ' running';

        if (AD.agents) AD.agents.applyHealth(agents);
    }

    function poll() {
        var started = window.performance ? performance.now() : Date.now();
        return AD.api('/health', { timeout: 6000 })
            .then(function (data) {
                var elapsed = (window.performance ? performance.now() : Date.now()) - started;
                state.latency.push(Math.round(elapsed));
                if (state.latency.length > 24) state.latency.shift();

                var latency = document.getElementById('metricLatency');
                if (latency) latency.textContent = String(Math.round(elapsed));

                sparkline(state.latency);
                setGateway(true, data);
            })
            .catch(function (error) {
                var latency = document.getElementById('metricLatency');
                if (latency) latency.textContent = '—';
                setGateway(false, null, error.message);
            });
    }

    function startPolling() {
        if (state.pollTimer) clearInterval(state.pollTimer);
        poll();
        state.pollTimer = setInterval(poll, POLL_MS);

        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) poll();
        });
        window.addEventListener('online', poll);
    }

    function startClock() {
        var clock = document.getElementById('metricClock');
        if (!clock) return;
        function tick() {
            var now = new Date();
            clock.textContent = now.toLocaleTimeString([], { hour12: false });
        }
        tick();
        setInterval(tick, 1000);
    }

    /* ---------------------------------------------------------- shortcuts */

    function wireShortcuts() {
        document.addEventListener('keydown', function (event) {
            var target = event.target;
            var typing =
                target &&
                (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

            if ((event.metaKey || event.ctrlKey) && String(event.key).toLowerCase() === 'k') {
                event.preventDefault();
                if (AD.palette.isOpen()) AD.palette.close();
                else AD.palette.open();
                return;
            }

            if (typing || event.metaKey || event.ctrlKey || event.altKey) return;

            var index = parseInt(event.key, 10);
            if (!isNaN(index) && index >= 1 && index <= TABS.length) {
                event.preventDefault();
                setTab(TABS[index - 1]);
            }
        });
    }

    function labelShortcut() {
        var key = document.getElementById('paletteKey');
        if (!key) return;
        var isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
        key.textContent = isMac ? '⌘K' : 'Ctrl K';
    }

    function registerWorker() {
        if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
        navigator.serviceWorker.register('sw.js').catch(function () {
            /* offline caching is a nice-to-have; the app still runs */
        });
    }

    function init() {
        wireNavigation();
        setTab(location.hash.slice(1) || 'opencode', true);
        wireShortcuts();
        labelShortcut();
        startClock();
        startPolling();
        registerWorker();

        requestAnimationFrame(function () {
            moveGlider();
            setTimeout(moveGlider, 120);
        });
    }

    AD.nav = { go: setTab };
    AD.status = {
        refresh: poll,
        setTerminal: function (online) {
            state.terminalOnline = online;
        }
    };

    AD.onReady(init);
})();
