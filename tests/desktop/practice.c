/* Integration checks at the desktop's logical input and platform boundaries. */
#include "../../src/core/platform.h"
#include "../../platform/desktop/pad.h"
#include "../../platform/desktop/viewport.h"
#include "../../src/game/game.h"
#include "../../src/game/items.h"
#include "../../src/game/render.h"
#include "../../src/game/runner.h"
#include "../../src/game/runes.h"
#include "../../src/game/world_int.h"
#include "../../src/gfx/gfx.h"
#include "../../src/gfx/sprites.h"
#include "../../src/i18n/i18n.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

static Game game;
static World *const w = &game.s.w;
static Input input;
static uint16_t fb[FB_W * FB_H];
static uint64_t sounds;
static int frames, ticks, runner_kills;
static bool runner_saved;
static const char path[] = "practice.sav";
static const char slot[] = "practice1.sav";

void plat_sound(int id, int volume)
{
    assert(volume >= 0 && volume < SOUND_VOLUMES);
    sounds |= (uint64_t)1 << id;
    if (id == SND_KILL)
        runner_kills++;
}
void plat_music(int track, int volume) {}
const char *plat_clock_desc(void) { return "SCRIPT"; }
const char *plat_name(void) { return "SCRIPT"; }
const char *const *plat_control_lines(void) { return NULL; }
const char *plat_save_path(void) { return path; }
bool plat_side_panels(void) { return false; }
void plat_present_side(const uint16_t *pixels) {}
void plat_present(const uint16_t *pixels) { frames++; }
void plat_wait(void) {}
uint32_t plat_time_us(void) { return ticks * 33334u; }
bool plat_quit_requested(void) { return ticks >= 460; }
bool plat_read_mouse(int *x, int *y) { return false; }
uint32_t plat_read_buttons(void)
{
    /* Existing slot defaults to Continue. Up selects Play. */
    int t = ticks++;
    if (runner_saved && t == 1) return BTN_UP;
    if (t == 3 || t == 160) return BTN_OK;
    if ((t >= 5 && t < 150) || t >= 162) return BTN_SKILL1;
    return 0;
}

static bool heard(int id) { return (sounds >> id) & 1; }

static bool visible(int kind)
{
    int i;
    for (i = 0; i < MAX_FX; i++)
        if (w->fx[i].alive && w->fx[i].kind == kind)
            return true;
    return false;
}

static void step(uint32_t buttons)
{
    sounds = 0;
    input_feed(&input, buttons);
    game_tick(&game, &input, 100000u + game.tick / TICK_HZ);
}

static void hold(uint32_t buttons, int n)
{
    while (n-- > 0)
        step(buttons);
}

static void click(int x, int y, int n)
{
    input.mouse = true;
    input.mx = x;
    input.my = y;
    hold(BTN_MOUSE_L, n);
}

static void init(void)
{
    input_init(&input);
    game_init(&game, path, 100000u);
    game_render(&game);
    assert(game.state == GS_TITLE);
}

static void ready(void)
{
    assert(game.state == GS_PRACTICE && game.arena == ARENA_READY);
    assert(w->tick == 0 && !w->kills && !w->hs.hits && w->nmon == 1);
    assert(w->h.hp == w->st.max_hp && !w->h.dodge_cd && !w->h.atk_cd);
    assert(!game.sparring.rune_eff && !game.sparring.auto_battle && !w->rune_cd);
    assert(game.recovery_t < 0);
    assert(!game.sparring.total_kills && !game.sparring.gold);
    game_render(&game);
}

static void manual_and_loss(void)
{
    fx start;
    int tick;
    init();
    assert(!game.has_save);
    step(BTN_OK);
    hold(0, 130 * TICK_HZ);
    ready();
    step(BTN_AUTO | BTN_OK);             /* Space / right stick click */
    ready();
    start = w->h.x;
    hold(BTN_RIGHT, 12);
    assert(w->h.x > start);
    step(BTN_BACK | BTN_DODGE);          /* pad B */
    assert(w->h.dodge_cd && game.arena == ARENA_FIGHT);
    step(0);
    step(BTN_BACK);
    assert(game.arena == ARENA_PAUSED);
    game_render(&game);
    tick = w->tick;
    hold(0, 8 * TICK_HZ);
    assert(w->tick == tick);
    step(BTN_OK);
    assert(game.arena == ARENA_FIGHT);
    hold(0, 6 * TICK_HZ);
    assert(w->tick > tick && !game.sparring.auto_battle && !w->hs.hits);
    hold(0, 25 * TICK_HZ);
    assert(game.arena == ARENA_LOST && !w->kills);
    game_render(&game);
    step(BTN_OK);
    ready();
    game_save(&game, 999999u);
    assert(!fopen(slot, "rb"));
    puts("PASS  idle gate, movement, B dodge, pause, no takeover, loss and replay");
}

static void contact(void)
{
    double hp, enemy;
    int i;
    step(BTN_SKILL1);
    assert(w->h.attack_t && !w->hs.hits);
    assert(!heard(SND_HIT) && !heard(SND_CRIT) && !visible(FX_SPARK));
    for (i = 0; i < 150 && !w->hs.hits; i++)
        step(BTN_SKILL1);
    assert(w->hs.hits == 1 && heard(SND_HIT) && visible(FX_SPARK));
    assert(w->mon[0].hp < w->mon[0].max_hp);
    enemy = w->mon[0].hp;
    step(0);
    assert(!heard(SND_HIT));
    for (i = 0; i < 60 && !w->mon[0].windup; i++)
        step(0);
    assert(w->mon[0].windup == SKELETON_WINDUP);
    hp = w->h.hp;
    hold(game.start_right ? BTN_RIGHT : BTN_LEFT, SKELETON_WINDUP);
    assert(w->h.hp == hp && !heard(SND_HURT) && !w->mon[0].windup);
    assert(w->mon[0].hp == enemy && !w->perfect_dodges);
    hold(0, 32 * TICK_HZ);
    assert(game.arena == ARENA_LOST);
    click(160, 108, 1);
    ready();
    puts("PASS  silent whiff, same-tick spark and hit sound, walk out of warning");
}

