const Fastify = require('fastify');
const fastifyStatic = require('@fastify/static');
const fastifyWebsocket = require('@fastify/websocket');
const fastifyProxy = require('@fastify/http-proxy');
const { spawn } = require('child_process');
const net = require('net');
const fs = require('fs');
const path = require('path');

const LISTEN_HOST = process.env.GATEWAY_HOST || '127.0.0.1';
const LISTEN_PORT = Number(process.env.GATEWAY_PORT || 4096);
const WORKSPACE_DIR = process.env.AGENTDECK_WORKSPACE || '/workspace';
const READY_TIMEOUT_MS = 15000;
const LOG_TAIL_LINES = 40;

const AGENTS = {
    opencode: { port: 4097, bin: 'opencode', args: ['serve', '--port', '4097'] },
    deepseek: { port: 4098, bin: 'dsh', args: ['web', '--port', '4098'] },
    openclaw: { port: 4099, bin: 'openclaw', args: ['gateway', '--port', '4099'] },
    hermes: { port: 4100, bin: 'hermes', args: ['gateway', 'run', '--port', '4100'] }
};

/** @type {Record<string, {child: import('child_process').ChildProcess, port: number, startedAt: number, output: string[]}>} */
const processes = {};

const fastify = Fastify({
    logger: true,
    bodyLimit: 1024 * 1024,
    disableRequestLogging: process.env.NODE_ENV === 'production'
});

fastify.register(fastifyWebsocket);

// PWA frontend (index.html is served for GET /)
fastify.register(fastifyStatic, {
    root: path.join(__dirname, '../pwa'),
    prefix: '/',
    index: 'index.html'
});

/* -------------------------------------------------------------- utilities */

function isRunning(name) {
    const entry = processes[name];
    return Boolean(entry && entry.child && entry.child.exitCode === null && !entry.child.killed);
}

function rememberOutput(name, chunk) {
    const entry = processes[name];
    if (!entry) return;
    const text = chunk.toString();
    text.split('\n').forEach((line) => {
        if (line.trim()) entry.output.push(line.trim());
    });
    if (entry.output.length > 200) entry.output.splice(0, entry.output.length - 200);
}

function lastOutput(name) {
    const entry = processes[name];
    if (!entry || !entry.output.length) return '';
    return entry.output.slice(-3).join(' | ');
}

function workingDirectory() {
    try {
        if (fs.existsSync(WORKSPACE_DIR) && fs.statSync(WORKSPACE_DIR).isDirectory()) return WORKSPACE_DIR;
    } catch (_) {
        /* fall through */
    }
    return process.cwd();
}

/** Resolves once something accepts TCP connections on the port. */
function waitForPort(port, timeoutMs) {
    return new Promise((resolve, reject) => {
        const deadline = Date.now() + timeoutMs;
        let settled = false;

        const finish = (fn, value) => {
            if (settled) return;
            settled = true;
            fn(value);
        };

        const attempt = () => {
            if (settled) return;
            const socket = net.connect({ port, host: '127.0.0.1' });
            socket.setTimeout(1500);

            const retry = () => {
                socket.destroy();
                if (settled) return;
                if (Date.now() > deadline) {
                    finish(reject, new Error(`nothing is listening on port ${port} yet`));
                } else {
                    setTimeout(attempt, 400);
                }
            };

            socket.once('connect', () => {
                socket.destroy();
                finish(resolve, true);
            });
            socket.once('error', retry);
            socket.once('timeout', retry);
        };

        attempt();
    });
}

function stopProcess(name) {
    const entry = processes[name];
    if (!entry) return false;
    delete processes[name];

    const { child } = entry;
    if (!child || child.exitCode !== null) return true;

    const signal = (sig) => {
        try {
            // detached: true puts the agent in its own process group, so this
            // also terminates its children.
            process.kill(-child.pid, sig);
        } catch (_) {
            try {
                child.kill(sig);
            } catch (__) {
                /* already gone */
            }
        }
    };

    signal('SIGTERM');
    const timer = setTimeout(() => signal('SIGKILL'), 4000);
    if (typeof timer.unref === 'function') timer.unref();
    return true;
}

function agentSummary(name) {
    const spec = AGENTS[name];
    const entry = processes[name];
    return {
        name,
        port: spec.port,
        command: `${spec.bin} ${spec.args.join(' ')}`,
        running: isRunning(name),
        pid: entry && entry.child ? entry.child.pid : null,
        startedAt: entry ? entry.startedAt : null,
        uptime: entry && isRunning(name) ? Math.round((Date.now() - entry.startedAt) / 1000) : 0
    };
}

function listAgents() {
    return Object.keys(AGENTS).map(agentSummary);
}

/* ---------------------------------------------------------------- routes */

fastify.get('/health', async () => ({
    status: 'ok',
    name: 'agentdeck-gateway',
    uptime: process.uptime(),
    startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
    workspace: workingDirectory(),
    agents: listAgents()
}));

fastify.get('/api/agents', async () => ({ agents: listAgents() }));

fastify.get('/api/agents/:name/logs', async (req, reply) => {
    const name = req.params.name;
    if (!AGENTS[name]) return reply.code(404).send({ error: 'Unknown agent', agent: name });
    const entry = processes[name];
    return {
        name,
        running: isRunning(name),
        lines: entry ? entry.output.slice(-LOG_TAIL_LINES) : []
    };
});

