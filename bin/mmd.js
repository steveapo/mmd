#!/usr/bin/env node
/* eslint-disable no-console */
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const { spawn } = require('node:child_process');
const { program } = require('commander');
const pc = require('picocolors');
const p = require('@clack/prompts');
const { renderDiagram, launchBrowser, VALID_FORMATS, VALID_THEMES } = require('../src/renderer');
const { detect: detectOllama } = require('../src/ollama');
const { runChat, pickModel } = require('../src/chat-ui');

const pkg = require('../package.json');

const DEFAULT_INPUT_DIR = path.resolve(process.cwd(), 'input');
const DEFAULT_OUTPUT_DIR = path.resolve(process.cwd(), 'output');
const MERMAID_EXTS = new Set(['.mmd', '.mermaid', '.md', '.markdown']);

const BANNER = [
  '',
  pc.magenta('  ███╗   ███╗███╗   ███╗██████╗ '),
  pc.magenta('  ████╗ ████║████╗ ████║██╔══██╗'),
  pc.magenta('  ██╔████╔██║██╔████╔██║██║  ██║'),
  pc.magenta('  ██║╚██╔╝██║██║╚██╔╝██║██║  ██║'),
  pc.magenta('  ██║ ╚═╝ ██║██║ ╚═╝ ██║██████╔╝'),
  pc.magenta('  ╚═╝     ╚═╝╚═╝     ╚═╝╚═════╝ '),
  pc.dim(`        Mermaid CLI v${pkg.version}  —  diagrams from your terminal`),
  '',
].join('\n');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function listMermaidFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && MERMAID_EXTS.has(path.extname(d.name).toLowerCase()))
    .map((d) => path.join(dir, d.name))
    .sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
}

function extractMermaidCode(raw, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.md' || ext === '.markdown') {
    const match = raw.match(/```mermaid\s*\n([\s\S]*?)\n```/);
    if (match) return match[1].trim();
    throw new Error(`No \`\`\`mermaid block found in ${path.basename(filePath)}`);
  }
  return raw.trim();
}

const EXT_FOR_FORMAT = { svg: 'svg', pdf: 'pdf', png: 'png', 'png-hd': 'png', 'png-4k': 'png' };
const QUALIFIER_FOR_FORMAT = { 'png-hd': '-hd', 'png-4k': '-4k' };

function outputFilename(inputPath, format) {
  const base = path.basename(inputPath, path.extname(inputPath));
  const ext = EXT_FOR_FORMAT[format];
  const qualifier = QUALIFIER_FOR_FORMAT[format] || '';
  return `${base}${qualifier}.${ext}`;
}

async function renderOne({ inputPath, format, theme, outputDir, browser }) {
  const raw = await fsp.readFile(inputPath, 'utf-8');
  const code = extractMermaidCode(raw, inputPath);
  const { buffer } = await renderDiagram({ code, format, theme, browser });
  ensureDir(outputDir);
  const outName = outputFilename(inputPath, format);
  const outPath = path.join(outputDir, outName);
  await fsp.writeFile(outPath, buffer);
  return outPath;
}

async function runBatch({ files, format, theme, outputDir, quiet }) {
  const s = quiet ? null : p.spinner();
  const results = { ok: [], failed: [] };
  let browser = null;

  try {
    if (s) s.start(pc.cyan(`Launching headless browser...`));
    browser = await launchBrowser();

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const label = pc.dim(`[${i + 1}/${files.length}]`);
      const name = pc.bold(path.basename(file));
      if (s) s.message(`${label} Rendering ${name}`);
      try {
        const outPath = await renderOne({ inputPath: file, format, theme, outputDir, browser });
        results.ok.push({ input: file, output: outPath });
      } catch (err) {
        results.failed.push({ input: file, error: err.message });
      }
    }

    if (s) s.stop(pc.green('Done.'));
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  return results;
}

function printResults(results, outputDir) {
  console.log();
  if (results.ok.length) {
    console.log(pc.green(pc.bold(`  ✓ ${results.ok.length} file${results.ok.length === 1 ? '' : 's'} rendered`)));
    for (const r of results.ok) {
      console.log(`    ${pc.dim('→')} ${pc.cyan(path.relative(process.cwd(), r.output))}`);
    }
  }
  if (results.failed.length) {
    console.log(pc.red(pc.bold(`  ✗ ${results.failed.length} failed`)));
    for (const f of results.failed) {
      console.log(`    ${pc.dim('→')} ${pc.yellow(path.basename(f.input))}: ${pc.red(f.error)}`);
    }
  }
  console.log();
  console.log(pc.dim(`  Output directory: ${path.relative(process.cwd(), outputDir) || outputDir}`));
  console.log();
}

function findServerScript() {
  // When installed globally via npm, server.js sits next to the bin/ folder (one level up from this file).
  return path.resolve(__dirname, '..', 'server.js');
}

