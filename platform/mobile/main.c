/* Import-free WASI reactor. Only disposable mobile encounters are reachable. */
#include "game/game.h"
#include "game/runes.h"
#include "touch.h"
#include "game/world_int.h"
#include "core/platform.h"
#include "core/sound.h"
#include "i18n/i18n.h"
#include <string.h>
#include <math.h>

static Game g;
static bool trial_room;
static Input in;

static int sounds;
static int release_tick[MAX_MON];
/* Feedback lives only in the active chapter room. No input is queued. */
enum { DRANK = 1, FULL_LIFE, EMPTY_FLASK };
static int flask_result, flask_until;
static bool reduced;

/* A short trail over actual health removed. Keep slot history in the
 * simulation clock so pause, skipped frames and a dead neighbour are safe. */
enum { CHIP_HOLD = 3, CHIP_FADE = 5 };
static struct {
    double before, lost;
    int tick;
} chip[MAX_MON];

/* Presentation odometer. Only integrate collision-resolved ground steps.
 * It never enters a profile, world snapshot, checkpoint or input decision. */
static struct {
    float distance, step;
    int dx, dy, weight;
} gait;

void plat_sound(int id, int volume) { if (id >= 0 && id < 30) sounds |= 1u << id; }
void plat_music(int track, int volume) {}
const char *plat_clock_desc(void) { return ""; }
const char *plat_name(void) { return "MOBILE"; }
const char *const *plat_control_lines(void) { return NULL; }

#define API(name) __attribute__((export_name(#name))) int name
API(boot)(void)
{
    lang_set(LANG_EN);
    return 1;
}

API(start)(int heavy)
{
    trial_room = false;
    flask_result = flask_until = 0;
    memset(chip, 0, sizeof chip);
    memset(release_tick, 0, sizeof release_tick);
    memset(&gait, 0, sizeof gait);
    memset(&g, 0, sizeof g);
    input_init(&in);
    practice_start(&g);
    g.s.w.weapon_heavy = heavy == 1;
    g.sparring.low_power = reduced;
    sounds = 0;
    return 1;
}

/* Travel only within a disposable run. Safe areas have no monster slots.
 * Keep the simulation live after the last kill. No chapter encounter
 * spawns three foes, so it cannot reach the practice results menu. */
API(travel)(int encounter, int stay)
{
    World *w = &g.s.w;
    int heavy = w->weapon_heavy, rune = g.sparring.rune_eff, style = w->technique;
    fx x = w->h.x, y = w->h.y;
    if (encounter < 0 || encounter > 4)
        return 0;
    start(heavy);
    w->chapter = true;
    w->tower = encounter == 4;
    w->quota = 3;
    if (encounter == 1)
        return 1;
    g.sparring.rune_eff = rune;
    w->technique = style;
    w->nmon = 0;
    memset(w->mon, 0, sizeof w->mon);
    if (stay) {
        w->h.x = x;
        w->h.y = y;
    } else {
        w->h.x = cell_center(encounter == 3 ? 12 : 5);
        w->h.face = encounter == 3 ? -1 : 1;
    }
    if (encounter) {
        /* Split pursuit, a line across the bridge, then the sentinel
         * defending the tower. Start well clear of the player. */
        static const int post[][4] = {{11,4,11,8}, {8,6,7,6}, {11,7,12,5}};
        const int *pos = post[encounter - 2];
        for (int i = 0; i < 2; i++) {
            bool guard = i == 1 && encounter != 2;
            spawn_monster(w, guard ? MT_GOLEM : MT_SKELETON, pos[2*i], pos[2*i+1], false, false);
            Monster *m = &w->mon[i];
            m->face = -w->h.face;
            m->aggro = 1;
            m->hp = m->max_hp = guard ? (encounter == 4 ? 86 : 56) : 40;
            m->dmg = guard ? 22 : 12;
        }
    }
    world_snapshot_positions(w);
    return 1;
}

