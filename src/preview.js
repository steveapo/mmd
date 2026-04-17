import mermaid from 'mermaid';
import { onThemeChange, getTheme } from './theme.js';

let lastValidSvg = '';
let renderCounter = 0;
let debounceTimer = null;
let panState = { x: 0, y: 0, startX: 0, startY: 0, isPanning: false };
let zoomLevel = 1;
const ZOOM_STEP = 0.1;
const ZOOM_MIN = 0.1;
const ZOOM_MAX = 5;

// Note: mermaid.initialize is called from theme.js during initTheme().

export function getMermaidConfig() {
  return {
    theme: getTheme() === 'light' ? 'default' : 'dark',
    securityLevel: 'strict',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  };
}

/**
 * Safely insert SVG string into a container using DOM parsing.
 * The SVG comes from Mermaid.js's own render() method, which already
 * sanitizes output when securityLevel is 'strict'.
 */
function setSvgContent(container, svgString) {
  // Clear existing content safely
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }

  if (!svgString) return;

  // Parse the SVG string into a DOM node
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const svgElement = doc.documentElement;

  // Check for parse errors
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    const fallback = document.createElement('div');
    fallback.textContent = 'Failed to parse SVG output';
    container.appendChild(fallback);
    return;
  }

  // Adopt the SVG node into the current document and append
  container.appendChild(document.adoptNode(svgElement));
}

export function initPreview(editor) {
  const container = document.getElementById('preview-container');
  const content = document.getElementById('preview-content');
  const errorOverlay = document.getElementById('error-overlay');
  const errorMessage = document.getElementById('error-message');
  const statusValid = document.getElementById('status-valid');
  const statusType = document.getElementById('status-type');
  const statusLines = document.getElementById('status-lines');
  const statusZoom = document.getElementById('status-zoom');
  const statusBar = document.getElementById('status-bar');
  const fitBtn = document.getElementById('fit-btn');
  const zoomLabel = document.getElementById('zoom-label');

  // Render on editor content change (debounced)
  editor.onDidChangeModelContent(() => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => renderDiagram(), 300);
  });

  // Re-render when the user toggles the theme so the preview matches exports.
  onThemeChange(() => { renderDiagram(); });

  async function renderDiagram() {
    const code = editor.getValue().trim();
    if (!code) {
      setSvgContent(content, '');
      updateStatus(true, '\u2014', editor.getModel().getLineCount());
      return;
    }

    try {
      renderCounter++;
      const id = `mermaid-preview-${renderCounter}`;
      const { svg } = await mermaid.render(id, code);
      setSvgContent(content, svg);
      lastValidSvg = svg;

      errorOverlay.classList.add('hidden');
      const diagramType = detectDiagramType(code);
      updateStatus(true, diagramType, editor.getModel().getLineCount());
    } catch (err) {
      // Keep last valid diagram visible, show error overlay
      errorMessage.textContent = cleanErrorMessage(err.message || String(err));
      errorOverlay.classList.remove('hidden');
      updateStatus(false, detectDiagramType(code), editor.getModel().getLineCount());

      // Clean up any leftover error elements mermaid might inject
      const errDiv = document.getElementById('d' + `mermaid-preview-${renderCounter}`);
      if (errDiv) errDiv.remove();
    }
  }

  function updateStatus(isValid, diagramType, lineCount) {
    statusValid.textContent = isValid ? '\u2713 Valid' : '\u2717 Error';
    statusBar.classList.toggle('error', !isValid);
    statusType.textContent = `Type: ${diagramType}`;
    statusLines.textContent = `Lines: ${lineCount}`;
    statusZoom.textContent = `Zoom: ${Math.round(zoomLevel * 100)}%`;
    zoomLabel.textContent = `${Math.round(zoomLevel * 100)}%`;
  }

  function applyTransform() {
    content.style.transform = `translate(${panState.x}px, ${panState.y}px) scale(${zoomLevel})`;
    statusZoom.textContent = `Zoom: ${Math.round(zoomLevel * 100)}%`;
    zoomLabel.textContent = `${Math.round(zoomLevel * 100)}%`;
  }

  // Pan handling
  container.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    panState.isPanning = true;
    panState.startX = e.clientX - panState.x;
    panState.startY = e.clientY - panState.y;
    container.classList.add('grabbing');
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!panState.isPanning) return;
    panState.x = e.clientX - panState.startX;
    panState.y = e.clientY - panState.startY;
    applyTransform();
  });

  document.addEventListener('mouseup', () => {
    if (panState.isPanning) {
      panState.isPanning = false;
      container.classList.remove('grabbing');
    }
  });

  // Zoom handling
  container.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
    zoomLevel = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoomLevel + delta));
    applyTransform();
  }, { passive: false });

  // Fit to view
  fitBtn.addEventListener('click', () => {
    const svg = content.querySelector('svg');
    if (!svg) return;

    const containerRect = container.getBoundingClientRect();
    const svgRect = svg.getBoundingClientRect();
    const scaleX = (containerRect.width - 40) / (svgRect.width / zoomLevel);
    const scaleY = (containerRect.height - 40) / (svgRect.height / zoomLevel);
    zoomLevel = Math.min(scaleX, scaleY, 2); // Cap at 200%
    panState.x = 0;
    panState.y = 0;
    applyTransform();
  });

  // Initial render
  renderDiagram();
}

function detectDiagramType(code) {
  const firstLine = code.split('\n').find((l) => l.trim() && !l.trim().startsWith('%%'));
  if (!firstLine) return '\u2014';

  const trimmed = firstLine.trim();
  const types = {
    'flowchart': 'flowchart',
    'graph': 'flowchart',
    'sequenceDiagram': 'sequence',
    'classDiagram': 'class',
    'stateDiagram': 'state',
    'erDiagram': 'er',
    'gantt': 'gantt',
    'pie': 'pie',
    'mindmap': 'mindmap',
    'timeline': 'timeline',
    'gitGraph': 'gitGraph',
    'journey': 'journey',
    'quadrantChart': 'quadrant',
    'requirementDiagram': 'requirement',
    'sankey': 'sankey',
    'xychart-beta': 'xychart',
    'block-beta': 'block',
  };

  for (const [prefix, name] of Object.entries(types)) {
    if (trimmed.startsWith(prefix)) return name;
  }
  return '\u2014';
}

export function detectDiagramTypeFromCode(code) {
  return detectDiagramType(code);
}

function cleanErrorMessage(msg) {
  return msg
    .replace(/^Error: /, '')
    .replace(/Syntax error in text[\s\S]*?mermaid version [\d.]+/, '')
    .trim()
    .split('\n')
    .slice(0, 3)
    .join('\n');
}
