/*
 * world_control.c - the player steering the hero, Diablo style:
 *
 *   WASD                 walk
 *   left click / hold    attack the monster under the cursor, pick up the
 *                        item under it, or walk there (hold to follow)
 *   right click, 1-6     cast that skill bar slot at the cursor's monster
 *   Q                    drink a potion
 *
 * Any input hands the hero to the player for MANUAL_HOLD; then the idle
 * auto battle takes over again (unless the player switched it off). The
 * same building blocks as the AI are used (walking, the primary attack
 * that spends and builds resource, cast_skill), so both play identically.
 */
#include "world_int.h"
#include "events.h"
#include "skills.h"
#include "runes.h"
#include "../core/sound.h"
#include "../gfx/gfx.h"
#include "../i18n/i18n.h"
#include <stdio.h>

#define PICK_RADIUS 14        /* px around the cursor that count as clicking a monster */
#define CAST_RADIUS 40        /* skills aim at the monster nearest the cursor within this */
#define AUTO_LOOT   18        /* walking this close to loot picks it up */

bool hero_manual(const World *w, const Profile *p)
{
    return w->ctl.manual_t > 0 || !p->auto_battle;
}

static int nearest_monster_to(const World *w, fx x, fx y, int radius)
{
    int i, best = -1, bd = radius + 1;
    for (i = 0; i < w->nmon; i++)
        if (w->mon[i].alive) {
            int d = dist_px(x, y, w->mon[i].x, w->mon[i].y);
            if (d < bd) {
                bd = d;
                best = i;
            }
        }
    return best;
}

static int drop_at(const World *w, fx x, fx y)
{
    int i;
    for (i = 0; i < MAX_DROP; i++)
        if (w->dr[i].alive && dist_px(x, y, w->dr[i].x, w->dr[i].y) <= 10)
            return i;
    return -1;
}

static void keyboard_move(World *w, int mx, int my)
{
    w->ctl.target = w->ctl.drop = -1;
    w->ctl.dest = false;
    hero_walk_to(w, w->h.x + FX_FROM_INT(24 * mx), w->h.y + FX_FROM_INT(24 * my));
}

/* A click picks what is under the cursor; holding keeps walking after it. */
static void point_command(World *w, const HeroCommand *cmd)
{
    ControlRT *c = &w->ctl;
    int m;
    if (!cmd->click && c->target >= 0 && w->mon[c->target].alive)
        return;                                    /* holding on a monster: keep hitting it */
    m = nearest_monster_to(w, cmd->tx, cmd->ty, PICK_RADIUS);
    c->target = cmd->click ? m : -1;
    c->drop = cmd->click && m < 0 ? drop_at(w, cmd->tx, cmd->ty) : -1;
    c->dest = c->target < 0 && c->drop < 0;
    c->dx = cmd->tx;
    c->dy = cmd->ty;
}

static void follow(World *w, Profile *p)
{
    ControlRT *c = &w->ctl;
    if (c->target >= 0 && !w->mon[c->target].alive)
        c->target = -1;
    if (c->drop >= 0 && !w->dr[c->drop].alive)
        c->drop = -1;
    if (c->target >= 0 || c->drop >= 0) {
        w->h.target_kind = c->target >= 0 ? TGT_MON : TGT_DROP;
        w->h.target_idx = c->target >= 0 ? c->target : c->drop;
        hero_act_on_target(w, p);
    } else if (c->dest) {
        if (dist_px(w->h.x, w->h.y, c->dx, c->dy) > 4)
            hero_walk_to(w, c->dx, c->dy);
        else
            c->dest = false;
    }
}

/* Pay for a skill that went off: resource, cooldown and attack timer. */
static void paid(World *w, int i, const SkillRT *s)
{
    if (s->cat <= CAT_CORE) {
        w->h.atk_cd = MAX(3, (int)(TICK_HZ / MAX(w->st.aps, 0.5)));
        w->h.attack_t = 8;
    } else {
        w->h.skill_cd[i] = s->cd_ticks;
    }
    if (s->cost > 0 && s->behavior != SB_CHANNEL)
        w->h.res -= s->cost;
    else if (s->cost < 0)
        hero_gain_res(w, -s->cost);
}

static bool ready(const World *w, int i, const SkillRT *s)
{
    if (!s->usable || (s->cost > 0 && w->h.res < s->cost))
        return false;
    if (s->cat <= CAT_CORE)
        return w->h.atk_cd == 0 && w->h.channel_t == 0;
    return w->h.skill_cd[i] == 0;
}

