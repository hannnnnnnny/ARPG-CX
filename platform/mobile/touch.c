/* The thumb steers the feet. Each attack independently aims the blade.
 * Keep all touch-specific rules out of the campaign and desktop builds. */
#include "touch.h"
#include "game/runes.h"
#include "core/trig.h"
#include "core/sound.h"
#include "gfx/gfx.h"
#include <math.h>

const TouchWeapon *touch_weapon(const World *w)
{
    static const TouchWeapon twin = {38, 7, 6, 6, .80};
    static const TouchWeapon cleaver = {48, 12, 13, 10, 1.48};
    return w->weapon_heavy ? &cleaver : &twin;
}

static bool reachable(const World *w, const Monster *m)
{
    int64_t dx = m->x - w->h.x, dy = m->y - w->h.y;
    fx radius = FX_FROM_INT(touch_weapon(w)->reach);
    return m->alive && dx * dx + dy * dy <= (int64_t)radius * radius
        && body_line_clear(w, w->h.x, w->h.y, m->x, m->y, 1);
}

static bool in_sweep(const World *w, const Monster *m, int angle, bool finisher)
{
    const TouchWeapon *weapon = touch_weapon(w);
    int ux = isin(angle + 16), uy = isin(angle);
    int64_t dx = m->x - w->h.x, dy = m->y - w->h.y;
    int64_t dot = dx * ux + dy * uy, side = dx * uy - dy * ux;
    if (finisher)
        return !w->weapon_heavy || dot >= 0;
    return dot >= 0 && ABS(side) * isin(16 - weapon->half_arc) <= dot * isin(weapon->half_arc);
}

/* Evaluate only after the weapon's visibility and aim checks. */
static bool touch_break_ready(const World *w, const Monster *m)
{
    int64_t dx = m->x - w->h.x, dy = m->y - w->h.y;
    return w->technique == TOUCH_BREAK && !w->rune_cd && m->alive &&
           dx * dx + dy * dy <= (int64_t)FX(BREAK_REACH) * FX(BREAK_REACH);
}

/* Prefer an enemy ahead of the stick, but allow strafing away from a
 * solitary foe without losing aim. Never translate the hero to attack. */
static int select_target(const World *w, int links)
{
    int best = -1, score = 1000, i;
    for (i = 0; i < w->nmon; i++) {
        const Monster *m = &w->mon[i];
        if (reachable(w, m)) {
            bool finish = links == (w->weapon_heavy ? 1 : 2);
            if (w->aimed && !in_sweep(w, m, w->aim, finish))
                continue;
            int d = dist_px(w->h.x, w->h.y, m->x, m->y);
            if ((m->x - w->h.x) * w->cmd.mx + (m->y - w->h.y) * w->cmd.my < 0)
                d += 12;
            /* Retreating must not lose a ready Break to a distant body.
             * A committed warning wins even over a closer idle foe. */
            if (touch_break_ready(w, m))
                d -= m->windup ? 120 : 60;
            if (d < score) {
                best = i;
                score = d;
            }
        }
    }
    return best;
}

int touch_target(const World *w)
{
    return select_target(w, touch_links(w));
}

int touch_preview(const World *w)
{
    return select_target(w, touch_next_links(w));
}

int touch_guard_hint(const World *w)
{
    if (w->technique != TOUCH_BREAK || w->rune_cd || w->h.dodge_t) return GUARD_NONE;
    int i = touch_preview(w);
    if (i < 0) return GUARD_NONE;
    const Monster *m = &w->mon[i];
    if (!touch_break_ready(w, m)) return GUARD_APPROACH;
    if (!m->windup) return GUARD_CLOSE;
    /* Heroes update before monsters. An equal timer wins. Empty swings
     * can connect immediately on entry, even with cooldown remaining. */
    if (!m->freeze && w->swing_face && w->h.atk_cd > m->windup)
        return GUARD_LATE;
    return GUARD_COUNTER;
}

static int strike_angle(const World *w, int dx, int dy)
{
    if (!dx && !dy) dx = w->h.face;
    return w->aimed ? w->aim : (int)lround(atan2(dy, dx) * (32.0 / 3.141592653589793));
}

bool touch_secondary(const World *w, int primary, int other)
{
    if (primary < 0 || primary == other || !reachable(w, &w->mon[other])) return false;
    const Monster *m = &w->mon[primary];
    int angle = strike_angle(w, m->x - w->h.x, m->y - w->h.y);
    return in_sweep(w, &w->mon[other], angle,
                    touch_next_links(w) == (w->weapon_heavy ? 1 : 2));
}

