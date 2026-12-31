/* A thrown lamp pins an area. Pulse alone is a close interrupt. Through
 * the lamp it reels enemies in, or sends the player along the same cord. */
#include "touch.h"
#include "core/trig.h"

static bool within(fx dx, fx dy, int radius)
{
    return (int64_t)dx*dx + (int64_t)dy*dy <= (int64_t)FX_FROM_INT(radius)*FX_FROM_INT(radius);
}

static void launch(World *w)
{
    Lamp *l = &w->lamp;
    HeroRT *h = &w->h;
    fx dx = FX_FROM_INT(h->face * LAMP_RANGE), dy = 0;
    if (l->directed) {
        /* Normalise the quantised direction so even an oblique throw
         * respects the range cap. Assist instead stops at the target. */
        step_toward(0, 0, FX_FROM_INT(2 * isin(l->cast_aim + 16)), FX_FROM_INT(2 * isin(l->cast_aim)),
                    FX_FROM_INT(LAMP_RANGE), &dx, &dy);
    } else {
        int64_t best = INT64_MAX;
        for (int i = 0; i < w->nmon; ++i) {
            Monster *m = &w->mon[i];
            /* Use the same Euclidean space as the lamp circle. A direction
             * chosen with the walking approximation can select a farther foe. */
            int64_t x = m->x - h->x, y = m->y - h->y;
            int64_t d = x*x + y*y;
            if (!m->alive || d >= best || !body_line_clear(w, h->x, h->y, m->x, m->y, HERO_HALF))
                continue;
            best = d;
            step_toward(h->x, h->y, m->x, m->y, FX_FROM_INT(LAMP_RANGE), &dx, &dy);
        }
    }
    l->from_x = l->x = h->x;
    l->from_y = l->y = h->y;
    for (int k = 1; k <= 24; ++k) {
        fx x = h->x + dx*k/24, y = h->y + dy*k/24;
        if (!body_line_clear(w, l->x, l->y, x, y, HERO_HALF)) break;
        l->x = x;
        l->y = y;
    }
    l->linked = true;
    l->life = l->after = l->hit_count = 0;
    l->lift = 3;
    l->throw_cd = 66;
}

static bool in_field(const World *w, const Monster *m, fx x, fx y, int radius)
{
    return m->alive && within(m->x-x, m->y-y, radius) &&
           body_line_clear(w, x, y, m->x, m->y, 1);
}

/* The next pulse arms after lamp_update advances flight and life.
 * At life=1 it will instead be a normal close-range cast. */
bool lamp_covers(const World *w, const Monster *m)
{
    const Lamp *l = &w->lamp;
    if (l->lift || l->life > 1) return in_field(w, m, l->x, l->y, lamp_radius(l));
    return in_field(w, m, w->h.x, w->h.y, LAMP_RADIUS);
}

/* The hero acts before the sentinel, so a tie interrupts. A live
 * roll can change the origin; never promise a hit at its current point. */
bool lamp_counter(const World *w, const Monster *m)
{
    const Lamp *l = &w->lamp;
    return !w->h.dodge_t && !m->freeze && !l->wind && !l->pending &&
           !l->pulse_cd && !l->travel && m->windup >= MAX(1, l->lift) + PULSE_WIND &&
           lamp_covers(w,m);
}

static void resolve(World *w, Profile *p, bool pulse)
{
    Lamp *l = &w->lamp;
    Hit hit = skill_hit(w, p->bar[0], pulse ? 1.55 : .95);
    l->targets = 0;
    l->hit_count = 0;
    for (int i = 0; i < w->nmon; ++i) {
        Monster *m = &w->mon[i];
        if (!in_field(w, m, l->x, l->y, lamp_radius(l)))
            continue;
        ++l->hit_count;
        deal_damage(w, p, i, &hit);
        if (!m->alive) continue;
        if (pulse) {
            m->windup = 0;
            m->stun = MAX(m->stun, 22);
            l->targets |= UINT64_C(1) << i;
        } else {
            m->immob = MAX(m->immob, 24);
        }
    }
    if (pulse && l->linked) l->travel = LAMP_TRAVEL;
    l->after = 7;
}

static void slide(World *w, fx *x, fx *y, fx tx, fx ty, int radius, int gap)
{
    fx dx, dy;
    if (within(*x-tx, *y-ty, gap)) return;
    int d = dist_px(*x, *y, tx, ty);
    step_toward(*x, *y, tx, ty, FX_FROM_INT(CLAMP(d-gap, 0, 20)), &dx, &dy);
    if (body_line_clear(w, *x, *y, *x+dx, *y+dy, radius))
        move_body(w, x, y, dx, dy, radius);
}