/* The queued bar slot fires at the monster nearest the cursor (or the
 * hero); out of reach, the hero closes in and keeps trying for a moment. */
static void try_cast(World *w, Profile *p)
{
    ControlRT *c = &w->ctl;
    int i = p->bar[c->cast % BAR_SLOTS], m;
    const SkillRT *s;
    if (i == NO_SKILL || --c->cast_t < 0) {
        c->cast = -1;
        return;
    }
    s = &w->st.b.skill[i];
    m = nearest_monster_to(w, w->cmd.tx, w->cmd.ty, CAST_RADIUS);
    if (m < 0)
        m = nearest_monster_to(w, w->h.x, w->h.y, 160);
    if (m >= 0)
        w->h.face = w->mon[m].x > w->h.x ? 1 : -1;
    if (!ready(w, i, s))
        return;
    if (cast_skill(w, p, i, s, m >= 0 ? &w->mon[m] : NULL)) {
        paid(w, i, s);
        c->cast = -1;
    } else if (m >= 0 && c->target < 0) {
        c->target = m;                             /* walk into range */
    }
}

#ifdef GFX_HD
#ifndef PRACTICE_TOUCH
/* Both techniques spend the same cooldown. Only the practice room's three
 * slots are eligible. Never drag in another monster after the initial cast. */
static void link_start(World *w)
{
    HeroRT *h = &w->h;
    unsigned mask = 0;
    int nearest = -1;
    int64_t best = INT64_MAX;
    for (int i=0; i<w->nmon && i<3; ++i) {
        Monster *m = &w->mon[i];
        int64_t x = m->x - h->x, y = m->y - h->y, d = x*x + y*y;
        if (!m->alive || d > (int64_t)FX(96)*FX(96) ||
            !body_line_clear(w,h->x,h->y,m->x,m->y,HERO_HALF)) continue;
        mask |= 1u << i;
        if (d < best) { best = d; nearest = i; }
    }
    if (!mask) return;
    int held = w->ctl.target;
    int target = held >= 0 && held < 3 && (mask & (1u << held)) ? held : nearest;
    const Monster *m = &w->mon[target];
    if (w->link_order == LINK_RUSH && dist_px(h->x,h->y,m->x,m->y) <= 13)
        return; /* already at the stopping distance */
    w->link_cd = PRACTICE_LINK_CD;
    w->link_ticks = 5;
    w->reel_mask = w->link_order == LINK_REEL ? mask : 0;
    w->rush_to = target;
    world_sound(w, w->reel_mask ? SND_CAST_COLD : SND_CAST_PHYS);
    for (int i=0; i<3; ++i) if (w->reel_mask & (1u << i)) {
        Monster *m = &w->mon[i];
        m->windup = 0;
        m->stun = MAX(m->stun, 15);
    }
}

static void link_step(World *w, Profile *p)
{
    if (w->link_order) link_start(w);
    if (!w->link_ticks) return;
    --w->link_ticks;
    HeroRT *h = &w->h;
    for (int i=0; i<w->nmon && i<3; ++i) {
        Monster *m = &w->mon[i];
        bool reel = w->reel_mask != 0;
        if (!m->alive || !(reel ? (w->reel_mask & (1u << i)) : i == w->rush_to)) continue;
        fx *x = reel ? &m->x : &h->x, *y = reel ? &m->y : &h->y;
        fx tx = reel ? h->x : m->x, ty = reel ? h->y : m->y;
        fx old_x = *x, old_y = *y, dx, dy;
        int half = reel ? MON_HALF : HERO_HALF;
        int step = CLAMP(dist_px(*x,*y,tx,ty)-13, 0, 17);
        if (!step) continue;
        step_toward(*x,*y,tx,ty,FX_FROM_INT(step),&dx,&dy);
        if (!body_line_clear(w,*x,*y,*x+dx,*y+dy,half)) continue;
        move_body(w,x,y,dx,dy,half);
        if (!reel) h->moving = true;
        if (!p->low_power)
            effect(w,FX_DASH,FX_TO_INT(old_x),FX_TO_INT(old_y),FX_TO_INT(*x),FX_TO_INT(*y),
                   5,4,RGB565(135,235,219));
    }
}
#endif

/* A held mouse attack can chase one foe, never the next one. Releasing
 * cancels the chase immediately. A floor click is just a destination. */
