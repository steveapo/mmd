/* eslint-disable no-console */
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const p = require('@clack/prompts');
const pc = require('picocolors');
const { detect, chatStream, extractMermaidFence } = require('./ollama');

const RULES_PATH = path.resolve(__dirname, '..', 'rules', 'mermaid-system-prompt.md');

/**
 * Classify a model by expected ability to follow strict formatting rules.
 * Heuristic — based on model family and parameter size from `/api/tags`.
 * Returns one of: 'excellent', 'good', 'weak'.
 */
function classifyModel(model) {
  const name = (model.name || '').toLowerCase();
  const paramStr = (model.details?.parameter_size || '').toLowerCase();
  const paramB = Number.parseFloat(paramStr); // "7B" -> 7, "1B" -> 1, NaN otherwise

  // Purpose-built for code / structured output — best for Mermaid.
  if (name.includes('qwen2.5-coder') || name.includes('deepseek-coder') || name.includes('codellama')) {
    return 'excellent';
  }
  // Small models struggle with strict formatting, regardless of family.
  if (!Number.isNaN(paramB) && paramB < 3) return 'weak';
  // Older 7B families (pre-2024) often fail on long system prompts.
  if (name.includes('openhermes') || name.includes('orca-mini') || name.includes('wizardlm')) return 'weak';
  // Modern 3B+ instruct models.
  if (name.includes('llama3') || name.includes('qwen2.5') || name.includes('mistral') ||
      name.includes('gemma2') || name.includes('phi3') || name.includes('phi-3')) {
    return 'good';
  }
  // Everything else — neutral, no strong signal either way.
  return 'good';
}

const QUALITY_HINT = {
  excellent: pc.green('✓ recommended'),
  good: pc.dim('ok'),
  weak: pc.yellow('⚠ may struggle with formatting'),
};

function loadSystemPrompt() {
  try {
    return fs.readFileSync(RULES_PATH, 'utf-8');
  } catch (err) {
    console.warn(pc.yellow(`  (could not load rules file at ${RULES_PATH}: ${err.message} — using inline fallback)`));
    return (
      'You are a Mermaid diagram assistant. Always respond with a single ```mermaid fenced block. Prefer flowchart TD for processes and sequenceDiagram for interactions.'
    );
  }
}