/* To compare the same sequence against cc8ce76 at 30 Hz (see
 * docs/media/practice-swing.gif), run the following from either build.
 * build/ad_headless_hd --script 'O:1 -:8 1:6 -:4 R:20 1:45 -:18'
 *     --record 0:102:1:build/swing --sounds build/swing.log
 * The runner records before input, so sound tick 54 appears in frame 55. */
static void recovery(void)
{
    int i;
    fx x;
    static uint16_t first[FB_W * FB_H];
    assert(item_weapon_kind(&game.sparring.equip[SLOT_WEAPON]) == WK_SWORD);
    /* The opening air swing must not produce an arc, spark or contact sound. */
    for (i = 0; i < 5; i++) {
        step(BTN_SKILL1);
        assert(!w->swing_face && !w->hs.hits && !visible(FX_SLASH) && !visible(FX_SPARK));
        assert(!heard(SND_HIT) && !heard(SND_CRIT) && !heard(SND_CAST_PHYS));
        game_render(&game);
    }
    for (i = 0; i < 150 && !w->hs.hits; i++)
        step(BTN_SKILL1);
    assert(heard(SND_HIT) && w->swing_face == 1 && visible(FX_SPARK) && !visible(FX_SLASH));
    assert(!w->mon[0].flash && !w->sig.hitstop);
    world_snapshot_positions(w);   /* only the blade can interpolate between these draws */
    render_set_alpha(0);
    game_render(&game);
    memcpy(first, fb, sizeof first);
    render_set_alpha(256);
    game_render(&game);
    assert(memcmp(first, fb, sizeof first) != 0);
    x = w->h.x;
    step(BTN_LEFT);
    assert(w->h.x < x && w->h.attack_t && !heard(SND_HIT));
    x = w->h.x;
    step(BTN_LEFT | BTN_DODGE);
    assert(w->h.x < x && w->h.dodge_t && w->h.attack_t && !heard(SND_HIT));
    hold(0, 7);
    assert(!w->h.attack_t && !visible(FX_SPARK) && w->hs.hits == 1);

    init();
    game.p.low_power = 1;
    step(BTN_OK);
    for (i = 0; i < 150 && !w->hs.hits; i++)
        step(BTN_SKILL1);
    assert(heard(SND_HIT) && !visible(FX_SPARK) && !visible(FX_SLASH));
    game_render(&game);
    init();
    step(BTN_OK);
    ready();
    puts("PASS  clean misses, interpolated contact, immediate movement and dodge, low power");
}

static void first_clear(void)
{
    init();
    step(BTN_OK);
    step(0);
    hold(BTN_SKILL1, 160);
    assert(game.arena == ARENA_CHOICE && w->kills == 1);
    step(0);
}

static void second(int rune)
{
    first_clear();
    if (rune == RN_THUNDER) {
        step(BTN_RIGHT);
        step(0);
    }
    step(rune ? BTN_OK : BTN_BACK);
    step(0);
    assert(game.arena == ARENA_READY && game.sparring.rune_eff == rune);
    assert(w->nmon == 3 && w->mon[1].type == MT_SKELETON && w->mon[2].type == MT_GOLEM);
}

static void aimed_strafe(void)
{
    second(RN_NONE);
    fx x = w->h.x;
    w->mon[1].x = x + FX(12);
    w->mon[2].x = x - FX(15);
    w->mon[1].y = w->mon[2].y = w->h.y;
    input.mouse = true;
    input.mx = FX_TO_INT(w->mon[2].x);
    input.my = FX_TO_INT(w->h.y);
    step(BTN_RIGHT | BTN_MOUSE_L);
    assert(w->h.x > x && w->ctl.target == 2);
    assert(w->swing_face == -1);
    puts("PASS  desktop strafe right, strike the clicked foe on the left");
}

static void heavy(void)
{
    int tick, i;
    fx x, y;
    Monster *m = &w->mon[2];
    second(RN_NONE);
    tick = w->tick;
    hold(0, 90);
    assert(w->tick == tick && w->h.hp == w->st.max_hp);
    for (i = 0; i < 180 && !m->windup; i++)
        step(BTN_SKILL1);
    assert(m->windup == GOLEM_WINDUP && w->h.hp == w->st.max_hp);
    assert(GOLEM_WINDUP > SKELETON_WINDUP && GOLEM_REACH > SKELETON_REACH);
    x = m->x;
    y = m->y;
    hold(BTN_LEFT, GOLEM_WINDUP);
    assert(!m->windup && x == m->x && y == m->y && w->h.hp == w->st.max_hp);
    assert(visible(FX_BOOM));
    /* Roll much too early, come back, then finish on plain attacks. */
    step(BTN_RIGHT | BTN_DODGE);
    hold(BTN_SKILL1, 420);
    assert(game.arena == ARENA_WON && !w->perfect_dodges);
    printf("PASS  delayed slam, walk-out and early roll, plain win tick %d at %.0f HP\n", w->tick, w->h.hp);
    second(RN_NONE);
    for (i = 0; i < 180 && !m->windup; i++)
        step(BTN_SKILL1);
    hold(0, GOLEM_WINDUP - 1);
    assert(m->windup == 1);
    double hp = w->h.hp;
    step(0);
    assert(!m->windup && w->h.hp < hp && heard(SND_HURT));
    second(RN_NONE);
    m->x = w->h.x + FX(20);
    m->y = w->h.y + FX(20);
    m->windup = 1;
    step(BTN_SKILL1); /* 28.28 pixels, outside the 28-pixel ring. */
    assert(!m->windup && w->h.hp == w->st.max_hp && !heard(SND_HURT));
    puts("PASS  slam lands on the final tick and misses outside the diagonal edge");
}

