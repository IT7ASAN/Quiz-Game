#!/usr/bin/env bash
# Build the app and publish dist/ to the gh-pages branch (GitHub Pages).
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build

# version marker — the app polls this to notify users about new deploys
node -e "require('fs').writeFileSync('dist/version.json', JSON.stringify({ builtAt: new Date().toISOString() }))"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cd "$TMP"
git init -b gh-pages -q .
git remote add origin https://github.com/it7asan/Quiz-Game.git
cp -r "$OLDPWD/dist"/* .
touch .nojekyll
git add -A
git -c user.name="${GIT_AUTHOR_NAME:-Devin}" \
    -c user.email="${GIT_AUTHOR_EMAIL:-devin@localhost}" \
    commit -qm "Deploy quiz game build"
git push -f origin gh-pages
echo "Deployed → https://it7asan.github.io/Quiz-Game/"
