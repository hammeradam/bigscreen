#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
. ./scripts/package-common.sh
step() { printf '\n==> %s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }
DO_TESTS=1
read_package_identity
resolve_native_sdk
build_native_package
printf '%s\n' "Built $ARTIFACT (development signature; re-sign for the selected TV). No TV contacted."
