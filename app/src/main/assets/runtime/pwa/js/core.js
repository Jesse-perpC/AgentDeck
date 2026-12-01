/* AgentDeck · shared helpers (classic script, no build step) */
(function () {
    'use strict';

    var AD = (window.AgentDeck = window.AgentDeck || {});

    AD.$ = function (selector, root) {
        return (root || document).querySelector(selector);
    };

    AD.$$ = function (selector, root) {
        return Array.prototype.slice.call((root || document).querySelectorAll(selector));
    };

    AD.icon = function (id, extraClass) {
        return (
            '<svg class="i ' + (extraClass || '') + '" aria-hidden="true"><use href="#' + id + '"></use></svg>'
        );
    };

    AD.escapeHtml = function (value) {
        return String(value).replace(/[&<>"']/g, function (ch) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
        });
    };

    AD.formatDuration = function (totalSeconds) {
        var s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
        var hours = Math.floor(s / 3600);
        var minutes = Math.floor((s % 3600) / 60);
        var seconds = s % 60;
        if (hours > 0) {
            return hours + 'h ' + String(minutes).padStart(2, '0') + 'm';
        }
        if (minutes > 0) {
            return minutes + 'm ' + String(seconds).padStart(2, '0') + 's';
        }
        return seconds + 's';
    };

    AD.store = {
        get: function (key, fallback) {
            try {
                var raw = window.localStorage.getItem('agentdeck.' + key);
                return raw === null ? fallback : JSON.parse(raw);
            } catch (_) {
                return fallback;
            }
        },
        set: function (key, value) {
            try {
                window.localStorage.setItem('agentdeck.' + key, JSON.stringify(value));
            } catch (_) {
                /* storage disabled — preferences simply do not persist */
            }
        }
    };

    /**
     * JSON request helper with a hard timeout and a readable error message.
     */
    AD.api = function (path, options) {
        options = options || {};
        var controller = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = setTimeout(function () {
            if (controller) controller.abort();
        }, options.timeout || 15000);

        return fetch(path, {
            method: options.method || 'GET',
            headers: options.body ? { 'content-type': 'application/json' } : undefined,
            body: options.body ? JSON.stringify(options.body) : undefined,
            signal: controller ? controller.signal : undefined,
            cache: 'no-store'
        })
            .then(function (response) {
                return response
                    .json()
                    .catch(function () {
                        return null;
                    })
                    .then(function (data) {
                        if (!response.ok) {
                            var message =
                                (data && (data.error || data.message)) ||
                                'Request failed with status ' + response.status;
                            var error = new Error(message);
                            error.status = response.status;
                            error.data = data;
                            throw error;
                        }
                        return data;
                    });
            })
            .catch(function (error) {
                if (error && error.name === 'AbortError') {
                    throw new Error('The gateway did not respond in time.');
                }
                if (error instanceof TypeError) {
                    throw new Error('Cannot reach the local gateway. Is the runtime running?');
                }
                throw error;
            })
            .then(
                function (data) {
                    clearTimeout(timer);
                    return data;
                },
                function (error) {
                    clearTimeout(timer);
                    throw error;
                }
            );
    };

    AD.toast = function (message, kind, timeout) {
        var host = document.getElementById('toasts');
        if (!host) return;

        var icons = { success: 'i-check', error: 'i-alert', info: 'i-info' };
        var node = document.createElement('div');
        node.className = 'toast';
        node.dataset.kind = kind || 'info';
        node.innerHTML = AD.icon(icons[kind] || icons.info) + '<div class="toast-body"></div>';
        node.querySelector('.toast-body').textContent = String(message);
        host.appendChild(node);

        var removed = false;
        function remove() {
            if (removed) return;
            removed = true;
            node.classList.add('leaving');
            setTimeout(function () {
                if (node.parentNode) node.parentNode.removeChild(node);
            }, 260);
        }

        var timer = setTimeout(remove, timeout || 4600);
        node.addEventListener('click', function () {
            clearTimeout(timer);
            remove();
        });
    };

    AD.onReady = function (fn) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', fn, { once: true });
        } else {
            fn();
        }
    };

    AD.reducedMotion = window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false;
})();
