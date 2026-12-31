# Offline chapter preview for Windows x64

This launcher opens the full 3D WebGL/WASM chapter through a local WebView2
[virtual host mapping](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/working-with-local-content).
It requires an installed Evergreen Runtime and WebGL. It does not run a
server or ship the runtime. The sibling loader DLL comes from the pinned
Microsoft SDK. For the separate C99 practice room see [private-windows.md](private-windows.md).

## Build and inspect on Linux

Use a fresh checkout at the exact PR head, Python 3 and Zig 0.14.1.
The builder validates the NuGet SHA-256 before using the header or DLL.
The SDK can be cached for subsequent offline builds.

```sh
curl -fL https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg -o /tmp/webview2.nupkg
python3 tools/chapter_windows.py /tmp/webview2.nupkg
folder=Draemvorn-Chapter1-$(git rev-parse --short=12 HEAD)
archive="build/private/$folder/$folder.zip"
sha256sum "$archive"
work=$(mktemp -d)
unzip -q "$archive" -d "$work"
cmp build/mobile/index.html "$work/$folder/chapter/index.html"
objdump -p "$work/$folder/Draemvorn.exe" | grep -E 'Subsystem|WebView2'
export CHROMIUM=/usr/bin/chromium
node tests/desktop/mouse.cjs "$work/$folder/chapter/index.html"
node tests/desktop/chapter.cjs "$work/$folder/chapter/index.html"
sh tests/mobile/check.sh
node tests/mobile/checkpoint.cjs
node tests/mobile/cord.cjs
node tests/mobile/chapter.cjs
```

The desktop tests require Playwright. They fulfill the launcher URL from
extracted bytes in Chromium. They do not execute Win32 or WebView2.
Keep binaries and the private ZIP outside source control. Verify the
transferred ZIP against the original SHA-256 before extraction.

## Acceptance and device gate

1. A browser link does not give PC players an executable. Extract the entire
   archive into a new directory and launch Draemvorn.exe from a different
   working directory while offline. Expect the chapter title, no practice
   room and no network prompt. Confirm close and relaunch on Windows x64,
   especially Intel graphics. Check missing chapter and missing runtime
   diagnostics on disposable installations.
2. Players need directional attacks while moving. Strafe with WASD while
   clicking behind the hero, hold for repeated swings, turn and cast E/R.
   Check IJKL priority, assisted Space and no held attack after focus loss.
3. Players switching devices need consistent aim. With a standard physical
   controller, move with the left stick, aim with the right and press X.
   Check shoulders, dodge, pause, disconnect and menu navigation. Repeat
   the touch route on iPhone. Confirm effect timing and audible mute/unmute.
4. The offline journey must reach the hearth. Talk to the keeper, leave,
   win the four fights, inspect the mail, light the beacon, meet the courier,
   finish and restart. Expect the ending panel and a fresh opening.
5. Players must retain opted-in progress independently of other versions.
   Save before the tower, exit, relaunch and resume. A second Windows user
   should have no stop. Compare existing desktop saves and browser settings
   before and after. All preview copies under the same Windows account share
   the dedicated LocalAppData profile. Never delete it to reset a test.

## Checking a combined preview

- Keep both extracted folders. To avoid reports against the wrong build, match
  the window title’s 12-character revision with PLAY.txt and the folder name.
  The packager checks this revision in the compiled UTF-16 title.
- For mixed inputs, hold left mouse while strafing, release one of A and Left,
  then press E and R quickly. Expect continued movement and a directed combo.
  Rotate while holding inputs. Verify no stuck movement or attack. Check
  pause → guide → Esc twice and verify all control methods remain visible
  in the desktop combat guide.
- To detect lost progress, opt in, choose lightning, lose at the wharf and
  retry with 1. Expect full health, the original rune and identical checkpoint
  bytes. Finish the chapter, close and reopen with a separate test profile.
- Run `node tests/mobile/field-guide.cjs` for the touch and standard pad
  equivalents, including simultaneous shoulder buttons and menu resume.

## Wharf feedback on desktop

The mobile contact fixtures alone cannot tell whether a desktop player can
land a directed hit with the mouse while walking through the chapter. In
the offline chapter test, take lightning at the slope, then hold D and
aim at the first sabre's feet. The first hit must keep pointer capture,
start the combo ring and supply the lost-health segment without a WebGL
error. Stop attacking and observe windup and release before defeat. Retry
and verify the same save. Also run `node tests/mobile/contact.cjs` for
frame-by-frame paired warnings, a successful retreat and both weapons.
