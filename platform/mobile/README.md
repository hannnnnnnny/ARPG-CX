# Draemvorn · 第一章 · 熄灯的驿站 · 弧光版 13 · 3D

The journey uses five original illustrated backgrounds and a separate title painting.
A closer camera tracks the courier during the inn conversation. Combat keeps
the entire field in view. The backgrounds are static WebP images. The figures,
equipment, interactive objects, shadows and attack cues are depth-tested 3D
meshes streamed over them in one WebGL draw. The older practice drill also
draws a cached crypt mesh. The drawing buffer is capped at 1.75× density
and 896 pixels wide. The WASM reactor runs the same planar 30 Hz practice
simulation. It exports interpolated positions, weapon angles, reach and
live warning radii. The page needs WebGL and shows a message if unavailable. A lost WebGL
context pauses gameplay. On restoration the page rebuilds GPU resources,
keeps the same reactor and dialogue, and waits for fresh input.

There are no accounts, campaign saves, telemetry or network dependencies. The
web build alone defines `PRACTICE_TOUCH`. Desktop and calculator controls,
presentation and save formats are independent of this scene.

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

The default entry opens Chapter 1. Tap a weapon, then 交谈 to speak with 阿禾.
Follow the gold markers with the stick. A fresh press on the interaction
button (Space or Enter) works within 31 units. Take the east exit, defeat
the road skeleton and tap 选战法 when ready, then tap a path. The stick
remains live through a clear. The menu opens only on a fresh press.
Recover the mailbag at the upper right
of the wharf, take the wick, then cross at the lower right. After the
bridge fight leave to the left. Clear the tower, light its beacon, speak
to 小满 on the right and rejoin 阿禾 at the hearth. A loss retries only
the current encounter with your weapon and path. 重走归途 restarts the
chapter. The alternate button switches weapons and starts over.
Append `?practice` to the page URL for the older three-wave drill.

### Try the tower immediately

Tap **北塔试招** on the title, select 收索 or 跃灯, then pick a weapon.
Holding attack shows 辅助 and aims for you. Drag from attack to switch to
定向. The arrow on the button follows your finger and the floor arrow
shows the direction of the next swing. Movement stays independent. A
swing retains the sector it started with. Returning to center, releasing
or cancelling clears the drag. After rotating the phone, touch again.

A trial win stops the timer on the last kill. Keep moving or take time
to read the prompt. The report distinguishes a cancelled lane, a missed
lane and a lane hit. It suggests one way to play the next round. If no
lane resolved, it uses the actual shield pickup or kill count instead.
These notes and the clock reset on each attempt.

After a win, tap 结算. 普通再战 starts a normal rematch. 广灯再战 equips
the broader lamp and starts immediately. The new ring extends to 50 units
instead of 36. Throw from the starting point to catch both enemies,
then pull the pair or leap in. The unlinked close pulse keeps its normal
radius. Losing gives no new reward. 原装备重试 keeps your current kit.
换招换武器 reopens selection, and 返回第一章 returns to the title. The
shortcut never writes a checkpoint. Broad lamps stay in this trial only.
During the story you can still switch cord type on pause.

- 投灯 (E) aims at the closest visible foe with a clear path. The assisted
  cast stops at that target or 92 units, whichever is closer. Manual aim
  throws at full range. Walls stop both. After three 30 Hz ticks it pins
  enemies in the circle for 24 ticks. The lamp stays for 96 ticks. Throw
  again after 66 ticks to replace it.
- 震断 (R) interrupts near the cast point after two ticks. With a lamp
  it acts at the lamp instead. 收索 pulls survivors towards you. 跃灯
  sends you to the lamp, even if it missed, to cross the room or approach
  a pack. Either costs the lamp and starts a 42-tick cooldown. You can
  press the follow-up during flight or up to three ticks before a roll
  finishes. A dodge cancels travel. A released attack never queues a swing.
- At 60% health or below, the free sentinel can mark a narrow red lane
  once. It locks direction for 27 ticks. Walk out sideways, dodge or
  interrupt before the moving bar reaches the end. The mint arcs show
  an 18-tick opening after evading or interrupting the charge. A freeze
  holds the warning. Only a real contact gets the heavy fracture cue.
  Ordinary attacks alone
  can clear both the drill and the chapter.

