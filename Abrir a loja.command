#!/bin/zsh
set -e
cd -- "${0:A:h}"
if ! command -v node >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh"
  nvm use 22 >/dev/null
fi
if ! command -v node >/dev/null; then
  printf 'Instale o Node.js 22.13 ou mais recente para abrir a loja.\n'
  read
  exit 1
fi
url='http://127.0.0.1:4173'
if curl -fsS "$url/api/catalog" >/dev/null 2>&1; then
  open "$url"
  exit
fi
node --disable-warning=ExperimentalWarning server.mjs &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT
for attempt in {1..40}; do
  if curl -fsS "$url/api/catalog" >/dev/null 2>&1; then
    open "$url"
    wait "$server_pid"
    exit
  fi
  kill -0 "$server_pid" 2>/dev/null || break
  sleep .2
done
printf 'A loja não iniciou. Confira a mensagem acima.\n'
read
exit 1
