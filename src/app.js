import './styles.css';
import { initEditor, getEditor } from './editor.js';
import { initPreview } from './preview.js';
import { initExport } from './export.js';
import { initTemplates } from './templates.js';
import { initAutocomplete } from './autocomplete.js';
import { initAutocorrect } from './autocorrect.js';
import { initTheme } from './theme.js';
import { initChat } from './chat.js';

async function init() {
  // Initialize theme first so Mermaid picks up the right config before any render.
  initTheme();

  // Initialize Monaco editor
  const editor = initEditor(document.getElementById('editor-pane'));

  // Initialize autocomplete & autocorrect
  initAutocomplete();
  initAutocorrect(editor);

  // Initialize live preview
  initPreview(editor);

  // Initialize export system
  initExport(editor);

  // Initialize template picker
  initTemplates(editor);

  // Setup main (vertical) splitter between left column and preview
  initSplitter();

  // Setup horizontal splitter inside the left column (between chat and editor)
  initChatSplitter();

  // Setup dropdown toggles
  initDropdowns();

  // Keyboard shortcuts
  initShortcuts(editor);

  // Kick off chat pane — runs async; shows pane or header badge depending on Ollama status.
  initChat(editor);
}

function initSplitter() {
  const splitter = document.getElementById('splitter');
  const leftColumn = document.getElementById('left-column');
  const main = document.getElementById('main');
  let isDragging = false;

  splitter.addEventListener('mousedown', (e) => {
    isDragging = true;
    splitter.classList.add('dragging');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const mainRect = main.getBoundingClientRect();
    const newWidth = e.clientX - mainRect.left;
    const minWidth = 240;
    const maxWidth = mainRect.width - 200 - 6; // 6 = splitter width
    const clampedWidth = Math.max(minWidth, Math.min(maxWidth, newWidth));
    leftColumn.style.flex = 'none';
    leftColumn.style.width = clampedWidth + 'px';
    // Trigger Monaco resize
    const editor = getEditor();
    if (editor) editor.layout();
  });

  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    splitter.classList.remove('dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  });
}

function initChatSplitter() {
  const splitter = document.getElementById('chat-splitter');
  const chatPane = document.getElementById('chat-pane');
  const leftColumn = document.getElementById('left-column');
  if (!splitter || !chatPane || !leftColumn) return;
  let isDragging = false;

  splitter.addEventListener('mousedown', (e) => {
    // Only drag if chat pane is actually visible.
    if (chatPane.classList.contains('hidden')) return;
    isDragging = true;
    splitter.classList.add('dragging');
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const colRect = leftColumn.getBoundingClientRect();
    const newHeight = e.clientY - colRect.top;
    const minHeight = 120;
    const maxHeight = colRect.height - 120 - 6; // reserve space for editor
    const clampedHeight = Math.max(minHeight, Math.min(maxHeight, newHeight));
    chatPane.style.flex = 'none';
    chatPane.style.height = clampedHeight + 'px';
    const editor = getEditor();
    if (editor) editor.layout();
  });

  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    splitter.classList.remove('dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  });
}

function initDropdowns() {
  document.addEventListener('click', (e) => {
    // Close all dropdowns when clicking outside
    document.querySelectorAll('.dropdown-menu.open').forEach((menu) => {
      if (!menu.parentElement.contains(e.target)) {
        menu.classList.remove('open');
      }
    });
  });

  // Toggle dropdown on button click
  document.querySelectorAll('.dropdown-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const menu = btn.nextElementSibling;
      const isOpen = menu.classList.contains('open');
      // Close all other dropdowns
      document.querySelectorAll('.dropdown-menu.open').forEach((m) => m.classList.remove('open'));
      if (!isOpen) {
        menu.classList.add('open');
      }
    });
  });
}

function initShortcuts(editor) {
  document.addEventListener('keydown', (e) => {
    // Ctrl+S / Cmd+S — prevent browser save
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
    }
  });
}

// Handle window resize
window.addEventListener('resize', () => {
  const editor = getEditor();
  if (editor) editor.layout();
});

init();
