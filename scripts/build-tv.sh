#!/bin/sh
# Build CineSphere Direct end to end: TV web app, phone remote, native Tizen
# package, signing, then install over the existing app on the TV, launch it and
# check startup health. Requires tizen and sdb on PATH plus the bigscreen
# profile; see README.md.
set -eu
cd "$(dirname "$0")/.."

MANIFEST=native/CineSphere.Direct/tizen-manifest.xml
PACKAGE_ID=$(sed -n 's/.* package="\([^"]*\)" version=.*/\1/p' "$MANIFEST" | head -n 1)
VERSION=$(sed -n 's/.* package="[^"]*" version="\([^"]*\)".*/\1/p' "$MANIFEST" | head -n 1)
[ -n "$PACKAGE_ID" ] && [ -n "$VERSION" ] || {
  echo "error: could not read the package id and version from $MANIFEST" >&2
  exit 1
}

PROFILE=bigscreen
DEVICE=
CONNECT=
DO_TESTS=1
DO_SIGN=1
DO_DEPLOY=1
FORWARDED=0
LOCAL_PORT=19376

usage() {
  cat <<'USAGE'
Build CineSphere Direct: TV web app, phone remote, native Tizen package and
signing, then (by default) install over the existing app, launch it and check
startup health.

Usage: npm run build:tv [-- options]
       sh scripts/build-tv.sh [options]

Options:
  --no-tests        Skip the native integration checks.
  --no-sign         Build the unsigned development package only.
  --no-deploy       Build and sign only; do not contact a TV.
  --profile NAME    Signing profile (default: bigscreen).
  --device TARGET   TV serial (IP:port) or name from `sdb devices`.
  --connect ADDR    Run `sdb connect ADDR` before looking for the TV.
  -h, --help        Show this help.

Environment:
  DIRECT_DOTNET     .NET 6 SDK with the Samsung Tizen workload
                    (default: .local/dotnet6/dotnet).
  TIZEN_CLI         Tizen CLI (default: tizen).
  SDB_CLI           SDB CLI (default: sdb).
USAGE
}

step() { printf '\n==> %s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }

cleanup() {
  if [ "$FORWARDED" = 1 ]; then
    "$SDB" -s "$SERIAL" forward --remove "tcp:$LOCAL_PORT" >/dev/null 2>&1 || true
  fi
}

while [ $# -gt 0 ]; do
  case "$1" in
    --no-tests) DO_TESTS=0 ;;
    --no-sign)
      DO_SIGN=0
      DO_DEPLOY=0
      ;;
    --no-deploy) DO_DEPLOY=0 ;;
    --profile)
      [ $# -ge 2 ] || die "--profile needs a value"
      PROFILE=$2
      shift
      ;;
    --device)
      [ $# -ge 2 ] || die "--device needs a value"
      DEVICE=$2
      shift
      ;;
    --connect)
      [ $# -ge 2 ] || die "--connect needs a value"
      CONNECT=$2
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *) die "unknown option: $1 (try --help)" ;;
  esac
  shift
done

step "Checking tools"
command -v npm >/dev/null 2>&1 || die "npm is not on PATH"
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
TIZEN=${TIZEN_CLI:-tizen}
SDB=${SDB_CLI:-sdb}
if [ "$DO_SIGN" = 1 ] || [ "$DO_DEPLOY" = 1 ]; then
  command -v "$TIZEN" >/dev/null 2>&1 || [ -x "$TIZEN" ] || die "tizen is not on PATH (set TIZEN_CLI to its full path)"
fi
if [ "$DO_DEPLOY" = 1 ]; then
  command -v "$SDB" >/dev/null 2>&1 || [ -x "$SDB" ] || die "sdb is not on PATH (set SDB_CLI to its full path)"
fi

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
SIGNED=$ARTIFACT

if [ "$DO_SIGN" = 1 ]; then
  SIGN_DIR=$PWD/artifacts/tv-update
  SIGNED=$SIGN_DIR/CineSphere-Direct-$VERSION-signed.tpk
  mkdir -p "$SIGN_DIR"

  step "Preserving the previous signed package"
  node scripts/release.mjs rollback \
    --signed "$SIGNED" \
    --dir "$PWD/artifacts/rollback" \
    --manifest "$SIGN_DIR/build-manifest.json"

  step "Signing with the $PROFILE profile"
  node scripts/release.mjs sign \
    --tizen "$TIZEN" \
    --artifact "$PWD/$ARTIFACT" \
    --profile "$PROFILE" \
    --out "$SIGN_DIR" \
    --name "$(basename "$SIGNED")"
  [ -f "$SIGNED" ] || die "signing did not produce $SIGNED"
  node scripts/release.mjs check-signed --path "$SIGNED" >/dev/null || die "the signed package did not pass its signature check"
  cp native/CineSphere.Direct/res/app/build-manifest.json "$SIGN_DIR/build-manifest.json"
