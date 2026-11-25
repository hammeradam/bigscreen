#!/bin/sh
# Shared build-only functions; wrappers own signing and device operations.
read_package_identity() {
MANIFEST=native/CineSphere.Direct/tizen-manifest.xml
PACKAGE_ID=$(sed -n 's/.* package="\([^"]*\)" version=.*/\1/p' "$MANIFEST" | head -n 1)
VERSION=$(sed -n 's/.* package="[^"]*" version="\([^"]*\)".*/\1/p' "$MANIFEST" | head -n 1)
[ -n "$PACKAGE_ID" ] && [ -n "$VERSION" ] || {
  echo "error: could not read the package id and version from $MANIFEST" >&2
  exit 1
}

}
resolve_native_sdk() {
DOTNET=${DIRECT_DOTNET:-}
if [ -z "$DOTNET" ]; then
  if [ -x "$PWD/.local/dotnet6/dotnet" ]; then
    DOTNET=$PWD/.local/dotnet6/dotnet
  else
    DOTNET=$(command -v dotnet || true)
  fi
fi
[ -n "$DOTNET" ] || die "set DIRECT_DOTNET to a .NET 6 SDK with the Samsung Tizen workload 9.0.104"
"$DOTNET" --version >/dev/null 2>&1 || die "not a usable .NET SDK: $DOTNET"
}
build_native_package() {
step "Building the TV web app"
npm run build

step "Building the phone remote"
npm run build:phone

step "Packaging web assets into the native app"
mkdir -p native/CineSphere.Direct/res/app
find native/CineSphere.Direct/res/app -type f -delete
cp -R dist/. native/CineSphere.Direct/res/app/
mkdir -p native/CineSphere.Direct/res/phone
find native/CineSphere.Direct/res/phone -type f -delete
cp -R dist-phone/. native/CineSphere.Direct/res/phone/

if [ "$DO_TESTS" = 1 ]; then
  step "Running native integration checks"
  DOTNET_BIN="$DOTNET" npm run test:native
fi

step "Building the Tizen package"
"$DOTNET" build native/CineSphere.Direct/CineSphere.Direct.csproj -c Release
DLL=native/CineSphere.Direct/bin/Release/net6.0-tizen8.0/CineSphere.Direct.dll
[ -f "$DLL" ] || die "expected native assembly not found: $DLL"
mkdir -p artifacts

step "Recording the build identity"
node scripts/release.mjs manifest \
  --root "$PWD" \
  --native "$PWD/$DLL" \
  --out "$PWD/native/CineSphere.Direct/res/app/build-manifest.json" >/dev/null

step "Repackaging with the build identity"
"$DOTNET" build native/CineSphere.Direct/CineSphere.Direct.csproj -c Release --no-incremental
TPK="native/CineSphere.Direct/bin/Release/net6.0-tizen8.0/$PACKAGE_ID-$VERSION.tpk"
[ -f "$TPK" ] || die "expected Tizen package not found: $TPK"
if command -v unzip >/dev/null 2>&1; then
  unzip -l "$TPK" | grep -q "build-manifest.json" || die "the package is missing build-manifest.json"
fi
ARTIFACT=artifacts/CineSphere-Direct-$VERSION-dev.tpk
cp "$TPK" "$ARTIFACT"
}
