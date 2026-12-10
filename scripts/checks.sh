#!/bin/sh
# Every check CI runs, as one script, so a laptop runs exactly what GitHub Actions runs.
#   scripts/checks.sh <check> [<check>...]      scripts/checks.sh all
#
#   tests        bun test                              typecheck    tsc
#   migrations   the schema matches its migrations     site         builds the site, starts the bot, fetches its pages
#   audit        known-vulnerable dependencies         secrets      gitleaks over the whole git history
#   workflows    actionlint + zizmor                   shell        shellcheck
#   sast         semgrep                               dockerfile   hadolint
#   image        builds the image and starts it the way production runs it (needs GITHUB_PACKAGES_TOKEN, see README)
#   image-scan   grype on the built image (high and up with a fix fail)
#   alerts       promtool on observability/alerts.yml
#
# The scanners run from their publishers' images, pinned by digest: nothing is installed, and a new release can't change
# what CI runs until the digest here changes. They get the repo read-only and, where they don't need it, no network.
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"

GITLEAKS=ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f
ACTIONLINT=rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667
ZIZMOR=ghcr.io/zizmorcore/zizmor:1.33.1@sha256:ecd3ffe6158de1322e05a044ed43749bee12b1dccb7e1a7859bc6ac4b2a1c516
SEMGREP=semgrep/semgrep:1.188.0@sha256:6b9720fe4840fd9469f9189ce61a8cfa5ff6200c786e7ef5a822c3ec58f880c8
HADOLINT=hadolint/hadolint:v2.15.1@sha256:32dac94127fd60b7b7e3fbfc65e1383b9b5e25c9bfd7b8536de7a539fe68a12d
PROMETHEUS=prom/prometheus:v3.16.0@sha256:e04987641b57704f408e31f6373ba4138ecf27cb4a165d24aabb6c38fddd0f06
GRYPE=anchore/grype:v0.122.1@sha256:661583704a253c0448ed63998b5ea2cd9d5a76ee71eedc4aed439b8ce3e93a1c
# The bot is named once, in package.json ("joysticktv-bot-<slug>"); scripts/new-bot.sh sets it.
NAME=$(sed -n 's/^  "name": "\(.*\)",$/\1/p' package.json)
IMAGE=$NAME:ci

# Runs a scanner image with the repo mounted read-only at its own path (so paths in reports match).
scan() {
  net=$1
  shift
  common=$(cd "$(git rev-parse --git-common-dir)" && pwd)
  docker run --rm --quiet --network "$net" -v "$ROOT:$ROOT:ro" -v "$common:$common:ro" -w "$ROOT" \
    -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e "GIT_CONFIG_VALUE_0=*" "$@"
}

wait_for() {
  i=0
  while [ "$i" -lt 40 ]; do
    if curl -fsS -o /dev/null "$1" 2>/dev/null; then return 0; fi
    i=$((i + 1))
    sleep 0.25
  done
  return 1
}

check_tests() { bun test; }

check_typecheck() { bun run typecheck; }

# A schema change without its migration would only show up as a crash when the bot next starts.
check_migrations() {
  bun run db:generate >/dev/null
  changed=$(git diff --name-only -- drizzle; git ls-files --others --exclude-standard -- drizzle)
  if [ -n "$changed" ]; then
    echo "the schema and its migrations disagree (run db:generate and commit the result):" >&2
    echo "$changed" >&2
    return 1
  fi
}

# Builds the site, starts the bot on it with a throwaway database, and fetches every page and the overlay's API.
check_site() {
  bun run build >/dev/null
  work=$(mktemp -d)
  PORT=38431 HOST=127.0.0.1 PUBLIC_URL=http://127.0.0.1:38431 DB_PATH="$work/site.sqlite" bun run src/index.ts >"$work/bot.log" 2>&1 &
  bot=$!
  failed=0
  if wait_for http://127.0.0.1:38431/health; then
    for path in / /terms/ /privacy/ /installed/ /control/ /overlay/ "/api/board?channel=nobody"; do
      code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:38431$path")
      if [ "$code" = 200 ]; then echo "ok    $path"; else echo "FAIL  $path ($code)" >&2; failed=1; fi
    done
    code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:38431/no-such-page)
    if [ "$code" = 404 ]; then echo "ok    a page that doesn't exist (404)"; else echo "FAIL  a missing page answered $code" >&2; failed=1; fi
  else
    cat "$work/bot.log" >&2
    echo "the bot did not start" >&2
    failed=1
  fi
  kill "$bot" 2>/dev/null && wait "$bot" 2>/dev/null || true
  rm -rf "$work"
  return $failed
}

