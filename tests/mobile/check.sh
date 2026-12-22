#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build/mobile
${CC:-cc} -std=c99 -O1 -Wall -Wextra -Wno-unused-parameter -DGFX_HD -DPRACTICE_TOUCH \
    -Isrc -Iplatform/mobile $(find src -name '*.c' ! -name runner.c | sort) \
    platform/mobile/touch.c platform/mobile/lantern.c tests/mobile/combat.c -lm -o build/mobile/check
build/mobile/check