/* Twins can roll or circle for 0.9 s between contacts. The cleaver
 * can carry a charge until the next hit anywhere in the encounter.
 * Neither timer nor button release ever generates an attack. */
int touch_links(const World *w)
{
    return !w->chapter || (!w->weapon_heavy && w->tick - w->last_contact > TWIN_WINDOW) ? 0 : w->links;
}

/* world_tick increments before the next input can land. */
int touch_next_links(const World *w)
{
    if (!w->weapon_heavy && w->tick - w->last_contact >= TWIN_WINDOW) return 0;
    return touch_links(w);
}

/* Resolve after rune/technique contact so a timed Break still earns a
 * shield. Only shove close survivors, without pushing them out of range. */
static void drive_back(World *w)
{
    for (int i = 0; i < w->nmon; ++i) {
        Monster *m = &w->mon[i];
        if (!m->alive || !(w->shove_targets & (UINT64_C(1) << i))) continue;
        /* An outer-edge hit still sweeps the wider sector. Let distant
         * foes approach so a held cleaver can reach Break's 26-unit band. */
        int distance = dist_px(w->h.x, w->h.y, m->x, m->y);
        if (distance >= 34 && !m->windup) continue;
        m->windup = 0;
        m->stun = MAX(m->stun, 12);
        if (distance < 34) {
            fx dx, dy;
            step_toward(w->h.x, w->h.y, m->x, m->y, FX(8), &dx, &dy);
            move_body(w, &m->x, &m->y, dx, dy, MON_HALF);
        }
    }
}

/* Use the same centre and half-angle as the rendered crescent. Filter
 * every secondary target too, instead of applying the normal radial AoE. */
bool touch_cleave(World *w, Profile *p, int skill)
{
    const TouchWeapon *weapon = touch_weapon(w);
    const int links = touch_links(w);
    w->finisher = links == (w->weapon_heavy ? 1 : 2);
    w->shove_targets = 0;
    Hit hit = skill_hit(w, skill, weapon->power * (w->finisher && !w->weapon_heavy ? 1.65 : 1));
    int i;
    bool landed = false;
    for (i = 0; i < w->nmon; i++) {
        Monster *m = &w->mon[i];
        if (!reachable(w, m))
            continue;
        if (in_sweep(w, m, w->sweep, w->finisher)) {
            if (w->finisher && w->weapon_heavy)
                w->shove_targets |= UINT64_C(1) << i;
            deal_damage(w, p, i, &hit);
            landed = true;
        }
    }
    if (landed && w->chapter) {
        w->links = w->finisher ? 0 : links + 1;
        w->last_contact = w->tick;
    }
    return landed;
}

void touch_control(World *w, Profile *p, int period)
{
    HeroRT *h = &w->h;
    int mx = w->cmd.mx, my = w->cmd.my;
    if (w->cmd.potion)
        hero_drink_potion(w, true);
    if (mx || my) {
        /* Radial speed, direct collision and sliding, no path search. */
        fx dx, dy;
        step_toward(0, 0, mx * FX(1.9) / 100, my * FX(1.9) / 100, FX(1.9), &dx, &dy);
        move_body(w, &h->x, &h->y, dx, dy, HERO_HALF);
        h->moving = true;
        if (ABS(mx) > 12)
            h->face = mx > 0 ? 1 : -1;
    }
    touch_strike(w, p, period);
}

/* One wick per room, and the 48-tick Break cooldown outlasts its
 * 36-tick shield. At most two lifetimes overlap. Damage spends the
 * earliest layer first, regardless of which source arrived first. */
void touch_ward(World *w, bool wick)
{
    HeroRT *h = &w->h;
    const double old = h->barrier;
    const int left = h->barrier_t;
    hero_add_barrier(w, wick ? .25 : .20);
    const int duration = wick ? h->barrier_t : 36;
    h->barrier_t = duration;
    w->ward_split_t = 0;
    if (old > 0 && left > 0 && left != duration) {
        w->ward_cap = left > duration ? old : h->barrier - old;
        w->ward_split_t = MIN(left, duration);
        h->barrier_t = MAX(left, duration);
    }
}

/* An ordinary close hit creates a window. Catching a committed
 * warning additionally protects the player from the other attacker. */
static void break_guard(World *w, Monster *m)
{
    if (!touch_break_ready(w, m))
        return;
    if (m->windup) {
        w->counters++;
        touch_ward(w, false);
    }
    w->breaks++;
    m->windup = 0;
    m->stun = 25;
    m->weak_t = 32;
    w->rune_cd = 48;
    world_sound(w, SND_CAST_FIRE);
}

