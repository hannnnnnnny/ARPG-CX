/* Import-free WASI reactor. Only the disposable practice room is reachable. */
#include "game/game.h"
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

API(start)(void)
{
    memset(&g, 0, sizeof g);
    input_init(&in);
    practice_start(&g);
    sounds = 0;
    return 1;
}

API(tick)(int buttons, int x, int y)
{
    sounds = 0;
    g.s.w.stick_x = CLAMP(x, -100, 100);
    g.s.w.stick_y = CLAMP(y, -100, 100);
    input_feed(&in, buttons);
    practice_tick(&g, &in);
    return sounds;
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
    default: return 0;
    }
}
