const path = require('node:path');
const fs = require('node:fs');
const puppeteer = require('puppeteer');

const VALID_FORMATS = ['svg', 'png', 'png-hd', 'png-4k', 'pdf'];
const VALID_THEMES = ['dark', 'light'];

const THEME_CONFIG = {
  dark: {
    mermaidTheme: 'dark',
    background: '#1e1e1e',
  },
  light: {
    mermaidTheme: 'default',
    background: '#ffffff',
  },
};

function getMermaidBundlePath() {
  return path.join(__dirname, '..', 'node_modules', 'mermaid', 'dist', 'mermaid.min.js');
}

function buildExportHtml(code, mermaidScript, themeConfig) {
  // SVG stays transparent (consumers usually want no background); raster/PDF get solid bg applied later.
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { margin: 0; padding: 20px; background: transparent; display: flex; align-items: flex-start; justify-content: flex-start; }
    #diagram { display: inline-block; }
  </style>
</head>
<body>
  <div id="diagram"></div>
  <script>${mermaidScript}<\/script>
  <script>
    async function render() {
      mermaid.initialize({
        startOnLoad: false,
        theme: ${JSON.stringify(themeConfig.mermaidTheme)},
        securityLevel: 'strict',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        flowchart: { useMaxWidth: false, htmlLabels: true },
        sequence: { useMaxWidth: false },
        gantt: { useMaxWidth: false },
        class: { useMaxWidth: false },
        state: { useMaxWidth: false },
        er: { useMaxWidth: false },
        pie: { useMaxWidth: false },
        mindmap: { useMaxWidth: false },
      });
      try {
        var result = await mermaid.render('export-diagram', ${JSON.stringify(code)});
        var parser = new DOMParser();
        var doc = parser.parseFromString(result.svg, 'image/svg+xml');
        var svgNode = doc.documentElement;
        document.getElementById('diagram').appendChild(document.adoptNode(svgNode));
        window.__RENDER_COMPLETE__ = true;
      } catch (err) {
        window.__RENDER_ERROR__ = err.message;
      }
    }
    render();
  <\/script>
</body>
</html>`;
}

async function launchBrowser() {
  return puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });
}

async function renderDiagram({ code, format, theme = 'dark', browser }) {
  if (!VALID_FORMATS.includes(format)) {
    throw new Error(`Invalid format "${format}". Must be one of: ${VALID_FORMATS.join(', ')}`);
  }
  if (!VALID_THEMES.includes(theme)) {
    throw new Error(`Invalid theme "${theme}". Must be one of: ${VALID_THEMES.join(', ')}`);
  }
  const themeConfig = THEME_CONFIG[theme];

  const ownsBrowser = !browser;
  const b = browser || (await launchBrowser());
  let page = null;

  try {
    const mermaidScript = fs.readFileSync(getMermaidBundlePath(), 'utf-8');
    const exportHtml = buildExportHtml(code, mermaidScript, themeConfig);

    page = await b.newPage();
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    await page.setContent(exportHtml, { waitUntil: 'networkidle0' });
    await page.waitForFunction(
      '(window.__RENDER_COMPLETE__ === true || window.__RENDER_ERROR__)',
      { timeout: 15000 }
    );

    const renderError = await page.evaluate(() => window.__RENDER_ERROR__);
    if (renderError) throw new Error(`Mermaid render error: ${renderError}`);

    const dimensions = await page.evaluate(() => {
      const svg = document.querySelector('#diagram svg');
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      return { width: Math.ceil(rect.width), height: Math.ceil(rect.height) };
    });
    if (!dimensions) throw new Error('Failed to get diagram dimensions');

    if (format === 'svg') {
      const svgContent = await page.evaluate(() => {
        const svg = document.querySelector('#diagram svg');
        return svg ? svg.outerHTML : null;
      });
      if (!svgContent) throw new Error('Failed to extract SVG');
      return { buffer: Buffer.from(svgContent, 'utf-8'), extension: 'svg' };
    }

    if (format === 'png' || format === 'png-hd' || format === 'png-4k') {
      const scaleFactor = format === 'png-4k' ? 2 : 1;
      const padding = 40;

      // Apply theme background to the page so the screenshot captures it.
      await page.evaluate((bg) => {
        document.body.style.background = bg;
      }, themeConfig.background);

      await page.setViewport({
        width: dimensions.width + padding * 2,
        height: dimensions.height + padding * 2,
        deviceScaleFactor: scaleFactor,
      });
      await new Promise((r) => setTimeout(r, 100));
      const diagramElement = await page.$('#diagram');
      const pngBuffer = await diagramElement.screenshot({ type: 'png', omitBackground: false });
      return { buffer: pngBuffer, extension: 'png' };
    }

    if (format === 'pdf') {
      const padding = 40;
      const pdfWidth = dimensions.width + padding * 2;
      const pdfHeight = dimensions.height + padding * 2;

      await page.evaluate((bg) => {
        document.body.style.background = bg;
      }, themeConfig.background);

      await page.setViewport({ width: pdfWidth, height: pdfHeight, deviceScaleFactor: 2 });
      const pdfBuffer = await page.pdf({
        width: pdfWidth + 'px',
        height: pdfHeight + 'px',
        printBackground: true,
        margin: { top: '0', right: '0', bottom: '0', left: '0' },
      });
      return { buffer: pdfBuffer, extension: 'pdf' };
    }

    throw new Error(`Unhandled format: ${format}`);
  } finally {
    if (page) await page.close().catch(() => {});
    if (ownsBrowser) await b.close().catch(() => {});
  }
}

module.exports = { renderDiagram, launchBrowser, VALID_FORMATS, VALID_THEMES };
