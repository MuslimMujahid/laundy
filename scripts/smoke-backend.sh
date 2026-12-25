#!/usr/bin/env bash
# Checks that a running production backend can create a shop, let its owner
# choose a password and sign in, and read them back from its database. It leaves
# that shop behind, so don't run it against real data.
#   scripts/smoke-backend.sh [base-url] [frontend-url] [container]
set -euo pipefail

base="${1:-http://localhost:5000}"
origin="${2:-http://localhost:3000}"
container="${3:-backend}"
email="smoke-$(date +%s)-$RANDOM@example.com"
password="$RANDOM-smoke-password"
cookies="$(mktemp)"
trap 'rm -f "$cookies"' EXIT

request() {
  curl --fail-with-body --silent --show-error --max-time 10 \
    --cookie "$cookies" --cookie-jar "$cookies" \
    --header "Origin: $origin" --header "Content-Type: application/json" "$@"
}

request --retry 15 --retry-delay 1 --retry-all-errors "$base/" >/dev/null
echo "ok started"

link="$(docker exec "$container" node dist/src/commands/create-shop.js \
  --provider Smoke --shop Smoke --time-zone Asia/Jakarta --mode web \
  --owner-name Smoke --owner-email "$email")"
token="$(sed -n 's/.*#token=//p' <<<"$link")"
echo "ok created a shop"

request "$base/api/auth/reset-password" \
  --data "{\"token\":\"$token\",\"newPassword\":\"$password\"}" >/dev/null
echo "ok chose a password"

request "$base/api/auth/sign-in/email" \
  --data "{\"email\":\"$email\",\"password\":\"$password\"}" >/dev/null
echo "ok signed in"

user="$(request "$base/users/me")"

if [[ "$user" != *"\"email\":\"$email\""* ]]; then
  echo "/users/me did not return the owner: $user" >&2
  exit 1
fi

echo "ok read the user back"
