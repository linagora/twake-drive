#!/bin/bash
#
# Builds the production bundle of Drive (build/) that start.sh installs in the instances, from the
# working tree. The start.sh script builds the OnlyOffice image and pulls the other backend images.
#
#   scripts/qa-environment/build.sh    # once, and whenever the code under test changes
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

docker build -q -f "$SCRIPT_DIR/toolbox.Dockerfile" -t twake-drive-qa-toolbox "$SCRIPT_DIR" >/dev/null

"$SCRIPT_DIR/toolbox.sh" corepack yarn install --immutable
"$SCRIPT_DIR/toolbox.sh" corepack yarn build
