#!/usr/bin/env bash
# One-time dev setup for macOS (Apple Silicon or Intel).
# Installs only what's missing, then restores project dependencies.
#   ./scripts/setup-mac.sh
set -euo pipefail

cd "$(dirname "$0")/.."

say()  { printf '\n\033[1;34m==>\033[0m %s\n' "$*"; }
ok()   { printf '    \033[32m✓\033[0m %s\n' "$*"; }
have() { command -v "$1" >/dev/null 2>&1; }

# --- Xcode Command Line Tools (provides git) -------------------------------
say "Xcode Command Line Tools"
if xcode-select -p >/dev/null 2>&1; then
  ok "installed"
else
  xcode-select --install || true
  echo "    Finish the installer dialog, then re-run this script."
  exit 1
fi

# --- Homebrew ---------------------------------------------------------------
say "Homebrew"
if ! have brew; then
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  if [ -x /opt/homebrew/bin/brew ]; then eval "$(/opt/homebrew/bin/brew shellenv)"; fi
  if [ -x /usr/local/bin/brew ]; then eval "$(/usr/local/bin/brew shellenv)"; fi
fi
ok "$(brew --version | head -1)"

# --- .NET 10 SDK ------------------------------------------------------------
say ".NET 10 SDK"
if have dotnet && dotnet --list-sdks | grep -q '^10\.'; then
  ok "$(dotnet --list-sdks | grep '^10\.' | tail -1)"
else
  # Not 'brew install --cask dotnet-sdk': that installs the newest major version, and
  # global.json pins 10.0.x. Microsoft's script installs 10 side by side with any other SDK.
  # --skip-non-versioned-files keeps an existing 'dotnet' executable: overwriting it in
  # place makes macOS kill it on launch ("zsh: killed") until it is replaced as a new file.
  skip=""
  [ -x /usr/local/share/dotnet/dotnet ] && skip="--skip-non-versioned-files"
  curl -sSL https://dot.net/v1/dotnet-install.sh \
    | sudo bash -s -- --channel 10.0 --install-dir /usr/local/share/dotnet $skip
  have dotnet || sudo ln -sf /usr/local/share/dotnet/dotnet /usr/local/bin/dotnet
  ok "installed (open a new terminal if 'dotnet' isn't found)"
fi

# --- Node.js 22+ ------------------------------------------------------------
say "Node.js (22.12+ required by Angular)"
node_ok=false
if have node; then
  major=$(node -p 'process.versions.node.split(".")[0]')
  minor=$(node -p 'process.versions.node.split(".")[1]')
  if [ "$major" -gt 22 ] || { [ "$major" -eq 22 ] && [ "$minor" -ge 12 ]; }; then node_ok=true; fi
fi
if $node_ok; then
  ok "node $(node -v)"
else
  brew install node@22
  brew link --overwrite --force node@22
  ok "node $(node -v)"
fi

# --- Docker (for the local Postgres + pgvector) -----------------------------
say "Docker"
if have docker; then
  ok "$(docker --version)"
else
  brew install --cask docker
  echo "    Open Docker.app once to finish setup, then re-run this script."
fi

# --- Project dependencies ---------------------------------------------------
say "Project dependencies"
[ -f .env ] || { cp .env.example .env; ok "created .env from .env.example"; }
if have dotnet; then dotnet restore OpenGarage.slnx >/dev/null && ok "dotnet restore"; fi
if have npm; then (cd web && npm ci --silent) && ok "npm ci (web)"; fi

say "Done. Next:"
cat <<'EOF'
    docker compose up -d                         # Postgres + pgvector on :5432
    dotnet run --project src/OpenGarage.Api      # API on http://localhost:5064
    cd web && npm start                          # web on http://localhost:4200
EOF
