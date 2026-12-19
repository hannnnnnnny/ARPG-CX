/* Import-free WASI reactor. Only the disposable practice room is reachable. */
#include "game/game.h"
#include "touch.h"
#include "game/world_int.h"
#include "game/render.h"
#include "gfx/gfx.h"
#include "gfx/sprites.h"
#include "core/platform.h"
#include "i18n/i18n.h"
#include <string.h>

static Game g;
static Input in;
static uint16_t fb[FB_W * FB_H];
static int sounds;
static bool reduced;

void plat_sound(int id, int volume) { if (id >= 0 && id < 30) sounds |= 1u << id; }
void plat_music(int track, int volume) {}
const char *plat_clock_desc(void) { return ""; }
const char *plat_name(void) { return "MOBILE"; }
const char *const *plat_control_lines(void) { return NULL; }

#define API(name) __attribute__((export_name(#name))) int name
API(boot)(void)
{
    if (!sprites_init())
        return 0;
    gfx_bind(fb);
    lang_set(LANG_EN);
    return 1;
}

API(start)(int heavy)
{
    memset(&g, 0, sizeof g);
    input_init(&in);
    practice_start(&g);
    g.s.w.weapon_heavy = heavy == 1;
    g.sparring.low_power = reduced;
    sounds = 0;
    return 1;
}

/* The two techniques and plain route use the normal skip transition.
 * Original runes still go through the engine's left/right choice. */
API(technique)(int id)
{
    if (g.arena != ARENA_CHOICE || id < TOUCH_PLAIN || id > TOUCH_RETURN)
        return 0;
    g.s.w.technique = id;
    input_feed(&in, BTN_BACK);
    practice_tick(&g, &in);
    return g.arena == ARENA_READY;
}

API(tick)(int buttons, int x, int y)
{
    sounds = 0;
    World *w = &g.s.w;
    int old_x = w->cmd.mx, old_y = w->cmd.my;
    int roll = w->h.dodge_t, tick = w->tick;
    w->stick_x = CLAMP(x, -100, 100);
    w->stick_y = CLAMP(y, -100, 100);
    input_feed(&in, buttons);
    practice_tick(&g, &in);
    /* At alpha=0 the desktop interpolator normally presents the previous
     * position. On input edges lead with 4/5 of the actual collision-tested
     * step. Keep smooth interpolation during sustained travel. */
    if (tick != w->tick) {
        int dx = w->cmd.mx - old_x, dy = w->cmd.my - old_y;
        bool steer = (w->cmd.mx || w->cmd.my) &&
                     (dx * dx + dy * dy > 900 || w->cmd.mx * old_x + w->cmd.my * old_y <= 0);
        if ((!roll && (w->h.dodge_t || steer)) || (roll && !w->h.dodge_t)) {
            w->h.px += (w->h.x - w->h.px) * 4 / 5;
            w->h.py += (w->h.y - w->h.py) * 4 / 5;
        }
    }
    return sounds;
}

API(motion)(int quiet)
{
    reduced = quiet != 0;
    g.sparring.low_power = reduced;
    return reduced;
}

API(frame)(int alpha)
{
    render_set_alpha(alpha);
    render_world(&g.s.w, &g.sparring);
    return (int)fb;
}

API(readout)(int key)
{
    const World *w = &g.s.w;
    switch (key) {
    case 0: return g.arena;
    case 1: return (int)(w->h.hp + .5);
    case 2: return (int)(w->st.max_hp + .5);
    case 3: return w->kills;
    case 4: return w->h.dodge_cd;
    case 5: return w->h.potions;
    case 6: return g.sparring.rune_eff;
    case 7: return w->rune_cd;
    case 8: return FX_TO_INT(w->h.x);
    case 9: return FX_TO_INT(w->h.y);
    case 10: return w->hs.hits;
    case 11: return w->h.attack_t;
    case 12: return w->h.dodge_t;
    case 13: return g.rune_pick_arena;
    case 14: return w->tick;
    case 15: return FX_TO_INT(w->mon[0].x);
    case 16: return w->mon[0].windup;
    case 17: return w->mon[0].recoil_t;
    case 18: return w->technique;
    case 19: return w->breaks;
    case 20: return w->counters;
    case 21: return w->outward_hits;
    case 22: return w->return_hits;
    case 23: return w->nmon;
    case 24: return (int)w->h.barrier;
    case 25:
        for (int i = 0; i < w->nmon; i++)
            if (w->mon[i].alive && w->mon[i].weak_t) return 1;
        return 0;
    case 26: return w->pj[0].alive ? (w->pj[0].returned ? 2 : 1) : 0;
    case 27: return w->weapon_heavy;
    case 28: return w->blade_hand;
    case 29: return w->strike_count;
    case 30: return touch_weapon(w)->reach;
    case 31: return touch_weapon(w)->half_arc;
    case 32: return touch_weapon(w)->interval;
    case 33: return touch_weapon(w)->pose;
    default: return 0;
    }
}
