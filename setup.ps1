# mmd — setup script for Windows PowerShell
$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "  mmd setup" -ForegroundColor Cyan
Write-Host "  ─────────────────────────────────────────" -ForegroundColor DarkGray
Write-Host ""

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "✗ Node.js not found." -ForegroundColor Red
    Write-Host "  Install Node 18+ from https://nodejs.org and re-run." -ForegroundColor Cyan
    exit 1
}

$nodeMajor = [int](node -p "process.versions.node.split('.')[0]")
if ($nodeMajor -lt 18) {
    Write-Host "✗ Node.js 18+ required (found $(node -v))." -ForegroundColor Red
    exit 1
}

Write-Host "  ✓ Node $(node -v)" -ForegroundColor Green

Write-Host "  → Installing dependencies (this downloads Chromium, ~170MB)..." -ForegroundColor Cyan
npm install --loglevel=error

Write-Host "  → Building editor bundle..." -ForegroundColor Cyan
npm run build | Out-Null

New-Item -ItemType Directory -Force -Path input | Out-Null
New-Item -ItemType Directory -Force -Path output | Out-Null

Write-Host "  → Linking mmd command globally..." -ForegroundColor Cyan
try {
    npm link | Out-Null
    Write-Host "  ✓ mmd is now available on your PATH" -ForegroundColor Green
} catch {
    Write-Host "  (global link skipped — you can still run node .\bin\mmd.js or npx mmd)" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "  Setup complete." -ForegroundColor Green
Write-Host ""
Write-Host "  Next steps:"
Write-Host "    1. Drop .mmd files into .\input"
Write-Host "    2. Run: mmd                 (interactive menu)"
Write-Host "       or:  mmd --bulk -f svg   (one-shot batch render)"
Write-Host "       or:  mmd --web           (launch live-preview web editor)"
Write-Host ""
