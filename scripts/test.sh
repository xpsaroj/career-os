#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
project="careeros-check-$(date +%s)-$$"
compose_test() {
  docker compose --project-name "$project" -f compose.yaml -f compose.test.yaml "$@"
}
cleanup() {
  compose_test down --volumes --rmi local --remove-orphans
}
case "${1:-}" in
  --ui)
    export PLAYWRIGHT_IMAGE="${PLAYWRIGHT_IMAGE:-mcr.microsoft.com/playwright:v1.66.1-noble}"
    docker image inspect "$PLAYWRIGHT_IMAGE" >/dev/null || {
      echo "UI checks need a local $PLAYWRIGHT_IMAGE image. Set PLAYWRIGHT_IMAGE to your matching local tag." >&2
      exit 1
    }
    ;;
  "") ;;
  *) echo "Usage: ./scripts/test.sh [--ui]" >&2; exit 2 ;;
esac
trap cleanup EXIT
trap 'exit 1' INT TERM
compose_test up -d --build --wait --wait-timeout 180
if [ "${TEST_SERVER_TARGET:-dev}" = dev ]; then
  compose_test exec -T server cargo test --frozen
fi
compose_test exec -T web npm test
compose_test exec -T web node tests/next-styles.js --start-dev
compose_test exec -T web npm run build
compose_test exec -T web node tests/next-styles.js --built
compose_test exec -T web node tests/stack.js
if [ "${1:-}" = "--ui" ]; then
  compose_test exec -T -d web npm start
  compose_test exec -T web node --input-type=module -e '
    for(let i=0; i<60; i++){
      if(await fetch("http://localhost:3000").then(r=>r.ok,()=>false)) process.exit(0)
      await new Promise(resolve=>setTimeout(resolve,500))
    }
    process.exit(1)'
  compose_test --profile ui run --rm --no-deps browser
fi
