#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
DIRECT_DOTNET="${DIRECT_DOTNET:-$PWD/.local/dotnet6/dotnet}"
if [ ! -x "$DIRECT_DOTNET" ]; then
  echo 'Set DIRECT_DOTNET to a .NET 6 SDK with Samsung Tizen workload 9.0.104.' >&2
  exit 1
fi
npm run build
npm run build:phone
mkdir -p native/CineSphere.Direct/res/app
# Clear only these generated build directories so old assets are not packaged.
find native/CineSphere.Direct/res/app -type f -delete
cp -R dist/. native/CineSphere.Direct/res/app/
mkdir -p native/CineSphere.Direct/res/phone
find native/CineSphere.Direct/res/phone -type f -delete
cp -R dist-phone/. native/CineSphere.Direct/res/phone/
"$DIRECT_DOTNET" run --project native/direct-tests/Direct.Tests.csproj
"$DIRECT_DOTNET" build native/CineSphere.Direct/CineSphere.Direct.csproj -c Release
DLL=native/CineSphere.Direct/bin/Release/net6.0-tizen8.0/CineSphere.Direct.dll
[ -f "$DLL" ] || { echo "Expected native assembly not found: $DLL" >&2; exit 1; }
node scripts/release.mjs manifest \
  --root "$PWD" \
  --native "$PWD/$DLL" \
  --out "$PWD/native/CineSphere.Direct/res/app/build-manifest.json" >/dev/null
"$DIRECT_DOTNET" build native/CineSphere.Direct/CineSphere.Direct.csproj -c Release --no-incremental
TPK=native/CineSphere.Direct/bin/Release/net6.0-tizen8.0/org.cinesphere.direct-0.1.0.tpk
if command -v unzip >/dev/null 2>&1; then
  unzip -l "$TPK" | grep -q "build-manifest.json" || { echo "The package is missing build-manifest.json" >&2; exit 1; }
fi
mkdir -p artifacts
cp "$TPK" artifacts/CineSphere-Direct-0.1.0-dev.tpk
printf '%s\n' 'Built artifacts/CineSphere-Direct-0.1.0-dev.tpk (default development signature; re-sign for the selected TV). No TV contacted.'
