#!/bin/sh
set -eu
cd /workspace/server
npm run migrate
npm run lint
npm test
npm run seed
npm run seed
node src/index.js &
api_pid=$!
web_pid=''
trap 'kill "$api_pid" ${web_pid:-} 2>/dev/null || true' EXIT INT TERM
cd /workspace/client
npm run lint
npm test
NODE_ENV=production npm run build
npm run preview &
web_pid=$!
node /workspace/scripts/wait.mjs
npm run test:e2e
