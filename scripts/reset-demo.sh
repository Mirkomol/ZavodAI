#!/usr/bin/env bash
# Mahalliy namuna bazani noldan tiklaydi. Hamma ma'lumot öchadi, shuning uchun tasdiq söraydi.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" != "--yes" ]]; then
  read -r -p "Mahalliy bazadagi HAMMA ma'lumot öchadi. Davom etish uchun 'ha' deb yozing: " answer
  [[ "$answer" == "ha" ]] || exit 1
fi
docker compose exec -T db psql -qU zavod -v ON_ERROR_STOP=1 \
  -c "set client_min_messages = warning; drop schema public cascade; create schema public; drop schema if exists drizzle cascade; drop schema if exists pgboss cascade" >/dev/null
pnpm() { corepack pnpm "$@"; }
pnpm db:migrate
pnpm db:seed
