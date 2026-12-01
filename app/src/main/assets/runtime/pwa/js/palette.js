/* AgentDeck · command palette */
(function () {
    'use strict';

    var AD = window.AgentDeck;

    var backdrop = null;
    var input = null;
    var list = null;
    var actions = [];
    var filtered = [];
    var selected = 0;
    var lastFocused = null;

    function buildActions() {
        var items = [];

        AD.agents.list.forEach(function (agent) {
            items.push({
                label: 'Open ' + agent.name,
                hint: 'workspace',
                icon: agent.icon,
                run: function () {
                    AD.nav.go(agent.id);
                }
            });
            items.push({
                label: 'Start ' + agent.name,
                hint: ':' + agent.port,
                icon: 'i-play',
                run: function () {
                    AD.agents.start(agent.id);
                }
            });
            items.push({
                label: 'Stop ' + agent.name,
                hint: 'agent',
                icon: 'i-stop',
                kind: 'danger',
                run: function () {
                    AD.agents.stop(agent.id);
                }
            });
        });

        items.push({
            label: 'Open live shell',
            hint: 'workspace',
            icon: 'i-terminal',
            run: function () {
                AD.nav.go('terminal');
            }
        });
        items.push({
            label: 'Clear shell output',
            hint: 'shell',
            icon: 'i-trash',
            run: function () {
                AD.terminal.clear();
            }
        });
        items.push({
            label: 'Reconnect shell',
            hint: 'shell',
            icon: 'i-refresh',
            run: function () {
                AD.terminal.connect();
            }
        });
        items.push({
            label: 'Refresh gateway status',
            hint: 'system',
            icon: 'i-activity',
            run: function () {
                AD.status.refresh();
            }
        });

        return items;
    }

    function render() {
        if (!list) return;
        list.innerHTML = '';

        if (!filtered.length) {
            var empty = document.createElement('li');
            empty.className = 'palette-empty';
            empty.textContent = 'No matching command.';
            list.appendChild(empty);
            return;
        }

        filtered.forEach(function (action, index) {
            var item = document.createElement('li');
            item.className = 'palette-item';
            item.id = 'palette-item-' + index;
            item.dataset.kind = action.kind || 'default';
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', index === selected ? 'true' : 'false');
            item.innerHTML =
                AD.icon(action.icon) +
                '<span class="label"></span>' +
                '<span class="hint"></span>';
            item.querySelector('.label').textContent = action.label;
            item.querySelector('.hint').textContent = action.hint || '';

            item.addEventListener('click', function () {
                run(index);
            });
            item.addEventListener('mousemove', function () {
                if (selected !== index) {
                    selected = index;
                    paint();
                }
            });

            list.appendChild(item);
        });

        if (input) input.setAttribute('aria-activedescendant', 'palette-item-' + selected);
    }

    function paint() {
        if (!list) return;
        var items = list.querySelectorAll('.palette-item');
        for (var i = 0; i < items.length; i += 1) {
            items[i].setAttribute('aria-selected', i === selected ? 'true' : 'false');
        }
        var active = list.querySelector('[aria-selected="true"]');
        if (active && active.scrollIntoView) {
            active.scrollIntoView({ block: 'nearest' });
        }
        if (input) input.setAttribute('aria-activedescendant', 'palette-item-' + selected);
    }

    function filter(query) {
        var needle = query.trim().toLowerCase();
        filtered = !needle
            ? actions.slice()
            : actions.filter(function (action) {
                  return action.label.toLowerCase().indexOf(needle) !== -1;
              });
        selected = 0;
        render();
    }

    function run(index) {
        var action = filtered[index];
        if (!action) return;
        close();
        setTimeout(function () {
            action.run();
        }, 60);
    }

    function open() {
        if (!backdrop) return;
        lastFocused = document.activeElement;
        actions = buildActions();
        filtered = actions.slice();
        selected = 0;
        backdrop.hidden = false;
        if (input) {
            input.value = '';
            input.focus();
        }
        render();
    }

    function close() {
        if (!backdrop || backdrop.hidden) return;
        backdrop.hidden = true;
        if (lastFocused && lastFocused.focus) lastFocused.focus();
    }

    function isOpen() {
        return backdrop ? !backdrop.hidden : false;
    }

    function onKeyDown(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            close();
        } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!filtered.length) return;
            selected = (selected + 1) % filtered.length;
            paint();
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!filtered.length) return;
            selected = (selected - 1 + filtered.length) % filtered.length;
            paint();
        } else if (event.key === 'Enter') {
            event.preventDefault();
            run(selected);
        }
    }

    function init() {
        backdrop = document.getElementById('palette');
        input = document.getElementById('paletteInput');
        list = document.getElementById('paletteList');
        if (!backdrop || !input || !list) return;

        input.addEventListener('input', function () {
            filter(input.value);
        });
        input.addEventListener('keydown', onKeyDown);

        backdrop.addEventListener('mousedown', function (event) {
            if (event.target === backdrop) close();
        });

        var trigger = document.getElementById('paletteBtn');
        if (trigger) {
            trigger.addEventListener('click', function () {
                if (isOpen()) close();
                else open();
            });
        }
    }

    AD.palette = { init: init, open: open, close: close, isOpen: isOpen };

    AD.onReady(init);
})();
