#!/usr/bin/env bash
# mmd — setup script for macOS and Linux
set -euo pipefail

BOLD=$(tput bold 2>/dev/null || echo "")
DIM=$(tput dim 2>/dev/null || echo "")
GREEN=$(tput setaf 2 2>/dev/null || echo "")
CYAN=$(tput setaf 6 2>/dev/null || echo "")
RED=$(tput setaf 1 2>/dev/null || echo "")
RESET=$(tput sgr0 2>/dev/null || echo "")

printf "\n${BOLD}${CYAN}  mmd setup${RESET}\n"
printf "${DIM}  ─────────────────────────────────────────${RESET}\n\n"

if ! command -v node >/dev/null 2>&1; then
  printf "${RED}✗ Node.js not found.${RESET}\n"
  printf "  Install Node 18+ from ${CYAN}https://nodejs.org${RESET} and re-run.\n\n"
  exit 1
fi

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 18 ]; then
  printf "${RED}✗ Node.js 18+ required (found $(node -v)).${RESET}\n\n"
  exit 1
fi

printf "  ${GREEN}✓${RESET} Node $(node -v)\n"

printf "  ${CYAN}→${RESET} Installing dependencies (this downloads Chromium, ~170MB)...\n"
npm install --loglevel=error

printf "  ${CYAN}→${RESET} Building editor bundle...\n"
npm run build >/dev/null

mkdir -p input output

printf "  ${CYAN}→${RESET} Linking ${BOLD}mmd${RESET} command globally...\n"
if npm link >/dev/null 2>&1; then
  printf "  ${GREEN}✓${RESET} mmd is now available on your PATH\n"
else
  printf "  ${DIM}(global link skipped — you can still run ./bin/mmd.js or npx mmd)${RESET}\n"
fi

printf "\n${GREEN}${BOLD}  Setup complete.${RESET}\n\n"
printf "${BOLD}  Next steps:${RESET}\n"
printf "    ${CYAN}1.${RESET} Drop ${BOLD}.mmd${RESET} files into ${BOLD}./input${RESET}\n"
printf "    ${CYAN}2.${RESET} Run ${BOLD}mmd${RESET}  ${DIM}(interactive menu — convert or open web editor)${RESET}\n"
printf "       ${BOLD}mmd --bulk -f svg${RESET}  ${DIM}(one-shot batch render)${RESET}\n"
printf "       ${BOLD}mmd --web${RESET}  ${DIM}(launch live-preview web editor)${RESET}\n\n"