void practice_control(World *w, Profile *p)
{
    const HeroCommand *cmd = &w->cmd;
    ControlRT *c = &w->ctl;
    int target;
    if (cmd->potion)
        hero_drink_potion(w, true);
    if (!cmd->hold)
        c->target = -1;
    if (cmd->click)
        point_command(w, cmd);
#ifndef PRACTICE_TOUCH
    link_step(w, p);
#endif
    if (cmd->mx || cmd->my) {
        c->dest = false;
        hero_walk_to(w, w->h.x + FX_FROM_INT(24 * cmd->mx), w->h.y + FX_FROM_INT(24 * cmd->my));
    } else if (c->target >= 0 && w->mon[c->target].alive) {
        const Monster *m = &w->mon[c->target];
        if (dist_px(w->h.x, w->h.y, m->x, m->y) > w->h.engage)
            hero_walk_to(w, m->x, m->y);
    } else if (c->dest) {
        follow(w, p);
    }
    if (cmd->cast != 0 && (c->target < 0 || !w->mon[c->target].alive))
        return;
    /* A nearer foe on the walking side must not steal a held click. */
    int radius = w->st.b.skill[p->bar[0]].radius;
    if (c->target >= 0 && w->mon[c->target].alive) {
        const Monster *m = &w->mon[c->target];
        target = dist_px(w->h.x, w->h.y, m->x, m->y) <= radius ? c->target : -1;
    } else
        target = nearest_monster_to(w, w->h.x, w->h.y, radius);
    if (w->h.atk_cd)
        return;
    if (target >= 0) {
        double hits = w->hs.hits;
        int dy = FX_TO_INT(w->h.y - w->mon[target].y);
        hero_primary_attack(w, p, target);
        w->swing_face = 0;
        if (w->hs.hits > hits) {
            w->swing_face = w->h.face;
            w->swing_lift = (int8_t)CLAMP(dy * 2 / 3, -13, 10);
            runes_practice_hit(w, p, target);
        }
    } else if (cmd->cast == 0) {
        w->swing_face = 0;  /* short empty swing, no impact */
        w->h.attack_t = 5;
        w->h.atk_cd = 5;
    }
}
#endif

static void touch_surroundings(World *w, Profile *p)
{
    int i;
    for (i = 0; i < MAX_DROP; i++)
        if (w->dr[i].alive && w->dr[i].t > 6 && dist_px(w->h.x, w->h.y, w->dr[i].x, w->dr[i].y) <= AUTO_LOOT)
            hero_pick_up(w, p, i);
    if (events_object_pending(w)
        && dist_px(w->h.x, w->h.y, cell_center(w->ev.cx), cell_center(w->ev.cy)) <= 12)
        events_touch(w, p);
}

static void stairs_check(World *w)
{
    char buf[80];
    if (w->ctl.stairs_msg_t > 0)
        w->ctl.stairs_msg_t--;
    if (dist_px(w->h.x, w->h.y, cell_center(w->stairs_x), cell_center(w->stairs_y)) > 8)
        return;
    if (w->kills >= w->quota) {
        w->ev_floor_done = true;
        world_sound(w, SND_STAIRS);
    } else if (w->ctl.stairs_msg_t == 0) {
        snprintf(buf, sizeof buf, T("SLAY %d MORE TO OPEN THE STAIRS"), w->quota - w->kills);
        world_message(w, buf, RGB565(255, 160, 90));
        w->ctl.stairs_msg_t = 3 * TICK_HZ;
    }
}

void control_update(World *w, Profile *p)
{
    const HeroCommand *cmd = &w->cmd;
    ControlRT *c = &w->ctl;
    if (c->manual_t > 0)
        c->manual_t--;
    if (cmd->potion)
        hero_drink_potion(w, true);
    if (cmd->cast >= 0) {
        c->cast = cmd->cast;
        c->cast_t = TICK_HZ;
    }
    hero_cooldowns(w, p, NULL, false);
    if (w->h.dash_t > 0)
        return;
    if (cmd->mx || cmd->my)
        keyboard_move(w, cmd->mx, cmd->my);
    else if (cmd->click || cmd->hold)
        point_command(w, cmd);
    if (c->cast >= 0)
        try_cast(w, p);
    if (!cmd->mx && !cmd->my)
        follow(w, p);
    touch_surroundings(w, p);
    stairs_check(w);
}
