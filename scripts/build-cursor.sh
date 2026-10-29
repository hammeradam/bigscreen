#!/bin/sh
# Build locally only. The SDK uses default development certificates, not a retail-TV profile.
set -eu
cd "$(dirname "$0")/.."
CURSOR_DOTNET="${CURSOR_DOTNET:-$PWD/.local/dotnet6/dotnet}"
if [ ! -x "$CURSOR_DOTNET" ]; then
  echo 'Set CURSOR_DOTNET to a .NET 6 SDK with Samsung Tizen workload 9.0.104.' >&2
  exit 1
fi
"$CURSOR_DOTNET" run --project native/tests/Cursor.Tests.csproj
"$CURSOR_DOTNET" build native/CineSphere.Cursor/CineSphere.Cursor.csproj -c Release
mkdir -p artifacts
cp native/CineSphere.Cursor/bin/Release/net6.0-tizen8.0/org.cinesphere.cursor-0.1.0.tpk artifacts/CineSphere-Cursor-0.1.0-dev.tpk
printf '%s\n' 'Built artifacts/CineSphere-Cursor-0.1.0-dev.tpk (default development signature; re-sign for your TV). No TV was contacted.'