static void clear(int rune)
{
    int i;
    step(0);
    hold(BTN_SKILL1, 160);
    assert(game.arena == ARENA_CHOICE && w->kills == 1);
    game_render(&game);
    hold(0, 12 * TICK_HZ);
    assert(game.arena == ARENA_CHOICE);
    if (rune == RN_THUNDER) {
        step(BTN_RIGHT);
        step(0);
    }
    step(rune ? BTN_OK : BTN_BACK);
    assert(game.sparring.rune_eff == rune && w->nmon == 3);
    assert(game.arena == ARENA_READY);
    for (i = 0; i < 140 && !w->rune_cd; i++)
        step(BTN_SKILL1);
    if (rune == RN_FROST) {
        assert(w->mon[2].windup > 0 && w->mon[2].windup < GOLEM_WINDUP);
        assert(visible(FX_NOVA) && w->mon[1].freeze && w->mon[2].freeze && heard(SND_CAST_COLD));
    } else if (rune == RN_THUNDER) {
        assert(w->mon[2].windup > 0 && w->mon[2].windup < GOLEM_WINDUP);
        assert(visible(FX_SKYBOLT) && visible(FX_BOLT) && heard(SND_CAST_LIGHTNING));
        assert(!w->mon[1].freeze && !w->mon[2].freeze);
        assert(w->mon[1].hp < w->mon[1].max_hp && w->mon[2].hp < w->mon[2].max_hp);
    }
    hold(BTN_SKILL1, 250);
    assert(game.arena == ARENA_WON && w->kills == 3 && !w->perfect_dodges);
    game_render(&game);
    printf("PASS  %s clear at tick %d, %.0f HP, no dodge or potion\n",
           rune ? rune_name(rune) : "BASIC", w->tick, w->h.hp);
    step(0);
    step(BTN_OK);
    ready();
}

static void rematches(void)
{
    init();
    step(BTN_OK);
    for (int run = 0; run < 3; run++) {
        bool right = run == 1;
        hold(0, 15 * TICK_HZ);
        ready();
        assert(game.start_right == right && !game.title_action && !game.rune_pick_arena);
        assert(!w->h.potion_cd && w->h.potions == 1 && !game.potion_refilled);
        assert(w->h.face == (right ? -1 : 1) && w->mon[0].face == -w->h.face);
        assert(w->h.y == w->mon[0].y && (w->mon[0].x - w->h.x) * w->h.face == FX(80));
        assert(w->h.px == w->h.x && w->mon[0].px == w->mon[0].x && !w->mon[0].windup);
        clear(RN_NONE);
    }
    assert(game.start_right);
    step(0);
    step(BTN_BACK);
    step(0);
    step(BTN_BACK);
    assert(game.state == GS_TITLE);
    step(BTN_OK);
    ready();
    assert(!game.start_right);
    puts("PASS  left/right/left plain victories from safe idle starts, title resets the sequence");
}

/* Identical attacking and warning positions for both choices. */
static void charged_pair(int rune, int gap)
{
    second(rune);
    w->mon[1].x = w->h.x + FX(16);
    w->mon[2].x = w->mon[1].x + FX_FROM_INT(gap);
    w->mon[1].y = w->mon[2].y = w->h.y;
    w->mon[2].windup = 6;
    step(BTN_SKILL1);
    assert(w->rune_cd == RUNE_SWIFT_TICKS - 1);
}

static void rune_timing(int rune)
{
    int sound = rune == RN_FROST ? SND_CAST_COLD : SND_CAST_LIGHTNING;
    second(rune);
    for (int i = 0; i < 150 && !w->rune_cd; i++)
        step(BTN_SKILL1);
    assert(w->rune_cd == RUNE_SWIFT_TICKS - 1 && heard(sound));
    int tick = w->tick, hits = w->hs.hits;
    step(BTN_BACK | BTN_SKILL1 | BTN_LEFT);
    hold(BTN_SKILL1 | BTN_LEFT, 35);
    assert(game.arena == ARENA_PAUSED && w->tick == tick && w->rune_cd == RUNE_SWIFT_TICKS - 1);
    fx x = w->h.x;
    hold(BTN_OK | BTN_SKILL1 | BTN_LEFT, 15);
    assert(game.arena == ARENA_FIGHT && w->h.x == x && w->hs.hits == hits);
    step(0);
    while (w->tick - tick < RUNE_SWIFT_TICKS - 1) {
        assert(game.arena == ARENA_FIGHT);
        step(BTN_SKILL1);
        assert(!heard(sound) && w->rune_cd == RUNE_SWIFT_TICKS - 1 - (w->tick - tick));
    }
    assert(w->hs.hits > hits);
    for (int i = 0; i < 60 && !w->rune_cd; i++)
        step(BTN_SKILL1);
    assert(w->rune_cd == RUNE_SWIFT_TICKS - 1 && heard(sound));
    printf("PASS  %s respects 90 combat ticks, pause and held resume\n", rune_name(rune));
}

static void rune_effects(void)
{
    Monster *m = &w->mon[2];
    charged_pair(RN_FROST, 10);
    assert(m->freeze && m->windup == 6 && visible(FX_NOVA) && !visible(FX_BOLT));
    game_render(&game);
    hold(0, m->freeze - 1);
    assert(m->freeze == 1 && m->windup == 6);
    step(0);
    assert(!m->freeze && m->windup == 12);
    step(0);
    assert(m->windup == 11);
    charged_pair(RN_THUNDER, 10);
    assert(!m->freeze && m->windup == 5 && m->hp < m->max_hp && visible(FX_BOLT));
    game_render(&game);
    charged_pair(RN_THUNDER, PRACTICE_CHAIN_RADIUS);
    assert(m->hp < m->max_hp && visible(FX_BOLT));
    charged_pair(RN_THUNDER, PRACTICE_CHAIN_RADIUS + 1);
    assert(m->hp == m->max_hp && !visible(FX_BOLT) && visible(FX_SKYBOLT));
    second(RN_THUNDER);
    w->mon[1].x = w->h.x + FX(16);
    m->x = w->mon[1].x + FX(32);
    m->y = w->mon[1].y = w->h.y;
    w->cell[6][9] = CELL_WALL;
    step(BTN_SKILL1);
    assert(heard(SND_CAST_LIGHTNING) && !visible(FX_BOLT) && m->hp == m->max_hp);
    puts("PASS  Frost holds a live warning, Thunder chains at 44 but not 45 or through a wall");
}

