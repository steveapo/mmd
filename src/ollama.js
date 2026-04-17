const DEFAULT_HOST = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
const DETECT_TIMEOUT_MS = 1500;

function withTimeout(ms) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(t) };
}

/**
 * Probe Ollama. Resolves with { available: boolean, host, models?, error? }.
 * Never rejects — the caller should branch on `available`.
 */
async function detect(host = DEFAULT_HOST) {
  const { signal, clear } = withTimeout(DETECT_TIMEOUT_MS);
  try {
    const res = await fetch(`${host}/api/tags`, { signal });
    clear();
    if (!res.ok) {
      return { available: false, host, error: `Ollama responded with HTTP ${res.status}` };
    }
    const data = await res.json();
    const models = Array.isArray(data.models) ? data.models : [];
    return { available: true, host, models };
  } catch (err) {
    clear();
    const reason = err.name === 'AbortError' ? 'timed out' : (err.cause?.code || err.message);
    return { available: false, host, error: `Cannot reach ${host} (${reason})` };
  }
}

/**
 * Stream a chat completion from Ollama.
 *
 * @param {object} opts
 * @param {string} opts.host
 * @param {string} opts.model
 * @param {Array<{role:'system'|'user'|'assistant', content:string}>} opts.messages
 * @param {AbortSignal} [opts.signal]
 * @param {(chunk:string) => void} opts.onToken - called with each text delta
 * @returns {Promise<string>} full assistant response
 */
async function chatStream({ host = DEFAULT_HOST, model, messages, signal, onToken }) {
  const res = await fetch(`${host}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: true }),
    signal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Ollama /api/chat returned ${res.status}: ${errText || res.statusText}`);
  }

  // Ollama streams NDJSON — one JSON object per line. We decode incrementally
  // because a single line may arrive split across reads.
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let newlineIdx;
    while ((newlineIdx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newlineIdx).trim();
      buffer = buffer.slice(newlineIdx + 1);
      if (!line) continue;
      let obj;
      try { obj = JSON.parse(line); } catch { continue; }
      if (obj.error) throw new Error(`Ollama: ${obj.error}`);
      const delta = obj.message?.content;
      if (delta) {
        full += delta;
        if (onToken) onToken(delta);
      }
      if (obj.done) return full;
    }
  }
  // Flush any remaining buffered line
  const tail = buffer.trim();
  if (tail) {
    try {
      const obj = JSON.parse(tail);
      const delta = obj.message?.content;
      if (delta) {
        full += delta;
        if (onToken) onToken(delta);
      }
    } catch { /* ignore */ }
  }
  return full;
}

/**
 * Extract the first ```mermaid ... ``` fenced block from a string.
 * Returns null if no fence is found.
 */
function extractMermaidFence(text) {
  if (!text) return null;
  const match = text.match(/```mermaid\s*\n([\s\S]*?)```/);
  return match ? match[1].trim() : null;
}

module.exports = { detect, chatStream, extractMermaidFence, DEFAULT_HOST };
