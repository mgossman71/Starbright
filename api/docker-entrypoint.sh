#!/bin/sh
# Starbright notes service entrypoint.
# The ./data folder is mounted from the host, and its owner depends on who
# cloned the repo (often root on a server). Start as root only long enough to
# give the unprivileged "node" user ownership of the notes folder and file,
# then drop privileges and run the service as "node".
set -e
DATA_DIR="${DATA_DIR:-/data}"

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  chown node:node "$DATA_DIR"
  if [ -e "$DATA_DIR/notes.jsonl" ]; then chown node:node "$DATA_DIR/notes.jsonl"; fi
  exec su-exec node "$@"
fi

exec "$@"