function launchWebEditor() {
  const serverPath = findServerScript();
  if (!fs.existsSync(serverPath)) {
    console.error(pc.red(`Web editor entry not found at ${serverPath}`));
    process.exit(1);
  }

  console.log();
  console.log(pc.cyan(pc.bold('  Starting web editor...')));
  console.log(pc.dim(`  ${serverPath}`));
  console.log(pc.dim('  Your browser will open automatically. Press Ctrl+C to stop.'));
  console.log();

  const child = spawn(process.execPath, [serverPath], {
    stdio: 'inherit',
    env: process.env,
  });

  const forward = (sig) => child.kill(sig);
  process.on('SIGINT', forward);
  process.on('SIGTERM', forward);

  child.on('exit', (code) => process.exit(code ?? 0));
}

function clearScreen() {
  // ANSI: clear screen + move cursor to home. Falls back harmlessly on terminals without ANSI.
  process.stdout.write('\x1b[2J\x1b[3J\x1b[H');
}

async function pickFilesInteractively(inputDir) {
  const files = listMermaidFiles(inputDir);
  if (files.length === 0) {
    p.note(
      `No ${pc.cyan('.mmd')} / ${pc.cyan('.mermaid')} files found in:\n  ${pc.yellow(inputDir)}\n\nAdd files to that folder and try again.`,
      pc.red('Input folder is empty')
    );
    return { status: 'empty' };
  }

  const mode = await p.select({
    message: 'Single or bulk?',
    options: [
      { value: 'single', label: 'Render a single file', hint: `${files.length} file${files.length === 1 ? '' : 's'} available` },
      { value: 'bulk', label: 'Render all files (bulk)', hint: 'process every file in input/' },
    ],
  });
  if (p.isCancel(mode)) return { status: 'cancelled' };

  if (mode === 'bulk') return { status: 'ok', selected: files };

  const picked = await p.select({
    message: 'Pick an input file',
    options: files.map((f) => ({
      value: f,
      label: path.basename(f),
      hint: path.relative(process.cwd(), f),
    })),
  });
  if (p.isCancel(picked)) return { status: 'cancelled' };
  return { status: 'ok', selected: [picked] };
}

async function runConvertFlow({ inputDir, outputDir, preselected }) {
  ensureDir(inputDir);
  ensureDir(outputDir);

  let selected;
  if (preselected && preselected.length > 0) {
    selected = preselected;
  } else {
    const picked = await pickFilesInteractively(inputDir);
    if (picked.status !== 'ok') return { status: picked.status };
    selected = picked.selected;
  }

  const format = await p.select({
    message: 'Choose output format',
    options: [
      { value: 'svg', label: 'SVG', hint: 'vector, scalable, editable' },
      { value: 'png', label: 'PNG', hint: 'standard raster' },
      { value: 'png-hd', label: 'PNG (HD)', hint: 'higher-density raster' },
      { value: 'png-4k', label: 'PNG (4K)', hint: '2× device pixel ratio' },
      { value: 'pdf', label: 'PDF', hint: 'print-ready document' },
    ],
  });
  if (p.isCancel(format)) return { status: 'cancelled' };

  const theme = await p.select({
    message: 'Choose theme',
    options: [
      { value: 'dark', label: 'Dark', hint: 'dark diagram, charcoal background' },
      { value: 'light', label: 'Light', hint: 'light diagram, white background' },
    ],
  });
  if (p.isCancel(theme)) return { status: 'cancelled' };

  const confirmed = await p.confirm({
    message: `Render ${pc.bold(selected.length)} file${selected.length === 1 ? '' : 's'} as ${pc.bold(format.toUpperCase())} (${pc.bold(theme)}) into ${pc.cyan(path.relative(process.cwd(), outputDir) || outputDir)}?`,
    initialValue: true,
  });
  if (p.isCancel(confirmed) || !confirmed) return { status: 'cancelled' };

  const results = await runBatch({ files: selected, format, theme, outputDir });
  printResults(results, outputDir);
  return { status: 'done', results };
}

async function runAiFlow({ inputDir, outputDir, ollamaInfo }) {
  if (!ollamaInfo.available) {
    p.note(
      `${ollamaInfo.error}\n\nInstall Ollama from ${pc.cyan('https://ollama.com')} and pull a model:\n  ${pc.cyan('ollama pull llama3.2')}`,
      pc.yellow('Ollama not detected')
    );
    return;
  }

  const model = await pickModel(ollamaInfo.models);
  if (!model) return;

  await runChat({
    host: ollamaInfo.host,
    model,
    inputDir,
    onDiagramSaved: async (filePath) => {
      // runConvertFlow already calls printResults() internally — do not call it again here.
      await runConvertFlow({ inputDir, outputDir, preselected: [filePath] });
    },
  });
}

function buildTopMenuOptions(ollamaInfo) {
  const options = [
    { value: 'convert', label: 'Convert diagrams', hint: 'render .mmd files to SVG / PNG / PDF' },
    { value: 'web', label: 'Open web editor', hint: 'live-preview editor at http://localhost:3000' },
  ];
  if (ollamaInfo.available) {
    options.push({
      value: 'ai',
      label: '✨ Generate with AI',
      hint: `${ollamaInfo.models.length} local model${ollamaInfo.models.length === 1 ? '' : 's'} via Ollama`,
    });
  }
  options.push({ value: 'quit', label: 'Quit', hint: 'exit' });
  return options;
}

