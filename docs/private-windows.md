# Private x64 playtest

Use a clean checkout of the exact draft commit with Python 3, Git and Zig
0.14.1 on Linux. Run from the repository root. If Zig is installed as the
Python package, set `export ZIG='python3 -m ziglang'`.

```sh
sh tools/check_practice.sh
python3 tools/private_windows.py
python3 tests/desktop/package.py
```

The builder compiles the HD desktop entry point for baseline x86-64 and
places the executable and ZIP in `build/private/<short-commit>/`. It prints
both SHA-256 hashes. It does not use existing build products in dist.
The ZIP has a single versioned folder with the new GUI executable, play
instructions and licenses. The checker verifies the exact file list, PE
headers, commit note and notices in a temporary directory. The negative
controls try an incorrect hash, an extra save, settings, an escaping path
and a corrupt executable. No binary runs during these checks.

To verify a transferred ZIP, check out the same commit and use the ZIP
digest supplied by the builder over a trusted channel.

```sh
python3 tools/private_windows.py --verify "$ZIP" "$ZIP_SHA256"
```

## Native Windows smoke test

1. Extract into a fresh, writable directory. Leave existing installs and
   campaign saves in place. Start the executable with a shortcut whose
   **Start in** field points to another empty directory.
2. Check the fresh title and choose Manual Run. Walk out of the first red
   ring, then hold 1 to attack. Check the prompt changes to a counter cue.
3. Try both second fights with Up/Down, then Esc to skip a rune or Enter
   to confirm one. Move up to collect the ward or left to gain haste.
   Try Pull with 2, pad Y or the left footer button. Check both enemies
   move in and both buttons recharge together. On retry, use Rush with 3,
   pad LB or the right footer button. Check the hero moves and a roll
   cancels travel. Verify the bars reset after a defeat and retry.
   Switch windows during a red ring, resize the game, then return. Verify
   the paused warning and that the activation click cannot resume it.
   Press Enter. Lose the second fight and press Enter to retry that fight
   with full health and the same rune. Win to replay from the beginning.
   Exit from the result with Esc and reopen the same extracted copy.
   Repeat with the physical pad using the D-pad, A, X and B. Check sound,
   display scaling and mouse alignment on the target PC.
4. Close the game. Check that settings.ini is beside the executable, no
   campaign save was created, and the shortcut directory remains empty.

If the program cannot enter its own directory it stops before settings
and saves. Run the folder checks on the target machine too. The Linux
test substitutes Win32 path calls and scripted controller samples.