static void potion_refill(void)
{
    int i;
    first_clear();
    assert(w->h.potions == 1 && !game.potion_refilled);
    init();
    step(BTN_OK);
    step(0);
    for (i = 0; i < 170 && w->h.hp == w->st.max_hp; i++)
        step(BTN_SKILL1);
    assert(w->h.hp < w->st.max_hp);
    step(BTN_POTION);
    assert(w->h.potion_cd && !w->h.potions && heard(SND_POTION));
    hold(BTN_SKILL1, 90);
    assert(game.arena == ARENA_CHOICE && w->h.potions == 1 && !w->h.potion_cd && game.potion_refilled);
    hold(0, 120);
    assert(w->h.potions == 1);
    step(BTN_BACK);
    step(0);
    for (i = 0; i < 200 && w->h.hp == w->st.max_hp; i++)
        step(BTN_SKILL1);
    double hp = w->h.hp;
    step(BTN_POTION);
    assert(w->h.hp > hp && !w->h.potions);
    step(BTN_BACK);
    step(0);
    step(BTN_OK);
    assert(!w->h.potions);
    hold(BTN_SKILL1, 310);
    assert(game.arena == ARENA_WON && !w->h.potions);
    step(BTN_OK);
    ready();
    assert(!game.potion_refilled && w->h.potions == 1 && !w->h.potion_cd);
    puts("PASS  spent potion refilled once, no stacking or farming, clean rematch");
}

static void mouse_release(void)
{
    int i;
    double hp;
    fx x;
    init();
    /* Navigate the fresh title with directions and confirm. Continue and
     * Load are disabled. Cycle Language once, then return to Play. */
    step(BTN_DOWN);
    step(0);
    step(BTN_DOWN);
    step(0);
    step(BTN_OK);
    assert(lang_get() == LANG_ZHS);
    game_render(&game);
    step(BTN_UP);
    step(0);
    step(BTN_UP);
    step(BTN_OK);
    ready();
    step(0);
    click(200, 104, 7);
    x = w->h.x;
    hold(0, 8);
    assert(w->h.x == x && x > cell_center(7) && !w->hs.hits);
    for (i = 0; i < 60 && !w->hs.hits; i++)
        click(FX_TO_INT(w->mon[0].x), FX_TO_INT(w->mon[0].y), 1);
    assert(w->hs.hits == 1);
    hp = w->mon[0].hp;
    hold(0, MANUAL_HOLD + 5);
    assert(w->mon[0].hp == hp && game.arena == ARENA_FIGHT);
    step(BTN_OK);
    step(0);
    click(160, 132, 1);
    assert(game.state == GS_TITLE && !w->practice);
    lang_set(LANG_EN);
    puts("PASS  title navigation, Chinese Play, release cancels chase and damage");
}

static void mouse_skip(void)
{
    init();
    click(160, 82, 1);
    step(0);
    click(200, 104, 100);
    assert(game.arena == ARENA_CHOICE);
    step(0);
    hold(BTN_MOUSE_R, 30);
    assert(game.arena == ARENA_READY && !game.sparring.rune_eff);
    step(0);
    step(BTN_MOUSE_R);
    assert(game.arena == ARENA_PAUSED);
    step(0);
    click(160, 108, 20);
    assert(game.arena == ARENA_READY && !w->h.dodge_cd);
    step(0);
    step(BTN_MOUSE_R);
    step(0);
    hold(BTN_MOUSE_R, 20);
    assert(game.state == GS_TITLE && !game.quit);
    puts("PASS  mouse-only skip, pause, held resume and exit");
}

static void mouse_run(void)
{
    int i;
    init();
    click(160, 82, 5);
    ready();                               /* held title click cannot attack */
    step(0);
    click(200, 104, 100);
    assert(game.arena == ARENA_CHOICE && w->h.x > cell_center(7));
    step(0);
    click(219, 100, 1);
    assert(game.sparring.rune_eff == RN_THUNDER);
    step(0);
    for (i = 1; i <= 2; i++)
        if (w->mon[i].alive) {
            click(FX_TO_INT(w->mon[i].x), FX_TO_INT(w->mon[i].y), 200);
            step(0);
        }
    assert(game.arena == ARENA_WON);
    click(160, 108, 2);
    ready();
    puts("PASS  pointer Play, chase, attack, rune selection, win and replay");
}

/* Raw XInput masks use the same decoder as the Windows poller. */
static void pad(uint16_t mask, int n)
{
    uint32_t raw = pad_bits(mask, 0, 0, 0, 0);
    hold(raw ? raw | INPUT_FROM_PAD : 0, n);
}

static void focus_loss(void)
{
    init();
    step(BTN_OK);
    step(BTN_RIGHT);
    for (int i = 0; i < 180 && !w->mon[0].windup; i++) step(0);
    int tick = w->tick, warning = w->mon[0].windup;
    assert(warning);
    hold(INPUT_BACKGROUND, 900);
    assert(game.arena == ARENA_PAUSED && w->tick == tick && w->mon[0].windup == warning);
    click(160, 108, 30);
    assert(game.arena == ARENA_PAUSED);
    step(0);
    pad(PAD_A, 1);
    assert(game.arena == ARENA_FIGHT && w->tick == tick);
    step(0);
    assert(w->tick == tick + 1 && w->mon[0].windup == warning - 1);
    first_clear();
    hold(INPUT_BACKGROUND, 100);
    pad(PAD_A | PAD_DOWN, 30);
    assert(game.arena == ARENA_CHOICE && !game.flanks);
    step(0);
    pad(PAD_A, 1);
    assert(game.arena == ARENA_READY);
    puts("PASS  background freezes warning, refocus click and held choice ignored, fresh A resumes");
}

