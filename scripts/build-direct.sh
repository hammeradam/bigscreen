#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
DIRECT_DOTNET="${DIRECT_DOTNET:-$PWD/.local/dotnet6/dotnet}"
if [ ! -x "$DIRECT_DOTNET" ]; then
  echo 'Set DIRECT_DOTNET to a .NET 6 SDK with Samsung Tizen workload 9.0.104.' >&2
  exit 1
fi
npm run build
mkdir -p native/CineSphere.Direct/res/app
# Clear only this generated build directory so old assets are not packaged.
find native/CineSphere.Direct/res/app -type f -delete
cp -R dist/. native/CineSphere.Direct/res/app/
"$DIRECT_DOTNET" run --project native/direct-tests/Direct.Tests.csproj
"$DIRECT_DOTNET" build native/CineSphere.Direct/CineSphere.Direct.csproj -c Release
mkdir -p artifacts
cp native/CineSphere.Direct/bin/Release/net6.0-tizen8.0/org.cinesphere.direct-0.1.0.tpk artifacts/CineSphere-Direct-0.1.0-dev.tpk
printf '%s\n' 'Built artifacts/CineSphere-Direct-0.1.0-dev.tpk (default development signature; re-sign for the selected TV). No TV contacted.'