fastify.post('/api/agents/:name/start', async (req, reply) => {
    const name = req.params.name;
    const spec = AGENTS[name];
    if (!spec) return reply.code(404).send({ error: 'Unknown agent', agent: name });

    if (isRunning(name)) {
        return { success: true, port: spec.port, message: `${name} is already running` };
    }
    stopProcess(name); // clear a stale, exited entry

    let child;
    try {
        child = await new Promise((resolve, reject) => {
            const proc = spawn(spec.bin, spec.args, {
                cwd: workingDirectory(),
                env: { ...process.env, TERM: 'xterm-256color' },
                detached: true,
                stdio: ['ignore', 'pipe', 'pipe']
            });
            proc.once('spawn', () => resolve(proc));
            proc.once('error', (error) => reject(error));
        });
    } catch (error) {
        const reason =
            error && error.code === 'ENOENT'
                ? `${spec.bin} is not installed in this runtime yet`
                : (error && error.message) || 'spawn failed';
        return reply.code(503).send({ success: false, error: reason, agent: name });
    }

    processes[name] = { child, port: spec.port, startedAt: Date.now(), output: [] };
    child.stdout.on('data', (chunk) => rememberOutput(name, chunk));
    child.stderr.on('data', (chunk) => rememberOutput(name, chunk));
    child.on('error', (error) => {
        fastify.log.error(`agent ${name} error: ${error.message}`);
    });
    child.on('exit', (code, signal) => {
        fastify.log.info(`agent ${name} exited (code=${code}, signal=${signal})`);
        if (processes[name] && processes[name].child === child) delete processes[name];
    });

    try {
        await Promise.race([
            waitForPort(spec.port, READY_TIMEOUT_MS),
            new Promise((_, reject) => {
                child.once('exit', (code) => {
                    const tail = lastOutput(name);
                    reject(
                        new Error(
                            `${spec.bin} exited with code ${code} before opening port ${spec.port}` +
                                (tail ? ` — ${tail}` : '')
                        )
                    );
                });
            })
        ]);
    } catch (error) {
        stopProcess(name);
        return reply.code(503).send({
            success: false,
            error: error.message,
            agent: name,
            port: spec.port
        });
    }

    return { success: true, port: spec.port, pid: child.pid };
});

fastify.post('/api/agents/:name/stop', async (req, reply) => {
    const name = req.params.name;
    if (!AGENTS[name]) return reply.code(404).send({ error: 'Unknown agent', agent: name });
    const stopped = stopProcess(name);
    return { success: true, stopped, agent: name };
});

// Reverse proxy: /proxy/<agent>/ -> http://127.0.0.1:<port>/
// NOTE: do not enable the plugin's `websocket` option here. It installs its own
// server-level 'upgrade' listener that fights @fastify/websocket for the socket
// and crashes the gateway with ERR_HTTP_SOCKET_ASSIGNED.
Object.entries(AGENTS).forEach(([name, spec]) => {
    fastify.register(fastifyProxy, {
        upstream: `http://127.0.0.1:${spec.port}`,
        prefix: `/proxy/${name}`,
        rewritePrefix: '',
        http2: false
    });
});

/* ------------------------------------------------------- websocket shell */

fastify.register(async (instance) => {
    instance.get('/ws/terminal', { websocket: true }, (connection) => {
        // Newer @fastify/websocket passes the socket directly, older versions
        // wrap it in an object with a `.socket` property.
        const socket = connection.socket || connection;

        const shell = spawn('/bin/bash', [], {
            cwd: workingDirectory(),
            env: { ...process.env, TERM: 'xterm-256color' }
        });

        const close = () => {
            try {
                shell.kill('SIGTERM');
            } catch (_) {
                /* already gone */
            }
        };

        shell.on('error', (error) => {
            try {
                socket.send(`\r\nshell error: ${error.message}\r\n`);
            } catch (_) {
                /* socket closed */
            }
            close();
        });

        shell.stdout.on('data', (data) => {
            try {
                socket.send(data.toString());
            } catch (_) {
                /* socket closed */
            }
        });
        shell.stderr.on('data', (data) => {
            try {
                socket.send(data.toString());
            } catch (_) {
                /* socket closed */
            }
        });
        shell.on('exit', () => {
            try {
                socket.close();
            } catch (_) {
                /* already closed */
            }
        });

        socket.on('message', (message) => {
            try {
                shell.stdin.write(message.toString());
            } catch (_) {
                /* stdin closed */
            }
        });
        socket.on('close', close);
        socket.on('error', close);
    });
});

/* ----------------------------------------------------------- polish + SPA */

fastify.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    if (request.url === '/health' || request.url.startsWith('/api/')) {
        reply.header('cache-control', 'no-store');
    }
    return payload;
});

fastify.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/')) {
        return reply.code(404).send({ error: 'Unknown API route', path: request.url });
    }
    if (request.method === 'GET' && request.headers.accept && request.headers.accept.includes('text/html')) {
        return reply.sendFile('index.html');
    }
    return reply.code(404).send({ error: 'Not found', path: request.url });
});

fastify.setErrorHandler((error, request, reply) => {
    fastify.log.error(error);
    const status = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    return reply.code(status).send({
        success: false,
        error: status === 500 ? 'Internal gateway error' : error.message
    });
});

/* ------------------------------------------------------------- lifecycle */

async function shutdown(signal) {
    fastify.log.info(`received ${signal}, shutting down`);
    Object.keys(processes).forEach(stopProcess);
    try {
        await fastify.close();
    } catch (_) {
        /* ignore */
    }
    process.exit(0);
}

['SIGINT', 'SIGTERM'].forEach((signal) => {
    process.on(signal, () => {
        shutdown(signal);
    });
});

process.on('unhandledRejection', (reason) => {
    fastify.log.error({ err: reason }, 'unhandled rejection');
});

async function start() {
    try {
        await fastify.listen({ port: LISTEN_PORT, host: LISTEN_HOST });
        console.log(`AgentDeck gateway listening on http://${LISTEN_HOST}:${LISTEN_PORT}`);
    } catch (error) {
        fastify.log.error(error);
        process.exit(1);
    }
}

start();