In the chapter browser entry, I/J/K/L aim up/left/down/right. On standard
Gamepad API controllers the left stick moves and right aims. X attacks,
B rolls, Y heals, LB throws, RB pulses, Start pauses, A interacts or
confirms, and the D-pad selects buttons. Release sticks and buttons at
menus before continuing. Gamepad access depends on the browser and origin.

### Continue locally

Before choosing a weapon, tap **本机记住章节进度** to opt in. This is off by
default. The page stores just a version, story step, weapon, path and optional leap flag in
`draemvorn.chapter1.v1` on this browser origin. A reply, departure, path
choice, beacon interaction or retry records the new room start. Combat and
kills never write to storage. Reload and tap **继续** to resume at that
boundary, with fresh controls, health and cooldowns. The story is linear,
so the step also determines whether the letter and wick are in hand.
An unfinished fight or walk can be repeated. Selecting a new weapon starts
fresh and keeps the prior stop unless **新局覆盖记录** is selected first.
The drill ignores this key. A denied write leaves the run playable and
indicates the problem on the HUD and pause panel.

At the tower, walk right onto the mint shield seal for a one-time barrier.
The crown marks the sentinel. Its four orange arcs approach the edge of
the actual threat circle. Walking clear avoids the impact. After the last
KO, move directly to the open cradle to install the wick and follow the
gold trail to 小满.

Tap a weapon to start. 双刃 (1) alternates short blades every 6 ticks
with 38 units of reach and a 79° arc. 重刃 (2) sweeps every 13 ticks with
48 units of reach and a 135° arc. Both strike immediately in range.

In the chapter, two consecutive twin hits prime a 360° third hit with
1.65× damage. Each link lasts 27 ticks, so you can roll between foes to
catch both. The cleaver banks a 180° sweep on its first hit. You can hold
attack to use it immediately on the next contact or wait to line up the
sweep. It interrupts and briefly stuns close foes, pushing them up to
eight units away inside 34 units. A miss costs no stored cleaver charge.
The button changes to 环斩 or 震退 when primed. Neither weapon schedules
a strike on release. Both respect their usual reach and walls. The
optional drill retains the original attacks.

Armour folds into an ember at the actual kill position. A simultaneous
double kill releases two embers and one sound. Reduced motion keeps the
ember still. The story objective appears in the existing scene without
resetting simulation time, reloading the scene or dropping the stick.

Drag the left stick to control direction and speed. The mint ring marks
the hero. Gold diamonds mark the selected reachable enemy. Hold the
right attack button to slash while moving. Aim is captured at the start of
each swing, and can catch another enemy within the forward arc. A grey
sweep with only air noise is a miss. Move out of the filling red circle
or tap 闪避 to roll. 药水 heals once per chapter encounter or once per
practice run. Each chapter encounter starts with full life and waits
for fresh input. The first duel offers the following paths.

- 破势 (3) opens a nearby target within 26 pixels for double damage.
  Interrupt a filling ring to also gain a short shield. Close hits work
  even without timing an interrupt.
- 回刃 (4) fires through the target on contact. Line up two foes, then
  sidestep to bend the return path. Purple is outbound and mint is inbound.
  Each leg can hit each enemy once. Both techniques recharge in 1.6 seconds.
- 霜冻 (1) freezes nearby enemies. 雷击 (2) strikes multiple targets.
  Both have a three-second cooldown. 只用普攻 (Esc) keeps the basic attack.
