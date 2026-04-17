/**
 * Web chat UI for the local Ollama integration.
 *
 * Flow:
 *   1. On init, probe /api/ollama/status. If unavailable, hide chat pane, show badge.
 *   2. If available, populate model dropdown from /api/ollama/models.
 *   3. On user submit, POST to /api/ollama/chat and stream SSE tokens into the log.
 *   4. When response ends, try to extract a ```mermaid fence. If found, offer
 *      "Insert at cursor" and "Replace editor" buttons.
 *
 * The conversation is ephemeral — reloads start fresh.
 */

/** Extract the first ```mermaid ... ``` fenced block. */
function extractMermaidFence(text) {
  if (!text) return null;
  const match = text.match(/```mermaid\s*\n([\s\S]*?)```/);
  return match ? match[1].trim() : null;
}

/**
 * Parse the SSE frames streamed from the server. Calls `onEvent(event, data)`
 * for each complete frame. Uses a buffered split because SSE frames may arrive
 * split across network reads.
 */
async function readSSE(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE frames are delimited by blank lines ("\n\n")
    let sep;
    while ((sep = buffer.indexOf('\n\n')) !== -1) {
      const frame = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      if (!frame.trim()) continue;

      let event = 'message';
      let data = '';
      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      try {
        onEvent(event, data ? JSON.parse(data) : null);
      } catch {
        // malformed frame — ignore and keep reading
      }
    }
  }
}

// --- DOM helpers ------------------------------------------------------------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// --- Chat state -------------------------------------------------------------

const state = {
  available: false,
  model: null,
  messages: [], // {role, content}
  logEl: null,
  inputEl: null,
  sendBtnEl: null,
  modelSelectEl: null,
  contextCheckbox: null,
  contextSizeEl: null,
  editor: null, // Monaco editor reference, set by initChat()
  isStreaming: false,
  userSetContext: false, // whether the user has manually changed the checkbox this session
};

/** Roughly 4 chars/token — good enough for a UI hint. */
function estimateTokens(text) {
  return Math.round((text || '').length / 4);
}

/** Build the per-turn message. If context is on and the editor has content,
 * wrap the user's prompt with the current diagram so the model can iterate on it. */
function buildTurnMessage(userText) {
  const includeContext = state.contextCheckbox?.checked;
  const editorText = state.editor?.getValue().trim() || '';
  if (!includeContext || !editorText) return userText;

  return [
    'The user is working on this Mermaid diagram:',
    '',
    '```mermaid',
    editorText,
    '```',
    '',
    'Their next instruction:',
    userText,
  ].join('\n');
}

/** Refresh checkbox default + size hint. Called on editor changes. */
function refreshContextHint() {
  if (!state.contextCheckbox || !state.editor) return;
  const text = state.editor.getValue().trim();
  const hasContent = text.length > 0;

  // Intent-aware default: ON when editor has content, OFF when empty —
  // but only if the user hasn't manually overridden it this session.
  if (!state.userSetContext) {
    state.contextCheckbox.checked = hasContent;
  }
  state.contextCheckbox.disabled = !hasContent;

  if (!hasContent) {
    state.contextSizeEl.textContent = '(editor is empty)';
    state.contextSizeEl.classList.remove('warn');
    return;
  }

  const tokens = estimateTokens(text);
  const tokenLabel = tokens < 1000 ? String(tokens) : (Math.round(tokens / 100) / 10) + 'k';
  state.contextSizeEl.textContent = `(~${tokenLabel} tokens)`;
  state.contextSizeEl.classList.toggle('warn', tokens > 1500);
}

// --- UI rendering -----------------------------------------------------------

function appendMessage(role, content) {
  const wrapper = el('div', `chat-msg ${role}`);
  const roleLabel = role === 'user' ? 'you ›' : role === 'ai' ? 'ai ›' : role;
  wrapper.appendChild(el('span', 'chat-role', roleLabel));
  const body = el('span', 'chat-body', content);
  wrapper.appendChild(body);
  state.logEl.appendChild(wrapper);
  state.logEl.scrollTop = state.logEl.scrollHeight;
  return { wrapper, body };
}

function appendError(msg) {
  const node = el('div', 'chat-msg error', `error: ${msg}`);
  state.logEl.appendChild(node);
  state.logEl.scrollTop = state.logEl.scrollHeight;
}

function appendThinking() {
  const node = el('div', 'chat-msg ai chat-thinking');
  node.appendChild(el('span', 'chat-role', 'ai ›'));
  node.appendChild(el('span', 'chat-body', 'thinking…'));
  state.logEl.appendChild(node);
  state.logEl.scrollTop = state.logEl.scrollHeight;
  return node;
}

function appendDiagramActions(wrapper, fence) {
  const actions = el('div', 'chat-actions');
  const insertBtn = el('button', 'chat-action-btn', 'Insert at cursor');
  const replaceBtn = el('button', 'chat-action-btn secondary', 'Replace editor');
  insertBtn.addEventListener('click', () => insertIntoEditor(fence, false));
  replaceBtn.addEventListener('click', () => insertIntoEditor(fence, true));
  actions.appendChild(insertBtn);
  actions.appendChild(replaceBtn);
  wrapper.appendChild(actions);
}