/* Leave on the captured strike axis. A sidestep changes only the
 * return path. Use the normal projectile pool and one hit mask per leg. */
static void throw_blade(World *w, int skill)
{
    if (w->rune_cd)
        return;
    Proj *b = spawn_proj(w);
    if (!b)
        return;
    b->ret = 1;
    b->x = b->px = w->h.x;
    b->y = b->py = w->h.y;
    b->vx = FX(4) * isin(w->sweep + 16) / 127;
    b->vy = FX(4) * isin(w->sweep) / 127;
    b->hit = skill_hit(w, skill, 1.35);
    b->hit.rune = 1;
    b->life = 18;
    w->rune_cd = 48;
    world_sound(w, SND_CAST_SHADOW);
}

void touch_flight(World *w, Profile *p, Proj *b)
{
    if (b->returned)
        step_toward(b->x, b->y, w->h.x, w->h.y, FX(5), &b->vx, &b->vy);
    bool clear = body_line_clear(w, b->x, b->y, b->x + b->vx, b->y + b->vy, 1);
    if (clear) {
        b->x += b->vx;
        b->y += b->vy;
        for (int i = 0; i < w->nmon; i++) {
            Monster *m = &w->mon[i];
            uint64_t bit = (uint64_t)1 << i;
            int64_t dx = m->x - b->x, dy = m->y - b->y;
            if (!m->alive || (b->hit_mask & bit) || dx * dx + dy * dy > (int64_t)FX(9) * FX(9)
                || !body_line_clear(w, b->x, b->y, m->x, m->y, 1))
                continue;
            b->hit_mask |= bit;
            if (b->returned) w->return_hits++;
            else w->outward_hits++;
            deal_damage(w, p, i, &b->hit);
            /* Flight updates after monsters, so show the contact now.
             * The returning edge gives in the opposite direction. */
            if (!p->low_power && m->recoil_t < 3) {
                m->recoil_x = b->vx / (2 * FX_ONE);
                m->recoil_y = b->vy / (2 * FX_ONE);
                m->recoil_t = 3;
                effect(w, FX_SPARK, FX_TO_INT(m->x), FX_TO_INT(m->y) - 4,
                       SIGN(b->vx), 0, 6, 4, b->returned ? RGB565(125, 255, 211) : RGB565(209, 161, 255));
            }
        }
    }
    if (b->returned && b->x == w->h.x && b->y == w->h.y)
        b->alive = 0;
    else if (!clear || --b->life <= 0) {
        if (b->returned)
            b->alive = 0;
        else {
            b->returned = 1;
            b->life = 48;
            b->hit_mask = 0;
        }
    }
}

/* Can also run on the final step of a roll without moving twice. */
void touch_strike(World *w, Profile *p, int period)
{
    HeroRT *h = &w->h;
    int mx = w->cmd.mx, my = w->cmd.my;
    if (!mx && !my && h->attack_t && w->swing_face)
        h->face = w->swing_face;
    if (w->cmd.cast != 0 || (h->atk_cd && w->swing_face))
        return;

    /* Allow a held empty swing to connect as soon as the foe crosses
     * its edge. A landed swing still pays the full Frenzy cooldown. */
    int target = touch_target(w), skill = p->bar[0];
    if (h->atk_cd && target < 0)
        return;
    const Monster *m = target < 0 ? NULL : &w->mon[target];
    int dx = m ? m->x - h->x : mx, dy = m ? m->y - h->y : my;
    if (w->aimed) {
        dx = isin(w->aim + 16);
        dy = isin(w->aim);
    }
    if (!dx && !dy)
        dx = h->face;
    if (dx)
        h->face = dx > 0 ? 1 : -1;
    w->sweep = strike_angle(w, dx, dy);
    w->swing_face = 0;
    w->finisher = false;
    if (m && cast_skill(w, p, skill, &w->st.b.skill[skill], m)) {
        w->swing_face = h->face;
        w->strike_count++;
        w->blade_hand = w->weapon_heavy ? 0 : w->strike_count & 1;
        h->attack_t = touch_weapon(w)->pose;
        h->atk_cd = period;
        hero_gain_res(w, -w->st.b.skill[skill].cost);
        if (w->technique == TOUCH_BREAK)
            break_guard(w, &w->mon[target]);
        else if (w->technique == TOUCH_RETURN)
            throw_blade(w, skill);
        else
            runes_practice_hit(w, p, target);
        if (w->finisher && w->weapon_heavy)
            drive_back(w);
    } else {
        h->attack_t = h->atk_cd = 5;
        world_sound(w, SND_CAST_PHYS);
    }
}
