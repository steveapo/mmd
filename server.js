const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const { renderDiagram, launchBrowser } = require('./src/renderer');
const { detect: detectOllama, chatStream: ollamaChatStream, DEFAULT_HOST: OLLAMA_HOST } = require('./src/ollama');

const RULES_PATH = path.resolve(__dirname, 'rules', 'mermaid-system-prompt.md');
function loadSystemPrompt() {
  try { return fs.readFileSync(RULES_PATH, 'utf-8'); }
  catch { return 'You are a Mermaid diagram assistant. Always respond with one ```mermaid fenced code block.'; }
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'dist')));

// Warm Puppeteer browser instance
let browser = null;
async function getBrowser() {
  if (!browser?.connected) {
    browser = await launchBrowser();
  }
  return browser;
}

const SERVER_FORMATS = new Set(['svg', 'png-hd', 'png-4k', 'pdf']);
const SERVER_THEMES = new Set(['dark', 'light']);

app.post('/api/export', async (req, res) => {
  const { code, format, theme } = req.body;
  if (!code || !format) return res.status(400).send('Missing code or format');
  if (!SERVER_FORMATS.has(format)) {
    return res.status(400).send('Invalid format. Must be one of: ' + [...SERVER_FORMATS].join(', '));
  }
  const resolvedTheme = theme || 'dark';
  if (!SERVER_THEMES.has(resolvedTheme)) {
    return res.status(400).send('Invalid theme. Must be one of: ' + [...SERVER_THEMES].join(', '));
  }

  try {
    const b = await getBrowser();
    const { buffer, extension } = await renderDiagram({ code, format, theme: resolvedTheme, browser: b });

    const contentTypes = {
      svg: 'image/svg+xml',
      png: 'image/png',
      pdf: 'application/pdf',
    };
    res.setHeader('Content-Type', contentTypes[extension]);
    res.setHeader('Content-Disposition', `attachment; filename="diagram.${extension}"`);
    return res.send(buffer);
  } catch (err) {
    console.error('Export error:', err);
    const msg = err.message || 'Export failed';
    const status = msg.startsWith('Mermaid render error') || msg.startsWith('Invalid format') ? 400 : 500;
    return res.status(status).send(msg);
  }
});

// --- Ollama proxy endpoints ------------------------------------------------

app.get('/api/ollama/status', async (_req, res) => {
  const info = await detectOllama();
  res.json({
    available: info.available,
    host: info.host,
    modelCount: info.models ? info.models.length : 0,
    error: info.error,
  });
});

app.get('/api/ollama/models', async (_req, res) => {
  const info = await detectOllama();
  if (!info.available) return res.status(503).json({ error: info.error });
  res.json({
    models: info.models.map((m) => ({
      name: m.name,
      parameter_size: m.details?.parameter_size || null,
      family: m.details?.family || null,
    })),
  });
});

/**
 * Streams a chat completion as Server-Sent Events.
 * Body: { model, messages: [{role, content}, ...] }
 * The server appends the system prompt from rules/ so the browser never handles it.
 * Client consumes via fetch() + ReadableStream.
 */
app.post('/api/ollama/chat', async (req, res) => {
  const { model, messages } = req.body;
  if (!model || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'Missing model or messages' });
  }

  // Prepend the system prompt from rules/ so it's always applied.
  const systemPrompt = loadSystemPrompt();
  const withSystem = [{ role: 'system', content: systemPrompt }, ...messages.filter((m) => m.role !== 'system')];

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const writeEvent = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const abortController = new AbortController();
  let finished = false;

  // Abort only if the *response* stream is closed by the client before
  // we've finished. (Watching req.on('close') misfires in some configs.)
  res.on('close', () => {
    if (!finished) abortController.abort();
  });

  try {
    const full = await ollamaChatStream({
      host: OLLAMA_HOST,
      model,
      messages: withSystem,
      signal: abortController.signal,
      onToken: (t) => writeEvent('token', { text: t }),
    });
    writeEvent('done', { full });
    finished = true;
    res.end();
  } catch (err) {
    if (!res.writableEnded) {
      writeEvent('error', { message: err.message || 'Unknown Ollama error' });
      finished = true;
      res.end();
    }
  }
});

// ---------------------------------------------------------------------------

function tryListen(port, maxAttempts = 10) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    function attempt(p) {
      const server = app.listen(p, () => {
        console.log('Mermaid Editor running at http://localhost:' + p);
        resolve({ server, port: p });
      });
      server.on('error', (err) => {
        if (err.code === 'EADDRINUSE' && attempts < maxAttempts) {
          attempts++;
          attempt(p + 1);
        } else {
          reject(err);
        }
      });
    }
    attempt(port);
  });
}

tryListen(PORT).then(async (result) => {
  const { default: open } = await import('open');
  await open('http://localhost:' + result.port);
}).catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

process.on('SIGINT', async () => {
  console.log('\nShutting down...');
  if (browser) await browser.close().catch(() => {});
  process.exit(0);
});
process.on('SIGTERM', async () => {
  if (browser) await browser.close().catch(() => {});
  process.exit(0);
});