function insertIntoEditor(fence, replace) {
  if (!state.editor) return;
  if (replace) {
    state.editor.setValue(fence);
  } else {
    const selection = state.editor.getSelection();
    state.editor.executeEdits('chat-insert', [{ range: selection, text: fence, forceMoveMarkers: true }]);
  }
  state.editor.focus();
}

// --- Streaming a turn -------------------------------------------------------

async function sendTurn(userText) {
  if (state.isStreaming) return;
  if (!state.model) {
    appendError('No model selected.');
    return;
  }
  state.isStreaming = true;
  state.sendBtnEl.disabled = true;

  // Display the raw user text; send the wrapped version (with optional context).
  appendMessage('user', userText);
  const wrapped = buildTurnMessage(userText);
  state.messages.push({ role: 'user', content: wrapped });

  const thinkingNode = appendThinking();
  let aiMessage = null;
  let fullText = '';

  try {
    const resp = await fetch('/api/ollama/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: state.model, messages: state.messages }),
    });
    if (!resp.ok) {
      thinkingNode.remove();
      appendError(`server returned ${resp.status}: ${await resp.text()}`);
      return;
    }

    await readSSE(resp, (event, data) => {
      if (event === 'token') {
        if (!aiMessage) {
          thinkingNode.remove();
          aiMessage = appendMessage('ai', '');
        }
        fullText += data.text;
        aiMessage.body.textContent = fullText;
        state.logEl.scrollTop = state.logEl.scrollHeight;
      } else if (event === 'done') {
        if (!aiMessage) {
          thinkingNode.remove();
          aiMessage = appendMessage('ai', data?.full || '(empty response)');
          fullText = data?.full || '';
        }
        state.messages.push({ role: 'assistant', content: fullText });
        const fence = extractMermaidFence(fullText);
        if (fence) appendDiagramActions(aiMessage.wrapper, fence);
      } else if (event === 'error') {
        thinkingNode.remove();
        appendError(data?.message || 'unknown error');
      }
    });
  } catch (err) {
    thinkingNode.remove();
    appendError(err.message || String(err));
  } finally {
    state.isStreaming = false;
    state.sendBtnEl.disabled = false;
    state.inputEl.focus();
  }
}

// --- Detection + init -------------------------------------------------------

async function fetchStatus() {
  try {
    const r = await fetch('/api/ollama/status');
    return await r.json();
  } catch {
    return { available: false, error: 'could not reach server' };
  }
}

async function fetchModels() {
  try {
    const r = await fetch('/api/ollama/models');
    if (!r.ok) return [];
    const data = await r.json();
    return data.models || [];
  } catch {
    return [];
  }
}

function showOllamaBadge() {
  const badge = document.getElementById('ollama-badge');
  if (!badge) return;
  badge.textContent = 'Ollama not detected — expose Ollama to enable AI chat generation';
  badge.classList.remove('hidden');
}

function revealChatPane() {
  document.getElementById('chat-pane')?.classList.remove('hidden');
  document.getElementById('chat-splitter')?.classList.remove('hidden');
  // Force the editor to recompute its layout now that its container shrank.
  state.editor?.layout();
}

/**
 * Public entry. Wires up the chat pane if Ollama is reachable; otherwise
 * hides the chat UI and shows a header badge explaining why.
 */
export async function initChat(editor) {
  state.editor = editor;

  const status = await fetchStatus();
  state.available = status.available;

  if (!status.available) {
    showOllamaBadge();
    return;
  }

  state.logEl = document.getElementById('chat-log');
  state.inputEl = document.getElementById('chat-input');
  state.sendBtnEl = document.getElementById('chat-send-btn');
  state.modelSelectEl = document.getElementById('chat-model-select');
  state.contextCheckbox = document.getElementById('chat-context-checkbox');
  state.contextSizeEl = document.getElementById('chat-context-size');

  // Flip intent-aware default off once user manually toggles.
  state.contextCheckbox.addEventListener('change', () => {
    state.userSetContext = true;
  });

  // Keep the token-count hint fresh as the editor changes.
  editor.onDidChangeModelContent(() => refreshContextHint());
  refreshContextHint();

  const models = await fetchModels();
  if (models.length === 0) {
    revealChatPane();
    const pick = el('option', '', 'no models — run: ollama pull qwen2.5-coder');
    pick.disabled = true;
    state.modelSelectEl.appendChild(pick);
    state.inputEl.disabled = true;
    state.sendBtnEl.disabled = true;
    return;
  }

  for (const m of models) {
    const label = m.parameter_size ? `${m.name}  (${m.parameter_size})` : m.name;
    const opt = el('option', '', label);
    opt.value = m.name;
    state.modelSelectEl.appendChild(opt);
  }
  state.model = models[0].name;
  state.modelSelectEl.value = state.model;
  state.modelSelectEl.addEventListener('change', () => {
    state.model = state.modelSelectEl.value;
  });

  state.sendBtnEl.addEventListener('click', submit);
  state.inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  });

  revealChatPane();
}

function submit() {
  const text = state.inputEl.value.trim();
  if (!text) return;
  state.inputEl.value = '';
  sendTurn(text);
}
