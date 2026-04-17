const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const isWatch = process.argv.includes('--watch');
const distDir = path.join(__dirname, 'dist');

// Ensure dist directory exists
if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

// Copy index.html to dist
fs.copyFileSync(
  path.join(__dirname, 'src', 'index.html'),
  path.join(distDir, 'index.html')
);

// Copy Monaco pre-built files to dist/vs
function copyMonacoPrebuilt() {
  const monacoMin = path.join(__dirname, 'node_modules', 'monaco-editor', 'min', 'vs');
  const destVs = path.join(distDir, 'vs');
  fs.cpSync(monacoMin, destVs, { recursive: true });
}

async function build() {
  copyMonacoPrebuilt();

  // Build main app bundle — monaco-editor is external (loaded via AMD loader in HTML)
  const ctx = await esbuild.context({
    entryPoints: [path.join(__dirname, 'src', 'app.js')],
    bundle: true,
    format: 'iife',
    globalName: 'App',
    outfile: path.join(distDir, 'bundle.js'),
    external: ['monaco-editor'],
    loader: {
      '.css': 'css',
      '.ttf': 'file',
      '.woff': 'file',
      '.woff2': 'file',
    },
    logLevel: 'info',
    define: {
      'process.env.NODE_ENV': '"production"',
    },
  });

  if (isWatch) {
    await ctx.watch();
    console.log('Watching for changes...');
  } else {
    await ctx.rebuild();
    await ctx.dispose();
  }
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