function timestampName() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `chat-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

const COMMANDS = [
  { name: '/help',         description: 'Show this list of commands' },
  { name: '/clear',        description: 'Reset the conversation (keeps rules)' },
  { name: '/rules',        description: 'Show the path to the rules file' },
  { name: '/save <name>',  description: 'Save the last diagram to input/ with a custom name' },
  { name: '/quit',         description: 'Exit the chat (also: /exit)' },
];

function renderCommandHelp() {
  const nameWidth = Math.max(...COMMANDS.map((c) => c.name.length));
  const lines = COMMANDS.map(
    (c) => `  ${pc.cyan(c.name.padEnd(nameWidth))}  ${pc.dim(c.description)}`
  );
  return lines.join('\n');
}

function printBanner(model, host) {
  console.log();
  console.log(pc.magenta(pc.bold('  ✨ Generate with AI')));
  console.log(pc.dim(`  model: ${model}  •  host: ${host}`));
  console.log(pc.dim('  rules: ' + path.relative(process.cwd(), RULES_PATH)));
  console.log(pc.dim('  type ') + pc.cyan('/help') + pc.dim(' for commands, or just describe a diagram'));
  console.log();
}

const ASSISTANT_PREFIX = pc.cyan(pc.bold('  ai › '));
const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

function printUserPrefix() {
  return pc.green(pc.bold('  you › '));
}

/**
 * Start an in-line "thinking" spinner after the assistant prefix.
 * Call stop() to erase the current line and re-emit the prefix so that
 * subsequent stream writes land cleanly. Safe to call stop() multiple times.
 */
function startThinkingSpinner() {
  process.stdout.write(ASSISTANT_PREFIX);
  const start = Date.now();
  let frame = 0;
  let stopped = false;
  const render = () => {
    if (stopped) return;
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    const status = pc.dim(SPINNER_FRAMES[frame] + ' thinking… ' + elapsed + 's');
    // \r moves to column 0, \x1b[K clears to end of line.
    process.stdout.write(`\r\x1b[K${ASSISTANT_PREFIX}${status}`);
    frame = (frame + 1) % SPINNER_FRAMES.length;
  };
  render();
  const interval = setInterval(render, 80);
  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(interval);
    // Erase the spinner line and re-emit just the prefix so streamed tokens
    // start right after "ai › " with no residue.
    process.stdout.write(`\r\x1b[K${ASSISTANT_PREFIX}`);
  };
}

/**
 * Pick a model from the list Ollama returned.
 * Returns null if the user cancels.
 */
async function pickModel(models) {
  if (models.length === 0) {
    p.note(
      `You have Ollama running but no models downloaded.\n\nPull one first, e.g.:\n  ${pc.cyan('ollama pull llama3.2')}\n  ${pc.cyan('ollama pull qwen2.5-coder')}\n  ${pc.cyan('ollama pull mistral')}`,
      pc.yellow('No models available')
    );
    return null;
  }

  // Sort by quality descending (excellent > good > weak), then alphabetically.
  const QUALITY_RANK = { excellent: 0, good: 1, weak: 2 };
  const scored = models.map((m) => ({ model: m, quality: classifyModel(m) }));
  scored.sort((a, b) => {
    const q = QUALITY_RANK[a.quality] - QUALITY_RANK[b.quality];
    return q !== 0 ? q : a.model.name.localeCompare(b.model.name);
  });

  const hasExcellent = scored.some((s) => s.quality === 'excellent');
  if (!hasExcellent) {
    p.note(
      `None of your downloaded models are optimized for strict diagram syntax.\n\n` +
      `For best results, pull one of:\n` +
      `  ${pc.cyan('ollama pull qwen2.5-coder:7b')}  ${pc.dim('# best for Mermaid')}\n` +
      `  ${pc.cyan('ollama pull llama3.2:3b')}        ${pc.dim('# fast + good instruction-following')}\n\n` +
      `You can continue with the models below, but expect inconsistent results.`,
      pc.yellow('Model recommendation')
    );
  }

  const choice = await p.select({
    message: `Pick a model (${models.length} available)`,
    options: scored.map(({ model: m, quality }) => {
      const size = m.details?.parameter_size ? m.details.parameter_size : '';
      const hint = [QUALITY_HINT[quality], size].filter(Boolean).join(' · ');
      return { value: m.name, label: m.name, hint };
    }),
  });
  if (p.isCancel(choice)) return null;
  return choice;
}

async function promptUser() {
  const msg = await p.text({
    message: printUserPrefix().trim(),
    placeholder: 'describe the diagram, or type /help for commands',
    validate: (v) => (v && v.trim().length > 0 ? undefined : 'Please enter a message or command'),
  });
  if (p.isCancel(msg)) return null;
  return msg.trim();
}

/**
 * Stream a single assistant turn; prints tokens live, appends to history.
 * Returns the full response text, or null if the request failed.
 * On failure the caller's user turn is popped so history stays consistent.
 */
async function streamAssistantTurn({ host, model, messages }) {
  const stopSpinner = startThinkingSpinner();
  let firstTokenSeen = false;
  try {
    const full = await chatStream({
      host,
      model,
      messages,
      onToken: (t) => {
        if (!firstTokenSeen) {
          firstTokenSeen = true;
          stopSpinner();
        }
        process.stdout.write(t);
      },
    });
    if (!firstTokenSeen) stopSpinner(); // empty response edge case
    process.stdout.write('\n\n');
    messages.push({ role: 'assistant', content: full });
    return full;
  } catch (err) {
    stopSpinner();
    console.log('\n' + pc.red(`  error: ${err.message}\n`));
    messages.pop(); // remove the user turn we just added
    return null;
  }
}

/**
 * Send one user message and stream the response. Returns the extracted
 * mermaid fence if the model produced one, or null otherwise. A null result
 * is not a failure — the model may be asking a clarifying question or
 * providing an explanation, which is valid chat behavior.
 */
async function sendAndExtract({ host, model, messages, userInput }) {
  messages.push({ role: 'user', content: userInput });
  const response = await streamAssistantTurn({ host, model, messages });
  if (response === null) return null;
  return extractMermaidFence(response);
}

async function handleSaveCommand({ userInput, lastFence, inputDir }) {
  if (!lastFence) {
    console.log(pc.yellow('  nothing to save yet — ask for a diagram first.\n'));
    return null;
  }
  const name = userInput.slice(5).trim() || timestampName();
  const safeName = name.replaceAll(/[^a-z0-9_-]/gi, '-');
  const outPath = path.join(inputDir, `${safeName}.mmd`);
  await fsp.writeFile(outPath, lastFence + '\n');
  console.log(pc.green(`  saved: ${path.relative(process.cwd(), outPath)}\n`));
  return outPath;
}

/** @returns {'quit'|'handled'|'chat'} how the caller should proceed */
async function handleSlashCommand({ userInput, messages, state, inputDir }) {
  if (userInput === '/quit' || userInput === '/exit') return 'quit';

  if (userInput === '/help' || userInput === '/?' || userInput === '/') {
    console.log();
    console.log(pc.bold('  Available commands:'));
    console.log(renderCommandHelp());
    console.log();
    return 'handled';
  }

  if (userInput === '/clear') {
    messages.length = 1; // keep the system message
    console.log(pc.dim('  (conversation cleared)\n'));
    return 'handled';
  }

  if (userInput === '/rules') {
    console.log(pc.dim(`  rules file: ${RULES_PATH}`));
    console.log(pc.dim('  edit that file and restart the chat to reload.\n'));
    return 'handled';
  }

  if (userInput.startsWith('/save')) {
    const saved = await handleSaveCommand({ userInput, lastFence: state.lastFence, inputDir });
    if (saved) state.lastSavedPath = saved;
    return 'handled';
  }

  if (userInput.startsWith('/')) {
    console.log();
    console.log(pc.yellow(`  unknown command: ${pc.bold(userInput)}`));
    console.log(pc.dim('  available commands:'));
    console.log(renderCommandHelp());
    console.log();
    return 'handled';
  }

  return 'chat';
}

async function saveFenceToInput(fence, inputDir) {
  const autoPath = path.join(inputDir, `${timestampName()}.mmd`);
  try {
    await fsp.writeFile(autoPath, fence + '\n');
    console.log(pc.dim(`  ↳ saved diagram: ${path.relative(process.cwd(), autoPath)}`));
    return autoPath;
  } catch (err) {
    console.log(pc.yellow(`  (could not auto-save: ${err.message})`));
    return null;
  }
}

/** @returns {'quit'|'continue'} */
async function offerRender({ autoPath, onDiagramSaved }) {
  const next = await p.select({
    message: 'Render this diagram now?',
    options: [
      { value: 'render', label: 'Yes, render it', hint: 'jump to format/theme prompts' },
      { value: 'continue', label: 'No, keep chatting' },
      { value: 'quit', label: 'Exit chat' },
    ],
  });
  if (p.isCancel(next) || next === 'quit') return 'quit';
  if (next === 'render' && onDiagramSaved && autoPath) await onDiagramSaved(autoPath);
  return 'continue';
}

/**
 * Handle the output side of a successful chat turn that produced a fence.
 * @returns {'continue'|'quit'}
 */
async function handleGeneratedFence({ fence, state, inputDir, onDiagramSaved }) {
  state.lastFence = fence;
  const autoPath = await saveFenceToInput(fence, inputDir);
  if (autoPath) state.lastSavedPath = autoPath;
  return offerRender({ autoPath, onDiagramSaved });
}

/**
 * Main chat loop. Returns when the user quits.
 * @returns {Promise<{lastFence?: string, lastSavedPath?: string}>}
 */
async function runChat({ host, model, inputDir, onDiagramSaved }) {
  const systemPrompt = loadSystemPrompt();
  const messages = [{ role: 'system', content: systemPrompt }];
  const state = { lastFence: null, lastSavedPath: null };

  printBanner(model, host);

  while (true) {
    const userInput = await promptUser();
    if (userInput === null) break;

    const cmdResult = await handleSlashCommand({ userInput, messages, state, inputDir });
    if (cmdResult === 'quit') break;
    if (cmdResult === 'handled') continue;

    const fence = await sendAndExtract({ host, model, messages, userInput });
    if (!fence) {
      // No fence is a normal outcome: the model may be asking a clarifying
      // question or discussing the design. Just continue the chat.
      console.log();
      continue;
    }

    const decision = await handleGeneratedFence({ fence, state, inputDir, onDiagramSaved });
    if (decision === 'quit') break;
    console.log();
  }

  return { lastFence: state.lastFence, lastSavedPath: state.lastSavedPath };
}

module.exports = { runChat, pickModel, detect, RULES_PATH, classifyModel };
