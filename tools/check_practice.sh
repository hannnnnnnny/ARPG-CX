#!/bin/sh
# HD desktop game and real runner, scripted platform boundary. No native window.
set -eu
cd "$(dirname "$0")/.."
mkdir -p build
${CC:-gcc} -std=c99 -Wall -Wextra ${CFLAGS:--O1} -o build/check_launch_dir tests/desktop/launch_dir.c
build/check_launch_dir
${CC:-gcc} -std=c99 -DGFX_HD -Wall -Wextra -Wno-unused-parameter ${CFLAGS:--O1} \
    -o build/check_practice $(find src -name '*.c' | sort) tests/desktop/practice.c -lm
# Each save test runs inside a newly created directory, even on repeat runs.
work=$(mktemp -d build/practice.XXXXXX)
cd "$work"
../check_practice
cmp baseline.sav practice1.sav
echo "PASS  campaign file unchanged byte for byte"
