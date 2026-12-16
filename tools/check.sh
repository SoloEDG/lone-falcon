#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v dotnet >/dev/null && [[ -x "$HOME/.dotnet/dotnet" ]]; then
    export PATH="$HOME/.dotnet:$PATH"
fi
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
dotnet restore qa/dotnet --locked-mode
dotnet test qa/dotnet --no-restore
node --test --test-reporter=spec qa/*.test.mjs