static void opening_lesson(void)
{
    for (int device = 0; device < 3; device++) {
        init();
        if (device == 2) pad(PAD_A, 1);
        else if (device == 1) click(160, 82, 1);
        else step(BTN_OK);
        step(0);
        ready();
        if (device == 2) pad(PAD_RIGHT, 1);
        else step(BTN_RIGHT);
        for (int i = 0; i < 180 && !w->mon[0].windup; i++) step(0);
        assert(w->mon[0].windup && !game.stepped_clear && !game.first_reply_t);
        game_render(&game);
        if (!device) {
            hold(0, w->mon[0].windup);
            assert(game.first_reply_t && !game.stepped_clear && w->h.hp < w->st.max_hp);
            game_render(&game);
            for (int i = 0; i < 180 && !w->mon[0].windup; i++) step(0);
            assert(w->mon[0].windup);
        }
        int ticks_left = w->mon[0].windup;
        if (device == 2) pad(PAD_LEFT, ticks_left);
        else if (device == 1) click(65,104,ticks_left);
        else hold(BTN_LEFT,ticks_left);
        assert(game.first_reply_t > 0 && game.stepped_clear && !w->perfect_dodges);
        assert(game.pad_active == (device == 2));
        game_render(&game);
        hold(0,30);
        assert(!game.first_reply_t);
        hold(0,800);
        assert(game.arena == ARENA_LOST);
        step(BTN_OK);
        ready();
        assert(game.stepped_clear && !game.first_reply_t);
    }
    puts("PASS  cold keyboard, mouse and pad: ring, hit, walk clear, counter, hide on rematch");
}

static void encounter_choice(void)
{
    const int runes[] = { RN_NONE, RN_FROST, RN_THUNDER };
    for (int n = 0; n < 3; n++) {
        int rune = runes[n];
        first_clear();
        assert(!game.flanks);
        hold(BTN_DOWN, 25);
        assert(game.flanks && game.arena == ARENA_CHOICE);
        step(0);
        step(BTN_UP);
        assert(!game.flanks);
        step(0);
        click(190, 221, 1);
        step(0);
        assert(game.flanks && game.arena == ARENA_CHOICE);
        game_render(&game);
        if (rune == RN_THUNDER) {
            step(BTN_RIGHT);
            step(0);
        }
        step(rune ? BTN_OK : BTN_BACK);
        int tick = w->tick;
        hold(0, 60);
        assert(game.arena == ARENA_READY && w->tick == tick && w->h.hp == w->st.max_hp);
        assert(game.sparring.rune_eff == rune && w->nmon == 3);
        assert(w->mon[1].type == MT_SKELETON && w->mon[2].type == MT_SKELETON);
        assert(w->mon[1].x < w->h.x && w->mon[2].x > w->h.x);
        for (int i = 0; i < 150 && !w->rune_cd; i++)
            step(BTN_SKILL1);
        if (rune == RN_FROST)
            assert(w->mon[1].freeze && visible(FX_NOVA));
        if (rune == RN_THUNDER) {
            assert(visible(FX_SKYBOLT) && !visible(FX_BOLT));
            assert(w->mon[1].hp < w->mon[1].max_hp && w->mon[2].hp == w->mon[2].max_hp);
        }
        hold(BTN_SKILL1, 300);
        assert(game.arena == ARENA_WON && w->kills == 3 && !w->perfect_dodges);
        printf("PASS  flanks %s at tick %d, %.0f HP, no dodge or potion\n",
               rune ? rune_name(rune) : "BASIC", w->tick, w->h.hp);
        step(0);
        pad(PAD_A, 1);
        ready();
        pad(0, 1);
        pad(PAD_X, 160);
        assert(game.arena == ARENA_CHOICE && game.flanks);
        pad(PAD_UP, 30);
        assert(!game.flanks);
        pad(PAD_DOWN, 30);
        assert(game.flanks);
        pad(PAD_UP, 1);
        pad(PAD_B, 1);
        pad(0, 1);
        assert(game.arena == ARENA_READY && w->mon[2].type == MT_GOLEM);
        pad(PAD_X, 400);
        assert(game.arena == ARENA_WON && !w->perfect_dodges);
    }
}

/* Physical input is substituted only at the platform boundary. */
static void seal_payoff(void)
{
    int cadence[2];
    for (int take = 0; take < 2; ++take) {
        first_clear();
        step(BTN_DOWN);
        step(0);
        step(BTN_BACK);
        step(0);
        if (take) hold(BTN_LEFT, 17);
        double hits = w->hs.hits;
        for (int i = 0; i < 150 && w->hs.hits == hits; i++) step(BTN_SKILL1);
        assert(w->hs.hits > hits);
        cadence[take] = w->h.atk_cd;
    }
    assert(cadence[1] < cadence[0]);
    second(RN_NONE);
    hold(BTN_UP, 17);
    double shield = w->h.barrier;
    for (int i = 0; i < 140 && w->h.barrier == shield; i++) step(0);
    assert(w->h.barrier > 0 && w->h.barrier < shield && w->h.hp == w->st.max_hp);
    printf("PASS  attack cooldown %d -> %d ticks, ward absorbed %.1f damage\n",
           cadence[0], cadence[1], shield - w->h.barrier);
}