/* Only load a fresh room. No serialized world, input, HP or combat clocks. */
API(resume_room)(int heavy, int encounter, int technique, int rune, int landmark)
{
    if ((heavy != 0 && heavy != 1) || encounter < 0 || encounter > 4 ||
        landmark < 0 || landmark > 2 || (landmark && encounter) ||
        technique < TOUCH_PLAIN || technique > TOUCH_RETURN ||
        (rune != RN_NONE && rune != RN_FROST && rune != RN_THUNDER) ||
        (rune && technique) || (encounter == 1 && (rune || technique)))
        return 0;
    start(heavy);
    g.sparring.rune_eff = rune;
    g.s.w.technique = technique;
    if (!travel(encounter, 0)) return 0;
    if (landmark) {
        /* Approach positions inside the bag and beacon interaction
         * circles. Saved data never supplies world coordinates. */
        World *w = &g.s.w;
        w->h.x = landmark == 1 ? FX(209) : FX(145);
        w->h.y = FX(84);
        world_snapshot_positions(w);
    }
    return 1;
}

static bool tower_won(void)
{
    World *w = &g.s.w;
    return trial_room && w->tower && w->kills == 2 && !w->h.dead_t;
}

/* Ordinary, earned wider field, or retry the defeated loadout. Sessions
 * are disposable. Chapter travel/resume always clears the trial flag. */
API(spar)(int heavy, int action)
{
    if ((action == 1 && !tower_won()) ||
        (action == 2 && !(trial_room && g.arena == ARENA_LOST)) ||
        action < 0 || action > 2)
        return 0;
    bool wide = action == 1 || (action == 2 && g.s.w.lamp.wide);
    start(heavy);
    travel(4, 0);
    trial_room = true;
    g.s.w.lamp.wide = wide;
    return 1;
}

