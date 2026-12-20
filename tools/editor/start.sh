#!/bin/sh
# Starts the site editor. "start.sh" = only on this laptop, "start.sh home" = also from other devices on the home network.
cd "$(dirname "$0")/../.." || exit 1
[ "$1" = home ] && HOST=$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p') || HOST=127.0.0.1
export HOST PORT="${PORT:-8770}"
python3 -I tools/editor/server.py &
P=$!; trap 'kill $P' INT TERM; sleep 1
echo "Editor: http://$HOST:$PORT/?key=$(cat "$HOME/.config/portfolio-editor.key")"
echo "Close: Ctrl+C"
wait $P
