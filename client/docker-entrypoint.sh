#!/bin/sh
set -eu
if ! test -f node_modules/.sweety-lock.sha256 || ! sha256sum -c node_modules/.sweety-lock.sha256 >/dev/null 2>&1; then
  npm ci --no-audit --no-fund
  sha256sum package-lock.json > node_modules/.sweety-lock.sha256
fi
exec "$@"