API(claim)(void)
{
    World *w = &g.s.w;
    if (!w->chapter || g.arena != ARENA_FIGHT || w->nmon != 1 || w->kills != 1)
        return 0;
    input_init(&in);
    g.arena = ARENA_CHOICE;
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

/* A remnant of the wick, just ahead of the spawn. The same world-space
 * radius and centre drive the visible ring and the collision test. */
enum { WICK_X = 116, WICK_Y = 104, WICK_RADIUS = 11 };
static int wick_radius(const World *w)
{
    return w->tower && !w->wick_taken && w->kills < 2 ? WICK_RADIUS : 0;
}

/* Commands are consumed once, separate from held basic attacks. */
API(lamp)(int order, int step)
{
    World *w = &g.s.w;
    Lamp *l = &w->lamp;
    if (order < 0) {
        l->pending = l->order = 0;
        w->aimed = false;
        return 0;
    }
    if (!w->chapter || !w->nmon || w->kills >= w->nmon) return 0;
    if (!l->wind && !l->travel) l->step = step != 0;
    l->order = order >= LAMP_CAST && order <= LAMP_PAIR ? order : 0;
    return 1;
}

API(aim)(int x, int y)
{
    World *w = &g.s.w;
    w->aimed = w->chapter && (x || y);
    if (w->aimed)
        w->aim = (int)lround(atan2(y, x) * (32.0 / 3.141592653589793));
    return w->aimed;
}

API(tick)(int buttons, int x, int y)
{
    sounds = 0;
    World *w = &g.s.w;
    int old_x = w->cmd.mx, old_y = w->cmd.my;
    int roll = w->h.dodge_t, tick = w->tick, potions = w->h.potions;
    fx ox = w->h.x, oy = w->h.y;
    w->stick_x = CLAMP(x, -100, 100);
    w->stick_y = CLAMP(y, -100, 100);
    input_feed(&in, buttons);
    bool finishing[MAX_MON] = {false};
    for (int i = 0; i < w->nmon; ++i) {
        finishing[i] = w->mon[i].alive && w->mon[i].windup == 1;
        chip[i].before = w->mon[i].hp;
    }
    practice_tick(&g, &in);
    if (w->chapter && w->tick != tick && w->cmd.potion) {
        flask_result = w->h.potions < potions ? DRANK :
                       w->h.potions ? FULL_LIFE : EMPTY_FLASK;
        flask_until = w->tick + 24;
    }
    for (int i = 0; i < w->nmon; ++i) {
        const Monster *m = &w->mon[i];
        if (w->chapter && m->alive && chip[i].before > m->hp) {
            chip[i].lost = (chip[i].before - m->hp) / m->max_hp;
            chip[i].tick = w->tick;
        }
        if (finishing[i] && m->alive && !m->windup && m->atk_cd == mon_defs[m->type].atk_ticks)
            release_tick[i] = w->tick;
    }
    /* At alpha=0 the desktop interpolator normally presents the previous
     * position. On input edges lead with 4/5 of the actual collision-tested
     * step. Keep smooth interpolation during sustained travel. */
    if (tick != w->tick) {
        int sx = w->h.x - ox, sy = w->h.y - oy;
        float length = sqrtf((float)sx*sx + (float)sy*sy) / FX_ONE;
        gait.step = !roll && !w->h.dodge_t && length <= 2.1f ? length : 0;
        if (gait.step > 0) {
            gait.distance = fmodf(gait.distance + gait.step, 24.f);
            gait.dx = sx;
            gait.dy = sy;
            gait.weight = MIN(3, gait.weight + 1);
        } else {
            gait.weight = MAX(0, gait.weight - 1);
        }
        if (wick_radius(w) && !w->h.dead_t) {
            int64_t a = w->h.x - FX_FROM_INT(WICK_X), b = w->h.y - FX_FROM_INT(WICK_Y);
            if (a*a + b*b <= (int64_t)FX_FROM_INT(WICK_RADIUS)*FX_FROM_INT(WICK_RADIUS)) {
                w->wick_taken = true;
                touch_ward(w, true);
            }
        }
        int dx = w->cmd.mx - old_x, dy = w->cmd.my - old_y;
        bool steer = (w->cmd.mx || w->cmd.my) &&
                     (dx * dx + dy * dy > 900 || w->cmd.mx * old_x + w->cmd.my * old_y <= 0);
        if ((!roll && (w->h.dodge_t || steer)) || (roll && !w->h.dodge_t)) {
            w->h.px += (w->h.x - w->h.px) * 4 / 5;
            w->h.py += (w->h.y - w->h.py) * 4 / 5;
        }
    }
    /* A killing blow can leave Thunder without any living target. */
    if (sounds & (1 << SND_CAST_LIGHTNING)) {
        bool struck = false;
        for (int i = 0; i < MAX_FX; i++)
            if (w->fx[i].alive && w->fx[i].kind == FX_SKYBOLT)
                struck = true;
        if (!struck) sounds &= ~(1 << SND_CAST_LIGHTNING);
    }
    return sounds;
}

API(motion)(int quiet)
{
    reduced = quiet != 0;
    g.sparring.low_power = reduced;
    return reduced;
}

/* Positions are ground-plane coordinates. The view owns height, meshes
 * and camera only. Each record is sixteen floats and ends at kind zero. */
static float scene[16 * (2 + 2 * MAX_MON + MAX_PROJ + MAX_FX)];
static float position(fx prev, fx now, int alpha)
{
    return (prev + (now - prev) * (alpha / 256.f)) / FX_ONE;
}

API(frame)(int alpha)
{
    const World *w = &g.s.w;
    const HeroRT *h = &w->h;
    float *v = scene;
    int target = touch_preview(w);
    alpha = CLAMP(alpha, 0, 256);
    v[0] = 1;
    v[1] = position(h->px, h->x, alpha);
    v[2] = position(h->py, h->y, alpha);
    v[3] = h->face;
    v[4] = h->moving;
    v[5] = w->sweep;
    v[6] = w->swing_face;
    v[7] = h->flash;
    v[8] = h->dead_t;
    v[9] = w->cmd.mx;
    v[10] = w->cmd.my;
    v[11] = h->dodge_vx;
    v[12] = h->dodge_vy;
    v[13] = h->atk_cd;
    v[14] = w->cmd.cast == 0;
    /* Subtract only the part still to be presented, including the
     * shortened interpolation on a direction change. */
    float dx = h->x / (float)FX_ONE - v[1], dy = h->y / (float)FX_ONE - v[2];
    v[15] = gait.distance - MIN(gait.step, sqrtf(dx*dx + dy*dy));
    v += 16;
    for (int i = 0; i < w->nmon; i++) {
        const Monster *m = &w->mon[i];
        if (!m->alive) continue;
        v[0] = m->type == MT_GOLEM ? 3 : 2;
        v[1] = position(m->px, m->x, alpha);
        v[2] = position(m->py, m->y, alpha);
        v[3] = m->hp / m->max_hp;
        v[4] = m->windup;
        v[5] = practice_reach(m);
        v[6] = practice_windup(m);
        v[7] = m->freeze;
        v[8] = m->weak_t;
        /* Gold diamonds identify the primary. A notch marks other bodies
         * in that exact sweep, never targets behind an obstruction. */
        v[9] = i == target ? 1 : w->chapter && touch_secondary(w, target, i) ? 2 : 0;
        v[10] = m->recoil_x * m->recoil_t / 3.f;
        v[11] = m->recoil_y * m->recoil_t / 3.f;
        v[12] = m->x != m->px || m->y != m->py;
        v[13] = m->flash;
        /* Initial monster cooldown is not an attack. A pose may launch
         * only after the previous step of this warning actually released. */
        v[14] = release_tick[i] > 0 ? CLAMP(5 + release_tick[i] - w->tick, 0, 5) : 0;
        v[15] = m->recoil_t;
        v += 16;
    }
    /* Append trails after the contiguous roster, referencing only live
     * records. The renderer uses the same projected bar as the actor. */
    int offset = 0;
    for (int i = 0; i < w->nmon; ++i) {
        if (!w->mon[i].alive) continue;
        offset += 16;
        int age = w->tick - chip[i].tick;
        if (chip[i].lost <= 0 || age >= CHIP_HOLD + CHIP_FADE) continue;
        v[0] = 11;
        v[1] = offset;
        v[2] = chip[i].lost;
        v[3] = CLAMP((CHIP_HOLD + CHIP_FADE - age) / (float)CHIP_FADE, 0, 1);
        v += 16;
    }
    for (int i = 0; i < MAX_PROJ; i++) {
        const Proj *b = &w->pj[i];
        if (!b->alive) continue;
        v[0] = 4;
        v[1] = position(b->px, b->x, alpha);
        v[2] = position(b->py, b->y, alpha);
        v[3] = b->returned;
        v[4] = (b->x - b->px) / (float)FX_ONE;
        v[5] = (b->y - b->py) / (float)FX_ONE;
        v += 16;
    }
    for (int i = 0; i < MAX_FX; i++) {
        const Effect *e = &w->fx[i];
        if (!e->alive) continue;
        switch (e->kind) {
        case FX_SPARK: v[0] = 5; break;
        case FX_SKYBOLT: v[0] = 6; break;
        case FX_NOVA: v[0] = 7; break;
        case FX_BOOM: v[0] = 8; break;
        case FX_HEAL: v[0] = 9; break;
        case FX_GIB: v[0] = 10; break;
        default: continue;
        }
        v[1] = e->x;
        v[2] = e->y + (e->kind == FX_SPARK ? 5 : 0);
        v[3] = e->r;
        v[4] = e->t;
        v[5] = e->dur;
        v[6] = e->x2;
        v[7] = e->y2;
        v += 16;
    }
    v[0] = 0;
    return (int)scene;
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
    case 24: return (int)ceil(w->h.barrier);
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
    case 34: return touch_next_links(w);
    case 35: return w->finisher && w->h.attack_t ? (w->weapon_heavy ? 2 : 1) : 0;
    case 36: return wick_radius(w);
    case 37: return WICK_X;
    case 38: return WICK_Y;
    case 39: return w->tower_impact ? MAX(0, 7 - (w->tick - w->tower_impact)) : 0;
    case 40: return w->impact_x;
    case 41: return w->impact_y;
    case 42: return w->tower && w->mon[1].alive ? w->mon[1].windup : 0;
    case 43: return w->wick_taken;
    case 44: return w->tower && w->mon[1].alive && w->mon[1].freeze;
    case 45: return w->aimed;
    case 46: return w->aim;
    case 47: return w->sweep;
    case 48: return w->lamp.throw_cd;
    case 49: return w->lamp.pulse_cd;
    case 50: return w->lamp.lift;
    case 51: return w->lamp.life;
    case 52: return w->lamp.wind;
    case 53: return w->lamp.after;
    case 54: return FX_TO_INT(w->lamp.x);
    case 55: return FX_TO_INT(w->lamp.y);
    case 56: return FX_TO_INT(w->lamp.from_x);
    case 57: return FX_TO_INT(w->lamp.from_y);
    case 58: return w->lamp.hit_count;
    case 59: return w->lamp.travel;
    case 60: return lamp_radius(&w->lamp);
    case 61: return w->lamp.pending;
    case 62: return w->lamp.step;
    case 63: return w->tower && w->mon[1].alive && w->lane == 1 && w->mon[1].windup;
    case 64: return FX_TO_INT(w->lane_x);
    case 65: return FX_TO_INT(w->lane_y);
    case 66: return FX_TO_INT(w->lane_x + w->lane_dx);
    case 67: return FX_TO_INT(w->lane_y + w->lane_dy);
    case 68: return LANE_HALF;
    case 69: return LANE_TICKS;
    case 70: return MAX(0, w->lane_end - w->tick);
    case 71: return w->lane;
    case 72: return w->lamp.x; /* subpixel landing and pulse origin */
    case 73: return w->lamp.y;
    case 74: return tower_won();
    case 75: return trial_room && w->lamp.wide;
    case 76: return w->tower && w->mon[1].alive ? MAX(0, w->lane_open_until - w->tick) : 0;
    case 77: return w->tower_impact && w->lane_end == w->tower_impact + 6 &&
                    w->tick < w->tower_impact + 7;
    case 78: return LANE_OPEN;
    case 79: return gait.dx;
    case 80: return gait.dy;
    case 81: return gait.weight;
    case 82: return touch_guard_hint(w);
    case 83: return BREAK_REACH;
    case 84: return !w->weapon_heavy && touch_next_links(w)
                    ? (TWIN_WINDOW - (w->tick - w->last_contact)) * 360 / TWIN_WINDOW : 0;
    case 85: return w->tick < flask_until ? flask_result : 0;
    case 86: return sentinel_inside(w);
    case 87: return w->tower && lamp_counter(w, &w->mon[1]);
    /* Only display a layer timer while that layer still has strength. */
    case 88: return w->h.barrier <= 0 ? 0 :
                    w->ward_split_t && w->h.barrier > w->ward_cap ? w->ward_split_t : w->h.barrier_t;
    case 89: return w->ward_split_t && w->h.barrier > w->ward_cap ?
                    (int)ceil(w->ward_cap) : 0;
    case 90: return MAX(0, w->ward_hit_until - w->tick);
    case 91: return w->ward_broken;
    case 92: return w->ward_dx;
    case 93: return w->ward_dy;
    case 94: {
        /* Overlapping attacks are independent. Never report the sentinel
         * strip as a circular threat or let a dead neighbour hold a bit. */
        int danger = 0;
        for (int i = 0; i < w->nmon; ++i) {
            const Monster *m = &w->mon[i];
            if (!m->alive || !m->windup || m->freeze) continue;
            if (w->tower && w->lane == 1 && m->type == MT_GOLEM) continue;
            if (practice_inside_circle(w, m))
                danger |= m->type == MT_GOLEM ? 2 : 1;
        }
        return danger;
    }
    default: return 0;
    }
}