static void link_actions(void)
{
    enum { KEYS, MOUSE, PAD };
    for (int device=KEYS; device<=PAD; ++device) {
        for (int rush=0; rush<=1; ++rush) {
            second(RN_NONE);
            fx x = w->h.x, near_x = w->mon[2].x;
            double hits = w->hs.hits;
            if (device == MOUSE) click(rush ? 282 : 28,181,5);
            else if (device == PAD) pad(rush ? PAD_LB : PAD_Y,5);
            else hold(BTN_SKILL1 << (rush ? 2 : 1),5);
            assert(game.arena == ARENA_FIGHT && !w->link_ticks);
            assert(w->link_cd == PRACTICE_LINK_CD-4 && w->hs.hits == hits);
            assert(visible(FX_DASH));
            game_render(&game);
            if (rush) {
                assert(w->h.x > x+FX(32) && w->mon[2].x >= near_x-FX(9));
                assert(!w->mon[2].stun && !w->h.dodge_t);
            } else {
                assert(w->h.x == x && w->mon[1].stun && w->mon[2].stun);
                for (int i=1; i<=2; ++i)
                    assert(dist_px(x,w->h.y,w->mon[i].x,w->mon[i].y) <= 18);
            }
            int cd = w->link_cd;
            step(0);
            step(BTN_SKILL1 << (rush ? 1 : 2));
            assert(!w->link_ticks && w->link_cd == cd-2);
            printf("PASS  %s %s, hero %d -> %d, enemies %d and %d, shared cooldown\n",
                   device==PAD?"pad":device==MOUSE?"mouse":"keys", rush?"rush":"pull",
                   FX_TO_INT(x),FX_TO_INT(w->h.x),FX_TO_INT(w->mon[1].x),FX_TO_INT(w->mon[2].x));
            hold(0,1200);
            assert(game.arena == ARENA_LOST);
            if (device == MOUSE) click(160,108,1);
            else if (device == PAD) pad(PAD_A,1);
            else step(BTN_OK);
            step(0);
            assert(game.arena == ARENA_READY && !w->link_ticks && !w->link_cd);
            if (device == MOUSE) click(28,181,1);
            else if (device == PAD) pad(PAD_Y,1);
            else step(BTN_SKILL1 << 1);
            if (device == MOUSE) {
                step(0);
                for (int i=1; i<=2 && game.arena == ARENA_FIGHT; ++i) {
                    if(w->mon[i].alive)
                        click(FX_TO_INT(w->mon[i].x),FX_TO_INT(w->mon[i].y),160);
                    step(0);
                }
            } else if (device == PAD) pad(PAD_X,420);
            else hold(BTN_SKILL1,420);
            assert(game.arena == ARENA_WON);
        }
    }
    second(RN_NONE);
    step(BTN_SKILL1 << 2);
    assert(w->link_ticks == 4);
    step(BTN_LEFT|BTN_DODGE);
    assert(!w->link_ticks && w->h.dodge_t);
    hold(0,11);
    assert(!w->link_ticks && !w->h.dodge_t);
    second(RN_NONE);
    for (int y=3; y<=9; ++y) w->cell[y][9] = CELL_WALL;
    step(BTN_SKILL1 << 1);
    assert(!w->link_cd && !w->link_ticks);
    second(RN_NONE);
    w->mon[1].x = w->h.x + FX(9);
    w->mon[1].y = w->h.y;
    step(BTN_SKILL1 << 2);
    assert(!w->link_cd && !w->link_ticks);
    step(0);
    input.mouse = true;
    input.mx = FX_TO_INT(w->mon[2].x);
    input.my = FX_TO_INT(w->mon[2].y);
    step(BTN_MOUSE_L | BTN_RIGHT | (BTN_SKILL1 << 2));
    assert(w->rush_to == 2 && w->link_ticks == 4 && w->h.x > FX(130));
    puts("PASS  held click rush while strafing, close and blocked casts spend nothing");
    puts("PASS  link retry, no forced motion after dodge");
}

static void formation_retry(void)
{
    enum { KEYS, MOUSE, PAD };
    for (int device = KEYS; device <= PAD; ++device)
    for (int flank = 0; flank <= 1; ++flank) {
        bool mouse = device == MOUSE;
        uint32_t ok = device == PAD ? pad_bits(PAD_A,0,0,0,0) | INPUT_FROM_PAD : BTN_OK;
        uint32_t hit = device == PAD ? pad_bits(PAD_X,0,0,0,0) | INPUT_FROM_PAD : BTN_SKILL1;
        init();
        if (mouse) click(160,82,1);
        else step(ok);
        step(0);
        if (mouse) click(200,104,165);
        else hold(hit,165);
        assert(game.arena == ARENA_CHOICE);
        step(0);
        if (mouse) click(150,flank ? 224 : 196,1);
        else if (device == PAD) pad(flank ? PAD_DOWN : PAD_UP,1);
        else step(flank ? BTN_DOWN : BTN_UP);
        step(0);
        if (flank) {
            if (device == PAD) pad(PAD_RIGHT,1);
            else if (!mouse) step(BTN_RIGHT);
            step(0);
        }
        if (mouse) click(flank ? 222 : 94,108,1);
        else step(ok);
        step(0);
        int tick = w->tick;
        assert(w->practice_mark == (flank ? MARK_HASTE : MARK_WARD));
        if (mouse) click(w->mark_x,w->mark_y,21);
        else if (device == PAD) pad(flank ? PAD_LEFT : PAD_UP,17);
        else hold(flank ? BTN_LEFT : BTN_UP,17);
        assert(!w->practice_mark);
        if (flank) assert(w->h.haste_t > 125);
        else assert(w->h.barrier >= w->st.max_hp * .25);
        game_render(&game);
        hold(0, 1200);
        assert(game.arena == ARENA_LOST && !w->practice_mark);
        game_render(&game);
        step(0);
        if (mouse) click(160,108,45);
        else hold(ok | hit,45);
        assert(game.arena == ARENA_READY && game.flanks == flank && w->tick == tick);
        assert(game.sparring.rune_eff == (flank ? RN_THUNDER : RN_FROST));
        assert(!w->mon[0].alive && w->mon[1].alive && w->mon[2].alive && w->kills == 1);
        assert(!w->h.haste_t && !w->h.barrier && w->h.hp == w->st.max_hp && w->h.potions == 1);
        assert(!w->h.attack_t && !w->h.dodge_cd && !w->h.potion_cd && !w->rune_cd && !w->hs.hits);
        assert(w->practice_mark && !w->ctl.dest && w->ctl.target == -1);
        step(0);
        if (mouse) {
            for (int i = 1; i <= 2; i++) {
                if (w->mon[i].alive)
                    click(FX_TO_INT(w->mon[i].x), FX_TO_INT(w->mon[i].y), 260);
                step(0);
            }
        } else hold(hit,400);
        assert(game.arena == ARENA_WON && !w->perfect_dodges);
        step(0);
        if (mouse) click(160,108,1);
        else step(ok);
        ready();
        assert(game.start_right && !w->practice_mark);
        printf("PASS  %s %s seal, defeat, held retry, retained rune, victory, full replay\n",
               mouse ? "mouse" : device == PAD ? "pad" : "keys", flank ? "haste" : "ward");
    }
}

