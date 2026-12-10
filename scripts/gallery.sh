#!/bin/sh
set -eu
if [ "${NODE_ENV:-}" != test ] || [ "${PGDATABASE:-}" != sweety_test ]; then
  echo 'Gallery capture requires the isolated Compose test environment.' >&2
  exit 1
fi
cd /workspace/server
npm run migrate
npm run seed
node src/index.js &
api_pid=$!
web_pid=''
trap 'kill "$api_pid" ${web_pid:-} 2>/dev/null || true' EXIT INT TERM
cd /workspace/client
npm run lint
NODE_ENV=production npm run build
npm run preview &
web_pid=$!
node /workspace/scripts/wait.mjs
npm run test:e2e -- z-gallery.spec.js