void lamp_update(World *w, Profile *p, bool rolling)
{
    Lamp *l = &w->lamp;
    int order = l->order;
    l->order = 0;
    if (!w->nmon || w->kills >= w->nmon) {
        l->pending = l->travel = l->wind = l->lift = l->life = l->after = 0;
        return;
    }
    if (l->throw_cd) --l->throw_cd;
    if (l->pulse_cd) --l->pulse_cd;
    if (l->after) --l->after;
    if (l->life && !l->wind) --l->life;
    if (l->lift && !--l->lift) {
        l->life = 96;
        resolve(w, p, false);
    }
    if (l->wind && !--l->wind) {
        l->life = 0;
        resolve(w, p, true);
    }
    if (rolling && l->step) l->travel = 0; /* never overwrite a dodge */
    if (l->travel) {
        if (l->step)
            slide(w, &w->h.x, &w->h.y, l->x, l->y, HERO_HALF, 0);
        else for (int i = 0; i < w->nmon; ++i) {
            Monster *m = &w->mon[i];
            if (m->alive && (l->targets & (UINT64_C(1) << i)))
                slide(w, &m->x, &m->y, w->h.x, w->h.y, MON_HALF, 18);
        }
        --l->travel;
    }
    /* One explicit command gets three further ticks to connect. No
     * polling a held button, and no queue behind a full cooldown. */
    /* Join a follow-up to a buffered throw without refreshing its deadline.
     * Outside that window the second button still pulses the existing lamp. */
    if (order == LAMP_PAIR && l->throw_cd >= 4) order = LAMP_PULSE;
    if (order == LAMP_PULSE && (l->pending & LAMP_CAST) && l->throw_cd < l->grace) {
        l->pending = LAMP_PAIR;
    } else if (order) {
        /* Lock only the throw's direction, not its origin. A buffered
         * command leaves from the actual landing position after a roll.
         * Joining a pulse above must not turn the previous throw. */
        if (order & LAMP_CAST) {
            l->directed = w->aimed;
            l->cast_aim = w->aim;
        }
        l->pending = order;
        l->grace = 4;
    }
    if (!l->pending) return;
    if (!(rolling && w->h.dodge_t) && !l->wind && !l->lift && !l->travel) {
        if ((l->pending & LAMP_CAST) && !l->throw_cd) {
            launch(w);
            l->pending &= LAMP_PULSE;
            if (l->pending) l->grace = 5; /* four ticks starting next update */
        } else if (l->pending == LAMP_PULSE && !l->pulse_cd) {
            l->linked = l->life > 0;
            if (!l->linked) {
                l->x = w->h.x;
                l->y = w->h.y;
            }
            l->from_x = w->h.x;
            l->from_y = w->h.y;
            l->wind = PULSE_WIND;
            l->pulse_cd = 42;
            l->pending = 0;
        }
    }
    if (!--l->grace) l->pending = 0;
}

void sentinel_open(World *w, Monster *m)
{
    w->lane = 2;
    w->lane_open_until = w->tick + LANE_OPEN;
    m->stun = MAX(m->stun, LANE_OPEN);
}

/* Preview and impact use the same closed strip, down to the last
 * fixed-point unit. Keep the painted warning locked after a sidestep. */
bool sentinel_inside(const World *w)
{
    if (w->lane != 1) return false;
    int64_t dx = FX_TO_INT(w->lane_dx), dy = FX_TO_INT(w->lane_dy);
    int64_t x = w->h.x - w->lane_x, y = w->h.y - w->lane_y;
    int64_t length2 = dx*dx + dy*dy, forward = x*dx + y*dy, across = x*dy - y*dx;
    return forward >= 0 && forward <= length2*FX_ONE &&
          across*across <= length2*FX(LANE_HALF)*FX(LANE_HALF);
}

/* Once, at 60% life, commit to a straight strip. Capture the endpoints in
 * whole ground pixels so the projected rectangle is exactly the test area.
 * The standard windup handles stuns, freezing, interrupts and damage. */
bool sentinel_lane(World *w, Monster *m, bool *inside)
{
    if (!w->lane && m->hp <= m->max_hp * .6) {
        fx dx = w->h.x - m->x, dy = w->h.y - m->y;
        if (!dx && !dy) dx = FX_ONE;
        step_toward(0, 0, dx*100, dy*100, FX(72), &dx, &dy);
        w->lane_x = FX_FROM_INT(FX_TO_INT(m->x));
        w->lane_y = FX_FROM_INT(FX_TO_INT(m->y));
        w->lane_dx = FX_FROM_INT(CLAMP(FX_TO_INT(m->x+dx),53,266))-w->lane_x;
        w->lane_dy = FX_FROM_INT(CLAMP(FX_TO_INT(m->y+dy),53,154))-w->lane_y;
        if (!w->lane_dx && !w->lane_dy) return false;
        w->lane = 1;
        m->windup = LANE_TICKS;
        return true;
    }
    if (w->lane != 1) return false;
    if (!m->windup) {
        w->lane = 2; /* cancelled, no release */
    } else if (m->windup == 1) {
        *inside = sentinel_inside(w);
        w->lane = 2;
        w->lane_end = w->tick + 6;
    }
    return false;
}