static void pad_run(void)
{
    assert(!pad_bits(0, 16000, -16000, 100, 100));
    assert(pad_bits(0, 16001, -16001, 101, 101) ==
           (BTN_RIGHT | BTN_DOWN | (BTN_SKILL1 << 4) | (BTN_SKILL1 << 5)));
    assert(pad_bits(0x0040, 0, 0, 0, 0) == BTN_POTION);
    init();
    pad(PAD_DOWN, 1);
    pad(0, 1);
    pad(PAD_UP, 1);
    assert(game.pad_active);
    game_render(&game);
    pad(PAD_A, 30);
    ready();
    pad(0, 1);
    hold(pad_bits(0, 20000, 0, 0, 0) | INPUT_FROM_PAD, 5);
    assert(w->h.x > cell_center(7));
    pad(PAD_B, 1);
    assert(w->h.dodge_cd && game.arena == ARENA_FIGHT);
    pad(PAD_START, 28);
    assert(game.arena == ARENA_PAUSED && !game.title_action);
    pad(PAD_DOWN, 25);
    assert(game.title_action);
    pad(PAD_UP, 20);
    assert(!game.title_action);
    pad(PAD_A, 25);
    assert(game.arena == ARENA_FIGHT);
    pad(PAD_X, 220);
    assert(game.arena == ARENA_CHOICE && game.rune_pick_arena == 0);
    pad(PAD_RIGHT | PAD_X, 36);
    assert(game.arena == ARENA_CHOICE && game.rune_pick_arena == 1);
    game_render(&game);
    pad(PAD_RIGHT | PAD_X | PAD_A, 40);
    assert(game.arena == ARENA_READY && game.sparring.rune_eff == RN_THUNDER);
    assert(w->h.x == cell_center(7) && w->h.hp == w->st.max_hp);
    pad(0, 1);
    pad(PAD_X, 400);
    assert(game.arena == ARENA_WON && !game.title_action);
    game_render(&game);
    pad(PAD_A | PAD_X, 30);
    ready();
    pad(0, 1);
    pad(PAD_X, 1);
    pad(0, 850);
    assert(game.arena == ARENA_LOST && game.pad_active);
    pad(PAD_A, 35);
    ready();
    pad(0, 1);
    pad(PAD_A, 1);
    pad(PAD_DOWN, 24);
    pad(PAD_A, 26);
    assert(game.state == GS_TITLE && !game.quit);
    pad(0, 1);
    pad(PAD_A, 1);
    pad(0, 1);
    pad(PAD_START, 1);
    pad(PAD_B, 25);
    assert(game.state == GS_TITLE && !game.quit);
    step(BTN_OK);
    ready();
    assert(!game.pad_active);
    step(BTN_RIGHT);
    assert(w->h.x > cell_center(7));
    puts("PASS  XInput samples: title, stick, roll, pause, held rune choice, win/loss rematch, menu, keyboard return");
}

static bool heal_drawn(void)
{
    game_render(&game);
    return fb[220 * GFX_S * FB_W + 14 * GFX_S] == RGB565(255, 202, 105);
}

static void take_hits(void)
{
    step(BTN_RIGHT);
    for (int i = 0; i < 600 && w->h.hp > w->st.max_hp / 2; i++) {
        assert(game.recovery_t <= 0);
        step(0);
    }
    assert(game.arena == ARENA_FIGHT && w->h.hp <= w->st.max_hp / 2);
}

static void heal_prompt(void)
{
    for (int run = 0; run < 3; run++) {
        init();
        step(BTN_OK);
        take_hits();
        assert(game.recovery_t == 3 * TICK_HZ && heal_drawn());
        double hp = w->h.hp;
        step(BTN_BACK);
        hold(0, 4 * TICK_HZ);
        assert(!heal_drawn() && game.recovery_t == 3 * TICK_HZ);
        step(BTN_OK);
        assert(heal_drawn() && w->h.hp == hp);
        if (run == 2) {
            hold(0, 3 * TICK_HZ);
            assert(!game.recovery_t && !heal_drawn() && w->h.hp <= hp && w->h.potions);
            for (int i = 0; i < 600 && game.arena == ARENA_FIGHT; i++) {
                step(0);
                assert(!game.recovery_t);
            }
            assert(game.arena == ARENA_LOST && !heal_drawn());
            step(BTN_OK);
            ready();
            continue;
        }
        if (run == 0)
            step(BTN_POTION);
        else
            pad(PAD_LS, 1);
        assert(heard(SND_POTION) && w->h.hp > hp && !w->h.potions && !heal_drawn());
        printf("PASS  %s potion %.0f -> %.0f HP after taking hits\n", run ? "stick" : "Q", hp, w->h.hp);
        hold(BTN_SKILL1, 160);
        assert(game.arena == ARENA_CHOICE && game.potion_refilled && !game.recovery_t);
        step(BTN_BACK);
        take_hits();
        assert(w->h.potions && !game.recovery_t && !heal_drawn());
    }
    init();
    step(BTN_OK);
    step(BTN_RIGHT);
    for (int i = 0; i < 300 && w->h.hp == w->st.max_hp; i++)
        step(0);
    step(BTN_POTION);
    assert(!w->h.potions);
    take_hits();
    assert(!heal_drawn() && !w->h.potion_cd);
    puts("PASS  heal cue freezes unseen on pause, expires once, respects refill, empty charge and death");
}

static void window_sizes(bool saved)
{
    static const int windows[][2] = { {640,480}, {1280,720}, {1280,960}, {1920,1080} };
    for (int i = 0; i < ARRAY_LEN(windows); i++) {
        int cw = windows[i][0], ch = windows[i][1], s, x, y, mx, my;
        layout(cw, ch, &s, &x, &y);
        assert(s >= 1 && x >= 0 && y >= 0 && x + FB_W * s <= cw && y + FB_H * s <= ch);
        assert(!view_pointer(x - 1, y + 1, s, x, y, &mx, &my));
        assert(!view_pointer(x + FB_W * s, y, s, x, y, &mx, &my));
        assert(!view_pointer(x, y + FB_H * s, s, x, y, &mx, &my));
        init();
        assert(game.has_save == saved && game.title_sel == (saved ? 1 : 0));
        lang_set(i % 2 ? LANG_ZHS : LANG_EN);
        game_render(&game);
        assert(view_pointer(cw / 2, y + 82 * GFX_S * s, s, x, y, &mx, &my));
        click(mx, my, 3);
        ready();
        take_hits();
        assert(heal_drawn());
        assert(view_pointer(x + 110 * GFX_S * s, y + 228 * GFX_S * s, s, x, y, &mx, &my));
        double hp = w->h.hp;
        click(mx, my, 1);
        assert(w->h.hp > hp && heard(SND_POTION) && !w->h.potions && !heal_drawn());
        step(0);
        step(BTN_BACK);
        step(0);
        assert(view_pointer(cw / 2, y + 133 * GFX_S * s, s, x, y, &mx, &my));
        click(mx, my, 3);
        assert(game.state == GS_TITLE && !game.quit);
        assert(game.title_sel == (saved ? 1 : 0));
        lang_set(LANG_EN);
    }
    printf("PASS  %s title, trial and return at four desktop viewport sizes\n", saved ? "existing" : "fresh");
}

