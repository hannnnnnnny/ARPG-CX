# Draemvorn mobile practice room · 弧光版 04

This standalone page wraps the HD practice room, its original sprites and
the same 30 Hz simulation. It has no account, save slot, telemetry or network
dependencies. The web build alone defines `PRACTICE_TOUCH`. Windows and
calculator builds keep their own controls, range, visuals and audio.

## Build

From the repository root with Python 3.9+ and Zig 0.14.1 on PATH, run

```sh
python3 platform/mobile/build.py --zip
```

If Zig is installed as the Python package, use
`ZIG='python3 -m ziglang' python3 platform/mobile/build.py`.
The optional `--zip` flag writes `build/mobile/Draemvorn-mobile.zip` with only the page at its root.
Open **build/mobile/index.html** in a browser with inline JavaScript,
WebAssembly and Pointer Events enabled. The template under platform/mobile
is build input. The generated HTML includes the reactor, scripts and license
notices. Only that HTML is needed for hosting. Keep generated files under build/.

## Play

Tap 开始战斗. Drag the left stick to control direction and speed. The mint
ring marks the hero. Gold brackets mark the selected reachable enemy. Hold
攻击 to slash while moving. The blade turns to the target at the start of
each swing, and can catch another enemy within the forward arc. A grey
sweep with only air noise is a miss. Move out of the filling red circle
or tap 闪避 to roll. 药水 heals once per run. After the duel, pick a path
for two more fights. Each starts with full life. In the split approach,
choose which threat to engage first. In the final line, enemies enter
from the opposite side. Hold attack across the change or release to wait.

- 破势 (3) opens a nearby target within 26 pixels for double damage.
  Interrupt a filling ring to also gain a short shield. Close hits work
  even without timing an interrupt.
- 回刃 (4) fires through the target on contact. Line up two foes, then
  sidestep to bend the return path. Purple is outbound and mint is inbound.
  Each leg can hit each enemy once. Both techniques recharge in 1.6 seconds.
- 霜冻 (1) freezes nearby enemies. 雷击 (2) strikes multiple targets.
  Both have a three-second cooldown. 只用普攻 (Esc) keeps the basic attack.
- Tap 再战一次 after either ending. No choice or reward carries over.

Keyboard controls are WASD or arrows, Space to attack, Shift to dodge, Q to
heal, Esc to pause and Enter to start or resume. The page honors the system
reduced-motion preference and keeps warning rings and hit paths visible.

## Reproduce the checks

Run these commands from the root. The native test uses a C99 compiler.
The touch test uses Node with Playwright and Chromium available. Set
`CHROMIUM=/path/to/chromium` to use a system browser in place of Playwright's
bundled browser. Tested with Playwright 1.62.1 and Chromium 156 on Linux.

```sh
sh tests/mobile/check.sh
python3 platform/mobile/build.py
node tests/mobile/timing.cjs
node tests/mobile/check.cjs
node tests/mobile/paths.cjs
sh tools/check_practice.sh
sh tools/build_host.sh
build/tests
```

The C fixtures cover non-contact hits up to 38 logical pixels, one fixed-point
unit beyond the edge, oblique angles, secondary targets, walls, rune damage,
sound flags and mid-swing controls. The browser test serves the built file
on ephemeral localhost, drives real pointer events in portrait and landscape,
observes Web Audio buffer starts and captures PNGs under build/mobile. The
landscape run stands still while attacking so the first hit must land outside
the skeleton's 16-pixel reach. It also exercises defeat, retry and mute.
These checks do not verify physical phone speakers or Safari.

### Input and contact checks

The timing test advances browser presentation at 60 Hz. It reads the hero
marker from the canvas as well as the underlying 30 Hz position. To compare
with the original Arc 02 HTML, run
`node tests/mobile/timing.cjs /path/to/arc02/index.html --baseline`.
The baseline mode records the original input delays without enforcing the
new thresholds. The current page must respond on the next update, drop
cancelled taps and stop attacking on release. One deliberate dodge press
can be made up to two ticks before it is ready. A held attack can connect
on the last roll step or when the enemy comes within 38 pixels.

The timing check also samples an 8 CSS pixel nudge and forward travel
through contact. Compare with a built Arc 03 page by passing its path and
`--baseline`. The paths check advances the display clock with touch input
through the new routes and plain attacks in both orientations, including
reduced motion in landscape. It records counts at each encounter boundary.

The separate real-time check records actual Web Audio starts against the
blade pose and enemy recoil on each ordinary first-wave contact. A hit can
only begin once per strike, even if more than one enemy takes damage.