check_audit() { bun audit --audit-level=high; }

check_secrets() { scan none "$GITLEAKS" git --redact --no-banner "$ROOT"; }

check_workflows() {
  scan none "$ACTIONLINT" -color
  scan none "$ZIZMOR" --offline --min-severity low .github
}

check_shell() {
  # shellcheck disable=SC2046
  shellcheck -S warning $(git ls-files '*.sh')
}

# Rule packs come from Semgrep's registry (hence the network); nothing about the repo is sent (--metrics=off).
check_sast() {
  scan bridge "$SEMGREP" semgrep scan --metrics=off --error --quiet \
    --config p/typescript --config p/javascript --config p/security-audit \
    --exclude node_modules --exclude dist .
}

check_dockerfile() { scan none "$HADOLINT" hadolint --failure-threshold warning Dockerfile; }

check_alerts() { scan none --entrypoint promtool "$PROMETHEUS" check rules observability/alerts.yml; }

# Builds the image and starts it the way production will run it (not root, read-only filesystem, no capabilities),
# then waits for /health and the front page. The SDK comes from GitHub Packages, so the build needs a token that can
# read packages: GITHUB_PACKAGES_TOKEN, handed to the build as a secret (it is not written into any layer of the image).
check_image() {
  : "${GITHUB_PACKAGES_TOKEN:?set GITHUB_PACKAGES_TOKEN to a token that can read packages (see README)}"
  docker build --quiet --secret id=packages_token,env=GITHUB_PACKAGES_TOKEN --build-arg "GIT_COMMIT=$(git rev-parse --short HEAD 2>/dev/null || echo unknown)" -t "$IMAGE" . >/dev/null
  name=$NAME-ci-smoke
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker run -d --quiet --name "$name" --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
    -e DB_PATH=/data/smoke.sqlite "$IMAGE" >/dev/null
  ok=0
  i=0
  while [ "$i" -lt 20 ]; do
    if docker exec "$name" bun -e "Promise.all([fetch('http://localhost:3000/health').then(r=>r.json()).then(j=>j.ok===true),fetch('http://localhost:3000/').then(r=>r.status===200)]).then(a=>process.exit(a.every(Boolean)?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
      ok=1
      break
    fi
    i=$((i + 1))
    sleep 1
  done
  user=$(docker inspect -f '{{.Config.User}}' "$name" 2>/dev/null || echo "")
  if [ "$ok" = 1 ] && [ -n "$user" ] && [ "$user" != 0 ] && [ "$user" != root ]; then
    echo "ok    image starts and answers (uid $user, $(docker image inspect -f '{{.Size}}' "$IMAGE" | awk '{printf "%d MB", $1/1000000}'))"
    docker rm -f "$name" >/dev/null 2>&1 || true
  else
    echo "FAIL  image (healthy=$ok uid=$user)" >&2
    docker logs --tail 20 "$name" >&2 || true
    docker rm -f "$name" >/dev/null 2>&1 || true
    return 1
  fi
}

check_image_scan() {
  docker run --rm --quiet -v /var/run/docker.sock:/var/run/docker.sock:ro "$GRYPE" "docker:$IMAGE" --fail-on high --only-fixed
}

[ $# -gt 0 ] || { sed -n '2,12p' "$0" >&2; exit 2; }
[ "$1" = all ] && set -- tests typecheck migrations site audit secrets workflows shell alerts sast dockerfile image image-scan
for check in "$@"; do
  echo "==== $check"
  case "$check" in
    tests) check_tests ;;
    typecheck) check_typecheck ;;
    migrations) check_migrations ;;
    site) check_site ;;
    audit) check_audit ;;
    secrets) check_secrets ;;
    workflows) check_workflows ;;
    shell) check_shell ;;
    sast) check_sast ;;
    dockerfile) check_dockerfile ;;
    alerts) check_alerts ;;
    image) check_image ;;
    image-scan) check_image_scan ;;
    *) echo "unknown check: $check" >&2; exit 2 ;;
  esac
done