fi

if [ "$DO_DEPLOY" = 1 ]; then
  step "Looking for the TV"
  [ -z "$CONNECT" ] || "$SDB" connect "$CONNECT" >/dev/null 2>&1 || true
  DEVICES=$("$SDB" devices | awk 'NR > 1 && $2 == "device" { print $1 "\t" ($3 == "" ? $1 : $3) }')
  if [ -n "$DEVICE" ]; then
    TARGET=$(printf '%s\n' "$DEVICES" | awk -F '\t' -v want="$DEVICE" '$1 == want || $2 == want { print $2; exit }')
    [ -n "$TARGET" ] || die "no connected TV matches --device $DEVICE (signed package: $SIGNED)"
  else
    TARGET=$(printf '%s\n' "$DEVICES" | awk -F '\t' 'NF { print $2; exit }')
    [ -n "$TARGET" ] || die "no TV connected; connect it, pass --connect ADDR, or use --no-deploy (signed package: $SIGNED)"
  fi
  SERIAL=$(printf '%s\n' "$DEVICES" | awk -F '\t' -v target="$TARGET" '$2 == target { print $1; exit }')
  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  step "Installing on $TARGET (over the existing app, not uninstalling)"
  if ! node scripts/release.mjs install --tizen "$TIZEN" --signed "$SIGNED" --development "$PWD/$ARTIFACT" --device "$TARGET"; then
    step "Install transport failed; reconnecting to $SERIAL and retrying"
    "$SDB" disconnect "$SERIAL" >/dev/null 2>&1 || true
    "$SDB" connect "$SERIAL" >/dev/null 2>&1 || true
    node scripts/release.mjs install --tizen "$TIZEN" --signed "$SIGNED" --development "$PWD/$ARTIFACT" --device "$TARGET"
  fi

  step "Launching $PACKAGE_ID"
  node scripts/release.mjs run --tizen "$TIZEN" --package "$PACKAGE_ID" --device "$TARGET"

  step "Checking startup health"
  "$SDB" -s "$SERIAL" forward --remove "tcp:$LOCAL_PORT" >/dev/null 2>&1 || true
  "$SDB" -s "$SERIAL" forward "tcp:$LOCAL_PORT" tcp:9376 >/dev/null
  FORWARDED=1
  node --input-type=module -e '
const url = `http://127.0.0.1:${process.argv[1]}/tv/status`;
const deadline = Date.now() + 20000;
let reason = "no response";
while (Date.now() < deadline) {
  try {
    const response = await fetch(url, { headers: { "X-CineSphere-TV": "1" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const health = (await response.json()).health;
    if (health?.active !== true) reason = "TV app is not active";
    else if (typeof health.nativeTickAgeMs !== "number") reason = "native UI tick is missing";
    else if (typeof health.appHeartbeatAgeMs !== "number") reason = "app heartbeat is missing";
    else {
      console.log(JSON.stringify(health, null, 2));
      process.exit(0);
    }
  } catch (error) {
    reason = error.message;
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
console.error(`health check failed: ${reason}`);
process.exit(1);
' "$LOCAL_PORT" || die "the TV did not report healthy startup; check that CineSphere Direct is running"

  step "Verifying the installed build identity"
  node scripts/release.mjs verify \
    --manifest "$PWD/artifacts/tv-update/build-manifest.json" \
    --url "http://127.0.0.1:$LOCAL_PORT" || die "the TV is not serving the build that was just installed"
fi

step "Done"
printf 'Package: %s\n' "$SIGNED"
[ "$DO_SIGN" = 1 ] || printf '%s\n' "Not signed: rerun without --no-sign to sign with $PROFILE."
if [ "$DO_DEPLOY" = 1 ]; then
  printf 'Installed and launched on %s\n' "$TARGET"
elif [ "$DO_SIGN" = 1 ]; then
  printf '%s\n' "No TV contacted. Install with: tizen install -n $SIGNED -t <device>"
else
  printf '%s\n' "No TV contacted. Sign before installing."
fi
