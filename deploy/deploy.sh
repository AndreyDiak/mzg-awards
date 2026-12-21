#!/usr/bin/env bash
set -euo pipefail
umask 077

readonly base=/opt/mzg-awards
readonly project=mzg-awards-prod
release=${1:?Pass release SHA}
port=${2:-8081}
host=${3:?Pass public host}
[[ "$release" =~ ^[a-f0-9]{40}$ ]] || { echo 'Invalid release SHA' >&2; exit 1; }
[[ "$port" =~ ^[0-9]{4,5}$ ]] && ((port >= 1024 && port <= 65535 && port != 3000)) || { echo 'Invalid or reserved port' >&2; exit 1; }
[[ "$host" =~ ^[a-zA-Z0-9.-]+$ ]] || { echo 'Invalid public hostname' >&2; exit 1; }
readonly directory="$base/releases/$release"
readonly envfile="$base/shared/secrets.env"
mkdir -p "$base/shared"
exec 9>"$base/deploy.lock"
flock -n 9 || { echo 'Another awards deployment is running' >&2; exit 1; }

# Refuse to take a listening port owned by any other application.
if [[ -n "$(ss -H -ltn "sport = :$port")" ]]; then
  own=$(docker ps --filter "label=com.docker.compose.project=$project" --filter "publish=$port" --format '{{.ID}}')
  [[ -n "$own" ]] || { echo "Port $port is already used by another application" >&2; exit 1; }
fi

# Persist secrets outside the uploaded sources. Never replace them on deploy.
if [[ ! -e "$envfile" ]]; then
  database_password=$(openssl rand -hex 24)
  root_password=$(openssl rand -hex 24)
  storage_key=$(openssl rand -hex 32)
  temporary=$(mktemp "$base/shared/secrets.XXXXXX")
  trap 'rm -f "${temporary:-}"' EXIT
  cat > "$temporary" <<ENV
POSTGRES_PASSWORD=$database_password
ROOT_PASSWORD=$root_password
PASSWORD_STORAGE_KEY=$storage_key
AWARDS_PORT=$port
APP_ORIGIN=http://$host:$port
SECURE_COOKIES=false
ENV
  mv "$temporary" "$envfile"
fi
[[ -s "$envfile" ]] || { echo 'Production secrets file is empty' >&2; exit 1; }
cd "$directory"
export RELEASE_SHA="$release" AWARDS_PORT="$port"
compose=(docker compose --project-name "$project" --env-file "$envfile" -f compose.production.yml)
"${compose[@]}" config --quiet
"${compose[@]}" build --pull app
"${compose[@]}" up -d --wait --wait-timeout 180
curl --fail --silent --show-error "http://127.0.0.1:$port/api/health"
ln -sfn "$directory" "$base/current"
echo "Deployed awards release $release on port $port"
