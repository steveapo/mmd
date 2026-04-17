import { detectDiagramTypeFromCode } from './preview.js';
import { getTheme } from './theme.js';

let isExporting = false;

export function initExport(editor) {
  const exportMenu = document.getElementById('export-menu');

  exportMenu.addEventListener('click', async (e) => {
    const btn = e.target.closest('.dropdown-item');
    if (!btn) return;

    const format = btn.dataset.format;
    if (!format || isExporting) return;

    // Close dropdown
    exportMenu.classList.remove('open');

    await doExport(editor, format);
  });
}

async function doExport(editor, format) {
  isExporting = true;
  const exportBtn = document.getElementById('export-btn');
  const originalText = exportBtn.textContent;
  exportBtn.textContent = 'Exporting...';
  exportBtn.disabled = true;

  try {
    const code = editor.getValue().trim();
    if (!code) {
      showToast('Nothing to export — editor is empty', 'error');
      return;
    }

    const response = await fetch('/api/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, format, theme: getTheme() }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(errText || `Export failed (${response.status})`);
    }

    // Determine filename
    const diagramType = detectDiagramTypeFromCode(code) || 'diagram';
    const timestamp = new Date().toISOString().slice(0, 10);
    const ext = format.startsWith('png') ? 'png' : format;
    const quality = format === 'png-4k' ? '-4k' : format === 'png-hd' ? '-hd' : '';
    const filename = `mermaid-${diagramType}${quality}-${timestamp}.${ext}`;

    // Trigger download
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`Exported ${filename}`, 'success');
  } catch (err) {
    showToast(`Export failed: ${err.message}`, 'error');
  } finally {
    isExporting = false;
    exportBtn.textContent = originalText;
    exportBtn.disabled = false;
  }
}

function showToast(message, type) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = type || '';
  toast.classList.remove('hidden');

  setTimeout(() => {
    toast.classList.add('hidden');
  }, 3000);
}