- In the optional practice drill, tap 再战一次 to keep your weapon or the switch button to start with the
  other one. Both give you a fresh hero and a fresh path choice.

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
SHOTS=build/mobile/views node tests/mobile/presentation.cjs
node tests/mobile/cord.cjs
COMPACT=1 node tests/mobile/cord.cjs
node tests/mobile/stride.cjs
MOTION=1 SHOTS=build/mobile/poses node tests/mobile/cord.cjs
node tests/mobile/chapter.cjs
node tests/mobile/pace.cjs
node tests/mobile/graphics.cjs
node tests/mobile/checkpoint.cjs
node tests/mobile/beacon.cjs
node tests/mobile/timing.cjs
node tests/mobile/check.cjs
node tests/mobile/paths.cjs
node tests/mobile/room.cjs
node tests/mobile/loadouts.cjs
sh tools/check_practice.sh
sh tools/build_host.sh
build/tests
```

The presentation check captures the title, inn, dialogue, loadout and
tower using the same touch entry at four viewport sizes. Set DPR=2 for
high-density screenshots. It probes the centre and eight inner-edge
contacts of every enabled button and the stick. To capture a prior
version without applying the new layout assertions, run
`CAPTURE_ONLY=1 SHOTS=build/before node tests/mobile/presentation.cjs old.html`.
Use page screenshots for environment comparisons. A raw WebGL framebuffer
capture now contains only the foreground when playing the chapter.

The cord check covers 390×844 and 844×390. COMPACT=1 adds the smaller
320×568 and 568×320 pair in a separate run. It checks ordinary and broad
hit counts, loss and retry, a restored story checkpoint, rotated drag
cancellation and lane hit versus interruption audio.
It enters the tower through the actual title, tests opposite
displacements, Web Audio starts at contacts, held attack through a clear,
loss and rematch, touch cancellation, keyboard and a synthetic standard
controller. It advances one display update per logic step for exact event
assertions. Use the separate pace test for actual frame intervals.
The chapter check uses Chromium touch events and a controlled display
clock. It follows all four paths and plain attacks in portrait and landscape with alternating
weapons, including a deliberate interrupt, a checkpoint retry and homecoming.
It checks that the stick keeps moving through a clear, looks for both
finishers, and counts one sound per kill tick even for double kills.
Set `SHOTS=build/mobile` to retain cue frames. The pace test observes the
default chapter using the unmodified browser clock. Pass an HTML file and
an optional JSON output path, for example
`node tests/mobile/pace.cjs build/mobile/index.html build/mobile/frames.json`.
Compare builds sequentially on the same browser and hardware. Pool at least
three JSON captures per build with `python3 tests/mobile/pace-report.py run*.json`.
Use separate filenames for each build. The effect groups can overlap. Some
runs have no concurrent spin and lightning because cooldowns differ.
The report separates the interval leading into each sampled frame (rAF)
from the following interval (next). CPU times cover renderer submission
only. GPU presentation and perceived audio latency require device testing.
The double_audio group includes double KO frames with Web Audio starts.
For visually equivalent renderer optimizations only, compare pixels at matched ticks with
`node tests/mobile/geometry.cjs old.html build/mobile/index.html`.
The other browser checks use the practice query so the historical measurements remain comparable.
Thunder draws from active skybolt records in the same cast. A single
target has no connecting arc. Frost crystals follow actual freeze time.
Guard and blade cues use the barrier and projectile state. The render
pass never infers damage from a blade crossing a silhouette.

The C fixtures cover both ranges (38 and 48 logical units), one fixed-point
unit beyond the edge, oblique angles, secondary targets, walls, rune damage,
sound flags and mid-swing controls. The browser test serves the built file
on ephemeral localhost, drives real pointer events in portrait and landscape,
observes Web Audio buffer starts and captures PNGs under build/mobile. The
landscape run stands still while attacking so the first hit must land outside
the skeleton's 16-pixel reach. It also exercises defeat, retry and mute.
These checks do not verify physical phone speakers or Safari.

### Reading the motion

The courier's procedural rig uses the interpolated hero centre and the
distance actually walked after collision. Boots alternate over a 24-unit
cycle. Dodge and lamp travel do not advance it. The torso follows the
captured attack axis while the feet can keep steering. The initial press
still cuts immediately. Holding prepares the next swing during the last
three cooldown ticks. Both the bright trail and sound use confirmed
contact. A miss leaves a thin steel trace. The sentinel braces on its
wind-up clock and only lunges after a real release. Reduced motion keeps
the floor warning and opening cues.

The motion check runs directed and assisted attacks, steers through a hit,
sidesteps the locked lane, checks the result and pushes against a wall.
For a ten-second comparison, build each revision separately and run

```sh
node tests/mobile/reel.cjs old.html build/reel-old
node tests/mobile/reel.cjs build/mobile/index.html build/reel-new build/reel-old
```

For each orientation this saves 150 JPEGs (15 fps) and 300 samples.
The comparison checks ticks, position, attack, roll, hits, strikes,
wind-up, impact, kills and aim. Set TRACE=1 to omit the images. This
clock is controlled for pose matching. Measure browser pacing separately.

### Input and contact checks

The timing test advances browser presentation at 60 Hz. It reads the hero
ring vertex in the WebGL upload and the underlying 30 Hz position. To compare
with the original Arc 02 HTML, run
`node tests/mobile/timing.cjs /path/to/arc02/index.html --baseline`.
The baseline mode records the original input delays without enforcing the
new thresholds. The current page must respond on the next update, drop
cancelled taps and stop attacking on release. One deliberate dodge press
can be made up to two ticks before it is ready. A held attack can connect
on the last roll step or when the enemy enters range.

The room test checks occlusion by reversing the order of overlapping
meshes in a copy of the scene, then drives the actual page with touches.
It checks switching, rotation, audio unavailable and the WebGL error
message. The separate reactor test clears both weapons with each of the
four paths and with ordinary attacks.

The timing check also samples an 8 CSS pixel nudge and forward travel
through contact. Compare with a built Arc 03 page by passing its path and
`--baseline`. The paths check advances the display clock with touch input
through the new routes and plain attacks in both orientations, including
reduced motion in landscape. It records counts at each encounter boundary.

The separate real-time check records actual Web Audio starts against the
blade pose and enemy recoil on each ordinary first-wave contact. A hit can
only begin once per strike, even if more than one enemy takes damage.

### Chapter control regression checks

Run `node tests/mobile/field-guide.cjs` after building, with CHROMIUM set
as above. The test uses a temporary browser profile and a synthetic standard
pad. It never needs a player's save.

| Player problem | Change and acceptance |
| --- | --- |
| Releasing one key stops a held action | Hold D and tap Right. Keep moving until D releases. Space and 1 share attack ownership in the same way. |
| Pressing 1 after a defeat starts a new journey | At the wharf retry with 1. Keep weapon, technique, cord, local continuation and full health. Use the explicit swap button to start over. |
| Returning from pause needs another control | Tap Esc, P or Start twice to pause and resume. Holding Start must leave the scene frozen. |
| The next lamp cast disappears under a quick follow-up | E then R or both shoulders can pair in the last four pre-update cooldown ticks. At five ticks a simultaneous press still pulses the old lamp. Check both boundaries with tests/mobile/check.sh. |
| Players cannot look up controls mid-encounter | Pause and select 操作速查. The page shows interaction or the equipped combat follow-up on touch, keyboard and controller. Return to pause without advancing the simulation. |
| A fading link looks identical to a fresh one | A shrinking gold rim shows the remaining usable time. It disappears with one tick left because the next update expires the link before resolving commands. |

### 第一章近战距离和反馈验收

先执行 `sh tests/mobile/check.sh` 和 `python3 platform/mobile/build.py`，
再用 `node tests/mobile/contact.cjs` 打开构建后的章节。测试在临时浏览器里
从渡口续玩，使用键盘行走和攻击，触屏点击继续。预览依据当前位置，不预测怪物移动。

| 玩家问题 | 改动与可重复的验收标准 |
| --- | --- |
| 后撤时附近的破势机会被前方远敌抢走 | 26 单位内优先蓄力者，其次可破防者。27 单位仍能普攻。手动反向瞄准、隔墙和冷却不能触发破势。 |
| 看不出何时能破势或夺盾 | 虚线圈标出内圈，外侧显示「再近些」。收招慢于对方蓄力时提示先躲，两者同帧则可打断。 |
| 双刃断连缺少预告 | 命中后普攻键出现缩短的内环，最后一个可输入帧后消失。重刃不计时，松开 32 帧继续蓄势且不自动挥刀。 |
| 环斩会扫到谁不清楚 | 金菱标主目标，青色括号标额外目标。渡口第二击后可预览两人，第三击同时结算。墙后不标。 |
| 看不清一刀打了多少 | 敌人血条的浅金段只代表刚失去的血量，短暂停留后回落，8 帧后清除。暂停不推进，减弱动态模式不做滑动。 |
| 斜击火花方向雷同 | 记录接触方向，双刃窄扇、重刃宽扇，暴击增加亮芯。渡口环斩两侧火花方向相反，减弱动态模式省略火花。 |
