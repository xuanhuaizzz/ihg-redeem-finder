#!/bin/zsh
set -e
cd "${0:A:h}"
export PATH="$HOME/local/node-lts/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if curl --noproxy '*' -fsS http://127.0.0.1:4173/ 2>/dev/null | grep -q 洲游日历; then
  open http://127.0.0.1:4173/
  exit 0
fi
[[ -d node_modules ]] || npm ci
npm run build
echo '请保持此窗口开启。同一可信局域网内的手机可访问下方第二个地址。按 Ctrl+C 停止。'
(sleep 1 && open http://127.0.0.1:4173/) &
exec node server.js --lan