async function askBackToMenu(successMessage) {
  const again = await p.confirm({
    message: 'Back to main menu?',
    initialValue: true,
  });
  if (p.isCancel(again) || !again) {
    p.outro(successMessage || pc.dim('Goodbye.'));
    return false;
  }
  clearScreen();
  console.log(BANNER);
  return true;
}

async function handleConvertBranch({ inputDir, outputDir }) {
  const result = await runConvertFlow({ inputDir, outputDir });
  if (result.status === 'cancelled') {
    p.outro(pc.dim('Cancelled.'));
    return false;
  }
  const success =
    result.status === 'done' && result.results.failed.length === 0
      ? pc.green('All done. ✨')
      : pc.dim('Goodbye.');
  const again = await p.confirm({
    message: 'Would you like to convert any more?',
    initialValue: true,
  });
  if (p.isCancel(again) || !again) {
    p.outro(success);
    return false;
  }
  clearScreen();
  console.log(BANNER);
  return true;
}

async function interactive({ inputDir, outputDir }) {
  // Detect Ollama once on entry so the top menu can gate the AI option.
  const ollamaInfo = await detectOllama();

  clearScreen();
  console.log(BANNER);

  while (true) {
    p.intro(pc.bgMagenta(pc.black(' mmd interactive ')));

    const topChoice = await p.select({
      message: 'What do you want to do?',
      options: buildTopMenuOptions(ollamaInfo),
    });

    if (p.isCancel(topChoice) || topChoice === 'quit') {
      p.outro(pc.dim('Goodbye.'));
      return;
    }
    if (topChoice === 'web') {
      p.outro(pc.cyan('Launching web editor...'));
      launchWebEditor();
      return;
    }
    if (topChoice === 'ai') {
      await runAiFlow({ inputDir, outputDir, ollamaInfo });
      if (!(await askBackToMenu())) return;
      continue;
    }
    // 'convert' branch
    if (!(await handleConvertBranch({ inputDir, outputDir }))) return;
  }
}

async function nonInteractive(opts) {
  const inputDir = path.resolve(opts.inputDir || DEFAULT_INPUT_DIR);
  const outputDir = path.resolve(opts.outputDir || DEFAULT_OUTPUT_DIR);
  const format = opts.format;
  const theme = opts.theme || 'dark';

  if (!VALID_FORMATS.includes(format)) {
    console.error(pc.red(`Error: invalid format "${format}". Valid: ${VALID_FORMATS.join(', ')}`));
    process.exit(1);
  }
  if (!VALID_THEMES.includes(theme)) {
    console.error(pc.red(`Error: invalid theme "${theme}". Valid: ${VALID_THEMES.join(', ')}`));
    process.exit(1);
  }

  let files;
  if (opts.bulk) {
    ensureDir(inputDir);
    files = listMermaidFiles(inputDir);
    if (files.length === 0) {
      console.error(pc.red(`No mermaid files found in ${inputDir}`));
      process.exit(1);
    }
  } else if (opts.input) {
    const inputPath = path.resolve(opts.input);
    if (!fs.existsSync(inputPath)) {
      console.error(pc.red(`Input file not found: ${inputPath}`));
      process.exit(1);
    }
    files = [inputPath];
  } else {
    console.error(pc.red('Error: provide --input <file> or --bulk'));
    process.exit(1);
  }

  const results = await runBatch({ files, format, theme, outputDir, quiet: opts.quiet });
  if (!opts.quiet) printResults(results, outputDir);
  if (results.failed.length > 0) process.exit(1);
}

program
  .name('mmd')
  .description('Mermaid diagram CLI — convert .mmd files to SVG, PNG, or PDF')
  .version(pkg.version)
  .option('-i, --input <file>', 'input mermaid file (single-file mode)')
  .option('-b, --bulk', 'process every file in the input folder')
  .option('-f, --format <format>', `output format: ${VALID_FORMATS.join(' | ')}`)
  .option('-t, --theme <theme>', `theme: ${VALID_THEMES.join(' | ')} (default: dark)`)
  .option('-w, --web', 'launch the live-preview web editor instead of converting')
  .option('--input-dir <dir>', 'input folder (default: ./input)')
  .option('--output-dir <dir>', 'output folder (default: ./output)')
  .option('-q, --quiet', 'suppress progress output')
  .action(async (opts) => {
    try {
      if (opts.web) {
        launchWebEditor();
        return;
      }
      const isNonInteractive = opts.input || opts.bulk || opts.format;
      if (isNonInteractive) {
        if (!opts.format) {
          console.error(pc.red('Error: --format is required when using --input or --bulk'));
          process.exit(1);
        }
        await nonInteractive(opts);
      } else {
        await interactive({
          inputDir: DEFAULT_INPUT_DIR,
          outputDir: DEFAULT_OUTPUT_DIR,
        });
      }
    } catch (err) {
      console.error(pc.red(`\nUnexpected error: ${err.message}`));
      process.exit(1);
    }
  });

program.parseAsync(process.argv);
