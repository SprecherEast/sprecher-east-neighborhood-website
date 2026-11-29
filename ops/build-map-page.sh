#!/usr/bin/env bash
# Builds the system map page (#1463) into a folder of the release being built, on the GitHub Actions runner,
# from the release's own checkout (ops/build-release.sh runs it before the site's build, while the dev
# dependencies the scan needs are installed). It serves a pull request preview (public/system-map, served by
# that preview's own app at /system-map/index.html), so the owner sees the map running before a change merges.
# The developer site gets the same page another way: the developer pages' own build writes it into their export.
#
# Usage: build-map-page.sh <folder, relative to the release> [optional: yes|no]
#   optional=yes  a failed or timed-out build is a warning and leaves nothing at the folder: the preview is
#                 built without the map, so the map can never fail a preview that did not ask for it.
#   optional=no   a failed build fails the build.
# MAP_SECONDS (default 300: the scan takes about half a minute) is how long the build may take. The build runs
# from the current folder.
set -uo pipefail # no -e: every step that decides the result is checked by hand

. "$(dirname "$0")/optional-build-lib.sh"

optional_build "System map" "${1:-}" "${2:-no}" "${MAP_SECONDS:-300}" developer/.map-out index.html -- \
  npm run knowledge:page -- --out developer/.map-out/index.html