/* Start with a real slot selected. Traverse the same outcome sequence with
 * each device, including skip on the mirrored opening and loss in wave two. */
static void saved_routes(void)
{
    enum { KEYS, MOUSE, PAD };
    for (int device = KEYS; device <= PAD; device++) {
        bool mouse = device == MOUSE;
        uint32_t ok = device == PAD ? pad_bits(PAD_A, 0, 0, 0, 0) | INPUT_FROM_PAD : BTN_OK;
        uint32_t hit = device == PAD ? pad_bits(PAD_X, 0, 0, 0, 0) | INPUT_FROM_PAD : BTN_SKILL1;
        uint32_t skip = device == PAD ? pad_bits(PAD_B, 0, 0, 0, 0) | INPUT_FROM_PAD : BTN_BACK;
        init();
        assert(game.title_sel == 1);
        if (mouse)
            click(160, 82, 3);
        else {
            if (device == PAD) pad(PAD_UP, 1);
            else step(BTN_UP);
            hold(ok, 3);
        }
        for (int run = 0; run < 2; run++) {
            ready();
            assert(game.start_right == (run == 1));
            step(0);
            if (mouse) click(FX_TO_INT(w->mon[0].x), 104, 160);
            else hold(hit, 160);
            assert(game.arena == ARENA_CHOICE);
            step(0);
            if (mouse) {
                if (run) hold(BTN_MOUSE_R, 20);
                else click(90, 100, 20);
            } else
                hold(run ? skip : ok, 20);
            assert(game.arena == ARENA_READY && !w->h.dodge_cd && !w->rune_cd);
            assert(game.sparring.rune_eff == (run ? RN_NONE : RN_FROST));
            step(0);
            if (run) {
                if (mouse) click(145, 104, 1);
                else step(hit);
                hold(0, 800);
                assert(game.arena == ARENA_LOST && w->kills == 1 && !w->rune_cd);
            } else {
                if (mouse) {
                    for (int i = 1; i <= 2; i++) {
                        if (w->mon[i].alive)
                            click(FX_TO_INT(w->mon[i].x), FX_TO_INT(w->mon[i].y), 250);
                        step(0);
                    }
                } else
                    hold(hit, 400);
                assert(game.arena == ARENA_WON && w->kills == 3);
            }
            assert(!game.title_action && game.pad_active == (device == PAD));
            game_render(&game);
            step(0);
            if (mouse) click(160, 108, 20);
            else hold(ok, 20);
        }
        assert(game.arena == ARENA_READY && game.start_right && !game.sparring.rune_eff);
        assert(w->kills == 1 && w->nmon == 3 && w->h.hp == w->st.max_hp);
        step(0);
        if (mouse) step(BTN_MOUSE_R);
        else step(ok);
        assert(game.arena == ARENA_PAUSED);
        step(0);
        if (mouse) click(160, 132, 3);
        else {
            if (device == PAD) pad(PAD_DOWN, 1);
            else step(BTN_DOWN);
            hold(ok, 3);
        }
        assert(game.state == GS_TITLE && game.title_sel == 1 && !game.quit);
        printf("PASS  saved %s route: Frost win, retry, skip, loss, retry, exit to Continue\n",
               mouse ? "mouse" : device == PAD ? "pad" : "keyboard");
    }
}

static void launch(bool existing)
{
    runner_saved = existing;
    frames = ticks = runner_kills = 0;
    assert(run_game() == 0);
    assert(frames > 400 && runner_kills == 3);
    gfx_bind(fb);
}

static void save_and_runner(void)
{
    static Profile saved, loaded, original;
    launch(false);
    assert(!fopen(slot, "rb") && !fopen(path, "rb"));
    puts("PASS  cold run_game launch, Enter to manual victory, no save created");
    prog_new(&saved, 222, CLASS_ROGUE);
    saved.gold = 123456;
    saved.save_time = 100000;
    assert(save_write(&saved, slot) == SAVE_OK);
    assert(save_write(&saved, "baseline.sav") == SAVE_OK);
    init();
    assert(game.has_save && game.p.gold == saved.gold);
    original = game.p;
    step(BTN_UP);
    step(0);
    step(BTN_OK);
    ready();
    clear(RN_THUNDER);
    game_save(&game, 888888);
    assert(memcmp(&game.p, &original, sizeof original) == 0);
    step(0);
    step(BTN_BACK);
    step(0);
    step(BTN_BACK);
    assert(game.state == GS_TITLE && !w->practice);
    assert(save_load(&loaded, slot) == SAVE_OK && loaded.save_time == saved.save_time);
    saved_routes();
    window_sizes(true);
    launch(true);
    assert(save_load(&loaded, slot) == SAVE_OK && loaded.gold == saved.gold &&
           loaded.save_time == saved.save_time && loaded.total_kills == saved.total_kills);
    puts("PASS  existing slot, replay, exit, run_game through three kills and window close");
}

int main(void)
{
    assert(sprites_init());
    gfx_bind(fb);
    manual_and_loss();
    focus_loss();
    opening_lesson();
    contact();
    recovery();
    clear(RN_FROST);
    clear(RN_THUNDER);
    clear(RN_NONE);
    seal_payoff();
    link_actions();
    formation_retry();
    encounter_choice();
    rematches();
    aimed_strafe();
    heavy();
    rune_effects();
    rune_timing(RN_FROST);
    rune_timing(RN_THUNDER);
    potion_refill();
    mouse_release();
    mouse_skip();
    mouse_run();
    pad_run();
    heal_prompt();
    window_sizes(false);
    save_and_runner();
    return 0;
}
