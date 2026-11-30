const Fastify = require('fastify');
const fastifyStatic = require('@fastify/static');
const fastifyWebsocket = require('@fastify/websocket');
const fastifyProxy = require('@fastify/http-proxy');
const { spawn } = require('child_process');
const path = require('path');

const fastify = Fastify({ logger: true });

fastify.register(fastifyWebsocket);

// Serve PWA frontend at '/' (index.html is served for GET /)
fastify.register(fastifyStatic, {
    root: path.join(__dirname, '../pwa'),
    prefix: '/',
    index: 'index.html'
});

const agentProcesses = {};
const agentPorts = {
    opencode: 4097,
    deepseek: 4098,
    openclaw: 4099,
    hermes: 4100
};

// Health endpoint
fastify.get('/health', async (reply) => {
    return {
        status: 'ok',
        uptime: process.uptime(),
        agents: Object.keys(agentPorts).map(name => ({
            name,
            port: agentPorts[name],
            running: !!agentProcesses[name] && agentProcesses[name].exitCode === null
        }))
    };
});

// Start Agent
fastify.post('/api/agents/:name/start', async (req, reply) => {
    const name = req.params.name;
    const port = agentPorts[name];
    if (!port) return reply.code(400).send({ error: 'Unknown agent' });

    if (agentProcesses[name] && agentProcesses[name].exitCode === null) {
        return { success: true, message: `${name} already running` };
    }

    let cmd = '';
    let args = [];
    if (name === 'opencode') {
        cmd = 'opencode';
        args = ['serve', '--port', port.toString()];
    } else if (name === 'deepseek') {
        cmd = 'dsh';
        args = ['web', '--port', port.toString()];
    } else if (name === 'openclaw') {
        cmd = 'openclaw';
        args = ['gateway', '--port', port.toString()];
    } else if (name === 'hermes') {
        cmd = 'hermes';
        args = ['gateway', 'run', '--port', port.toString()];
    }

    try {
        const proc = spawn(cmd, args, { env: process.env, shell: true });
        agentProcesses[name] = proc;
        proc.on('error', (err) => {
            fastify.log.error(`Failed to start ${name}: ${err.message}`);
            delete agentProcesses[name];
        });
        proc.on('exit', () => {
            delete agentProcesses[name];
        });
        return { success: true, port };
    } catch (e) {
        return reply.code(500).send({ error: e.message });
    }
});

// Stop Agent
fastify.post('/api/agents/:name/stop', async (req, reply) => {
    const name = req.params.name;
    const proc = agentProcesses[name];
    if (proc) {
        proc.kill('SIGTERM');
        delete agentProcesses[name];
        return { success: true };
    }
    return { success: false, message: 'Not running' };
});

// Proxy to agents
for (const [name, port] of Object.entries(agentPorts)) {
    fastify.register(fastifyProxy, {
        upstream: `http://127.0.0.1:${port}`,
        prefix: `/proxy/${name}`,
        rewritePrefix: '',
        http2: false
    });
}

// WebSocket terminal
fastify.register(async (fastifyInstance) => {
    fastifyInstance.get('/ws/terminal', { websocket: true }, (connection, req) => {
        // Newer @fastify/websocket versions pass the raw WebSocket directly;
        // older ones wrap it (with a `.socket` property).
        const ws = connection.socket ?? connection;

        const shell = spawn('/bin/bash', [], {
            env: process.env,
            cwd: '/workspace'
        });

        shell.stdout.on('data', (data) => {
            ws.send(data.toString());
        });
        shell.stderr.on('data', (data) => {
            ws.send(data.toString());
        });
        ws.on('message', (msg) => {
            shell.stdin.write(msg.toString());
        });
        ws.on('close', () => {
            shell.kill();
        });
        ws.on('error', () => {
            try { shell.kill(); } catch (_) {}
        });
    });
});

const start = async () => {
    try {
        await fastify.listen({ port: 4096, host: '127.0.0.1' });
        console.log('AgentDeck Gateway running on http://127.0.0.1:4096');
    } catch (err) {
        fastify.log.error(err);
        process.exit(1);
    }
};

start();
