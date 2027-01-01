#include "touch.h"
#include "game/game.h"
#include "game/runes.h"
#include "core/platform.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

static Game game;
static World *const w = &game.s.w;
static Input input;
static unsigned sounds;

void plat_sound(int id, int volume) { sounds |= 1u << id; }
void plat_music(int track, int volume) {}
const char *plat_clock_desc(void) { return ""; }
const char *plat_name(void) { return "TEST"; }
const char *const *plat_control_lines(void) { return NULL; }

static void setup(int x, int y)
{
    memset(&game, 0, sizeof game);
    input_init(&input);
    practice_start(&game);
    w->mon[0].x = w->h.x + FX_FROM_INT(x);
    w->mon[0].y = w->h.y + FX_FROM_INT(y);
    sounds = 0;
}

static void swing(bool hit)
{
    input_feed(&input, BTN_SKILL1);
    practice_tick(&game, &input);
    assert(sounds & (1u << SND_CAST_PHYS));
    assert(!!(sounds & ((1u << SND_HIT) | (1u << SND_CRIT))) == hit);
    assert((w->hs.hits > 0) == hit);
    assert((w->swing_face != 0) == hit);
}

static void breaker(void)
{
    setup(-26, 0);
    w->technique = TOUCH_BREAK;
    w->mon[1] = w->mon[0];
    w->nmon = 2;
    w->mon[1].x = w->h.x + FX(27);
    w->cmd.mx = 100;
    assert(touch_target(w) == 0);
    w->rune_cd = 1;
    assert(touch_target(w) == 1);
    w->rune_cd = 0;
    w->aimed = true;
    assert(touch_target(w) == 1);
    w->aimed = false;
    w->mon[1].x = w->h.x + FX(14);
    w->mon[0].windup = 2;
    assert(touch_target(w) == 0);
    w->h.atk_cd = 3;
    assert(touch_guard_hint(w) == GUARD_COUNTER);
    w->swing_face = -1;
    assert(touch_guard_hint(w) == GUARD_LATE);
    w->h.atk_cd = 2;
    assert(touch_guard_hint(w) == GUARD_COUNTER);
    w->mon[0].x--;
    assert(touch_target(w) == 1);
    assert(touch_guard_hint(w) == GUARD_CLOSE);
    w->h.dodge_t = 1;
    assert(touch_guard_hint(w) == GUARD_NONE);
    setup(27, 0);
    w->technique = TOUCH_BREAK;
    swing(true);
    assert(!w->breaks && !w->rune_cd && !w->mon[0].stun);
    setup(26, 0);
    w->technique = TOUCH_BREAK;
    swing(true);
    assert(w->breaks == 1 && !w->counters && w->mon[0].stun && w->mon[0].weak_t);
    assert(!w->h.barrier && w->rune_cd == 47);
    setup(15, 0);
    w->mon[0].windup = 1;
    w->technique = TOUCH_BREAK;
    swing(true);
    assert(!w->mon[0].windup && w->mon[0].stun && w->counters == 1);
    assert(w->h.barrier > 0 && w->h.hp == w->st.max_hp);
    assert(sounds & (1u << SND_CAST_FIRE));
    puts("PASS  break at 26 but not 27, shield only on interrupt, no trade");
}

static void flight(int offset, bool sidestep, bool wall)
{
    setup(24, 0);
    w->technique = TOUCH_RETURN;
    w->mon[0].hp = w->mon[0].max_hp = 500;
    w->mon[1] = w->mon[0];
    w->nmon = 2;
    w->mon[1].x = w->h.x + FX(48);
    w->mon[1].y += FX_FROM_INT(offset);
    if (wall) w->cell[6][10] = CELL_WALL;
    swing(true);
    assert(sounds & (1u << SND_CAST_SHADOW));
    Proj *b = &w->pj[0];
    assert(b->alive && !b->returned);
    /* Hold the targets still. Change only the catch point at the turn. */
    for (int i = 0; i < 70 && b->alive; i++) {
        if (b->returned && sidestep) {
            w->h.y += FX(40);
            sidestep = false;
        }
        touch_flight(w, &game.sparring, b);
    }
    assert(!b->alive && w->outward_hits == (offset || wall ? 1 : 2));
    assert(w->return_hits == (offset || wall ? 1 : 2));
    bool second = w->mon[1].hp < w->mon[1].max_hp;
    assert(second == (!wall && (!offset || w->h.y != cell_center(6))));
}

static void weapons(bool heavy)
{
    const int reach = heavy ? 48 : 38, interval = heavy ? 13 : 6;
    setup(reach, 0);
    w->weapon_heavy = heavy;
    swing(true);
    assert(w->h.atk_cd == interval && w->h.attack_t == (heavy ? 10 : 6));
    assert(w->strike_count == 1 && w->blade_hand == !heavy);
    setup(reach, 0);
    w->weapon_heavy = heavy;
    game.sparring.rune_eff = RN_FROST;
    w->mon[0].hp = w->mon[0].max_hp = 300;
    swing(true);
    assert(w->mon[0].freeze && w->rune_cd == RUNE_SWIFT_TICKS - 1);
    setup(reach, 0);
    w->weapon_heavy = heavy;
    w->mon[0].x++;
    swing(false);
    assert(!w->strike_count);
    setup(34, 0);
    w->weapon_heavy = heavy;
    w->cell[6][8] = CELL_WALL;
    swing(false);
    setup(15, 0);
    w->weapon_heavy = heavy;
    w->mon[0].hp = w->mon[0].max_hp = 300;
    w->mon[1] = w->mon[0];
    w->mon[1].y += FX(23);  /* 57 degrees, inside only the broad swing */
    w->nmon = 2;
    swing(true);
    assert(w->hs.hits == (heavy ? 2 : 1));
    assert((w->mon[1].hp < 300) == heavy);
    for (int i = 1; i <= interval; i++) {
        input_feed(&input, BTN_SKILL1);
        practice_tick(&game, &input);
        assert(w->strike_count == 1 + (i == interval));
    }
    assert(w->blade_hand == 0);
    for (int i = 0; i < interval * 2; i++) {
        input_feed(&input, 0);
        practice_tick(&game, &input);
        assert(w->strike_count == 2);
    }
    printf("PASS  %s reach %d, cadence %d, arc, wall and stop on release\n",
           heavy ? "cleaver" : "twins", reach, interval);
}

static void release_for(int ticks)
{
    int strikes = w->strike_count;
    while (ticks--) {
        input_feed(&input, 0);
        practice_tick(&game, &input);
        assert(w->strike_count == strikes);
    }
}

static void chapter_finishers(void)
{
    setup(18, 0);
    w->chapter = true;
    w->mon[0].hp = w->mon[0].max_hp = 400;
    w->mon[0].stun = 100;
    w->nmon = 2;
    w->mon[1] = w->mon[0];
    w->mon[1].x = w->h.x - FX(28);
    assert(!touch_secondary(w, touch_preview(w), 1));
    swing(true);
    release_for(6);
    swing(true);
    assert(touch_links(w) == 2 && w->mon[1].hp == 400);
    assert(touch_secondary(w, touch_preview(w), 1));
    release_for(20);
    swing(true);
    assert(w->finisher && !touch_links(w) && w->mon[1].hp < 400);
    release_for(6);
    swing(true);
    assert(touch_links(w) == 1);
    release_for(26);
    assert(touch_next_links(w) == 1);
    release_for(1);
    assert(touch_links(w) == 1 && !touch_next_links(w));
    release_for(1);
    assert(!touch_links(w));

    /* Same contact count, but the rear target is behind a wall. */
    setup(-22, 0);
    w->chapter = true;
    w->links = 2;
    w->nmon = 2;
    w->mon[1] = w->mon[0];
    w->mon[1].x = w->h.x + FX(36);
    w->cell[6][8] = CELL_WALL;
    assert(!touch_secondary(w, touch_preview(w), 1));
    swing(true);
    assert(w->finisher && w->mon[1].hp == w->mon[1].max_hp);

    setup(19, 0);
    w->chapter = true;
    w->weapon_heavy = true;
    Monster *m = &w->mon[0];
    m->hp = m->max_hp = 400;
    m->stun = 100;
    swing(true);
    release_for(45);
    assert(touch_next_links(w) == 1);
    assert(touch_links(w) == 1);
    m->x = w->h.x + FX(50);
    input_feed(&input, BTN_SKILL1);
    practice_tick(&game, &input);
    assert(!w->finisher && touch_links(w) == 1 && w->strike_count == 1);
    release_for(6);
    m->stun = 0;
    m->x = w->h.x + FX(15);
    m->windup = 1;
    w->nmon = 3;
    w->mon[1] = w->mon[2] = *m;
    w->mon[1].x = w->h.x + FX(3);
    w->mon[1].y += FX(29); /* outside the base arc */
    w->mon[2].x = w->h.x - FX(27);
    w->mon[2].windup = 0;
    double hp = m->hp;
    swing(true);
    assert(w->finisher && !touch_links(w) && w->h.hp == w->st.max_hp);
    assert(m->x > w->h.x + FX(15) && m->stun && !m->windup);
    assert(w->mon[1].hp < hp && w->mon[1].stun && w->mon[2].hp == hp);
    setup(48, 0);
    w->chapter = true;
    w->weapon_heavy = 1;
    w->technique = TOUCH_BREAK;
    w->mon[0].hp = w->mon[0].max_hp = 400;
    for (int i = 0; i < 48; i++) {
        input_feed(&input, BTN_SKILL1);
        practice_tick(&game, &input);
        if (i == 13) assert(w->finisher && !w->mon[0].stun);
    }
    assert(w->breaks);
    puts("PASS  combo window, rear hit and wall, stored sweep, miss, shove and interrupt");
}

static void command(int order, uint32_t buttons)
{
    w->lamp.order = order;
    input_feed(&input, buttons);
    practice_tick(&game, &input);
}

static void ward_test(void)
{
    for(int wick_first=0;wick_first<2;++wick_first) {
        setup(90,0);
        w->chapter = true;
        w->mon[0].stun = 300;
        command(0,BTN_LEFT);
        touch_ward(w,wick_first);
        double first = w->h.barrier;
        release_for(10);
        touch_ward(w,!wick_first);
        const double long_layer = wick_first ? first : w->h.barrier-first;
        assert(w->ward_split_t == (wick_first ? 36 : 26));
        assert(w->h.barrier_t == (wick_first ? 140 : 150));
        release_for(w->ward_split_t-1);
        assert(w->h.barrier > long_layer);
        command(0,0);
        assert(w->h.barrier == long_layer);
        release_for(w->h.barrier_t);
        assert(!w->h.barrier);
    }
    setup(90,0);
    w->chapter = true;
    w->mon[0].stun = 300;
    command(0,BTN_LEFT);
    touch_ward(w,true);
    release_for(130);
    touch_ward(w,false);
    assert(w->ward_split_t == 20 && w->h.barrier_t == 36);
    w->h.barrier = 3.5; /* absorbed damage cannot be refunded */
    release_for(20);
    assert(w->h.barrier == 3.5);
    release_for(16);
    assert(!w->h.barrier);
    puts("PASS independent wick and Break expiry in both orders, late refresh and no refund");
}

static void lantern_test(void)
{
    for (int cd=0; cd<=5; ++cd) {
        for (int split=0; split<=1; ++split) {
            setup(35,0);
            w->chapter = true;
            w->lamp.throw_cd = cd;
            command(split ? LAMP_CAST : LAMP_PAIR,0);
            command(split ? LAMP_PULSE : 0,0);
            release_for(6);
            assert(!w->lamp.pending && w->lamp.pulse_cd);
            assert(!!w->lamp.throw_cd == (cd<=4));
            assert(!!w->lamp.linked == (cd<=4));
        }
    }
    puts("PASS  paired and adjacent throw-pulse through the last four cooldown ticks");
    setup(21,0);
    w->chapter = true;
    command(LAMP_CAST,0);
    assert(w->lamp.x == FX(141));
    release_for(3);
    assert(w->lamp.hit_count == 1);
    puts("PASS  assisted point-blank cast stops at 21");

    /* The octagonal walking estimate ranks (40,0) ahead of the closer (36,14). */
    setup(40,0);
    w->chapter = true;
    w->nmon = 2;
    w->mon[1] = w->mon[0];
    w->mon[1].x = w->h.x + FX(36);
    w->mon[1].y = w->h.y + FX(14);
    command(LAMP_CAST,0);
    printf("PASS  closest visible offset %d %d\n",FX_TO_INT(w->lamp.x-w->h.x),FX_TO_INT(w->lamp.y-w->h.y));
    assert(w->lamp.x == FX(156) && w->lamp.y == FX(118));

    setup(30, 0);
    w->chapter = true;
    w->aimed = true;
    w->aim = 32;
    swing(false);
    release_for(5);
    w->aim = 0;
    w->stick_x = -100;
    swing(true);
    assert(w->h.x < FX(120) && w->sweep == 0);
    puts("PASS  aimed miss in range, aimed contact while retreating");

    for (int leap=0; leap<=1; ++leap) {
        setup(72, 0);
        w->chapter = true;
        w->lamp.step = leap;
        w->mon[0].hp = w->mon[0].max_hp = 300;
        command(LAMP_CAST,0);
        assert(!w->hs.hits && w->lamp.lift == 3);
        command(LAMP_PULSE,0);
        assert(w->lamp.pending && !w->hs.hits);
        release_for(2);
        assert(w->hs.hits == 1 && w->lamp.life && w->lamp.wind == 2);
        w->mon[0].windup = 8;
        release_for(2);
        assert(w->hs.hits == 2 && !w->mon[0].windup && w->mon[0].stun);
        release_for(5);
        if (leap)
            assert(w->h.x >= FX(188) && w->mon[0].x > FX(184));
        else
            assert(w->h.x == FX(120) && w->mon[0].x < FX(145));
        printf("PASS  %s hero=%d enemy=%d pulse=%d\n",leap?"leap":"reel",
               FX_TO_INT(w->h.x), FX_TO_INT(w->mon[0].x), w->lamp.hit_count);
        command(LAMP_PULSE,0);
        release_for(42);
        assert(w->hs.hits == 2 && !w->lamp.pending);
    }
    setup(30,0);
    w->chapter = w->aimed = true;
    w->aim = 32;
    command(LAMP_CAST,0);
    release_for(4);
    assert(!w->hs.hits && !w->lamp.hit_count);
    setup(72,0);
    w->chapter = true;
    w->cell[6][9] = CELL_WALL;
    command(LAMP_CAST,0);
    release_for(3);
    assert(!w->hs.hits && w->lamp.x < FX(144));
    setup(132,0);
    w->chapter = true;
    command(LAMP_CAST,0);
    assert(w->lamp.x == FX(212));
    release_for(3);
    assert(!w->lamp.hit_count);
    setup(20,0);
    w->chapter = w->aimed = true;
    command(LAMP_CAST,0);
    assert(w->lamp.x == FX(212));
    release_for(3);
    assert(!w->lamp.hit_count && !w->hs.hits);
    puts("PASS  far target beyond footprint, deliberate full-range miss past close foe");

    setup(-150,0); /* synthetic out-of-room position, behind the west wall */
    w->chapter = true;
    w->mon[0].stun = 60;
    command(LAMP_CAST,0);
    assert(w->lamp.x == FX(212));
    release_for(3);
    assert(!w->lamp.hit_count);
    for (int extra=0; extra<=1; ++extra) {
        setup(142,0);
        w->mon[0].x += extra; /* exact radius, then 1/256 pixel beyond */
        w->mon[0].stun = 60;
        w->chapter = w->aimed = w->lamp.wide = true;
        command(LAMP_CAST,0);
        release_for(3);
        assert(lamp_radius(&w->lamp) == 50 && w->lamp.hit_count == 1-extra);
        fx place = w->lamp.x;
        command(LAMP_PULSE,0);
        release_for(2);
        assert(w->lamp.x == place && w->lamp.hit_count == 1-extra);
    }
    setup(40,0);
    w->mon[0].stun = 60;
    w->chapter = w->lamp.wide = true;
    command(LAMP_PULSE,0);
    release_for(2);
    assert(lamp_radius(&w->lamp) == 36 && !w->lamp.hit_count);
    puts("PASS  out-of-room ignored, wide linked edge, subpixel miss, unchanged close pulse");
    setup(35,0);
    w->chapter = true;
    command(0,BTN_DODGE);
    release_for(5);
    assert(w->h.dodge_t == 3);
    command(LAMP_CAST,0);
    assert(!w->lamp.lift && w->lamp.pending);
    release_for(2);
    assert(w->lamp.lift == 3 && !w->h.dodge_t);
    puts("PASS  off-axis, occlusion, cooldown and late-roll one-shot follow-up");

    for (int turn = 0; turn <= 1; ++turn) {
        setup(40, 0);
        w->chapter = true;
        w->lamp.throw_cd = 3;
        w->aimed = true;
        w->aim = 32;
        command(LAMP_CAST, 0);
        assert(w->lamp.pending == LAMP_CAST);
        w->aimed = turn;
        w->aim = 0;
        command(LAMP_PULSE, 0);
        assert(w->lamp.pending == LAMP_PAIR);
        command(0, 0);
        assert(w->lamp.lift == 3 && w->lamp.x < w->h.x);
        assert(w->aimed == turn && w->aim == 0);
        release_for(4);
        assert(w->lamp.pulse_cd && w->lamp.linked);
    }
    puts("PASS buffered throw keeps its own aim while living aim is released or turned");
}

static void coverage_test(void)
{
    setup(36,0);
    Monster *m = &w->mon[0];
    Lamp *l = &w->lamp;
    assert(lamp_covers(w,m));
    m->windup = MAX(1,l->lift) + PULSE_WIND;
    assert(lamp_counter(w,m));
    --m->windup;
    assert(!lamp_counter(w,m));
    ++m->windup;
    w->h.dodge_t = 1;
    assert(!lamp_counter(w,m));
    w->h.dodge_t = 0;
    ++m->x;
    assert(!lamp_covers(w,m));
    l->x = m->x - FX(50);
    l->y = m->y;
    l->wide = true;
    l->lift = 3;
    assert(lamp_covers(w,m));
    m->windup = 4;
    assert(!lamp_counter(w,m));
    m->windup = 5;
    assert(lamp_counter(w,m));
    l->pending = LAMP_PULSE;
    assert(!lamp_counter(w,m));
    l->pending = 0;
    ++m->x;
    assert(!lamp_covers(w,m));
    --m->x;
    l->lift = 0;
    l->life = 2;
    assert(lamp_covers(w,m));
    l->life = 1;
    assert(!lamp_covers(w,m));
    puts("PASS local and linked pulse boundaries, flight, wide field and last life");
}

static void lane_test(void)
{
    setup(30,0);
    w->lane = 1;
    w->lane_x = w->h.x;
    w->lane_y = w->h.y;
    w->lane_dx = FX(60);
    w->lane_dy = 0;
    w->h.y += FX(LANE_HALF);
    assert(sentinel_inside(w));
    ++w->h.y;
    assert(!sentinel_inside(w));
    --w->h.y;
    w->h.x += FX(60);
    assert(sentinel_inside(w));
    ++w->h.x;
    assert(!sentinel_inside(w));
    w->h.x = w->lane_x-1;
    assert(!sentinel_inside(w));
    for(int sidestep=0; sidestep<2; ++sidestep){
        setup(38,0);
        w->chapter = w->tower = true;
        Monster *m = &w->mon[0];
        m->type = MT_GOLEM;
        m->hp = m->max_hp / 2;
        m->aggro = 1;
        double hp = w->h.hp;
        command(0, BTN_LEFT);
        assert(w->lane == 1 && m->windup == LANE_TICKS);
        for(int k=1; k<LANE_TICKS; ++k) {
            command(0, sidestep ? BTN_UP : 0);
            assert(w->h.hp == hp && !w->tower_impact);
        }
        command(0,0);
        assert(w->lane == 2 && !m->windup && w->lane_end > w->tick);
        assert(!sentinel_inside(w));
        assert((w->lane_open_until > w->tick) == sidestep);
        if(sidestep) assert(w->h.hp == hp && !w->tower_impact && m->stun == LANE_OPEN);
        else assert(w->h.hp < hp && w->tower_impact == w->tick);
    }
    for (int interrupt=0; interrupt<=1; ++interrupt) {
        setup(25,0);
        w->chapter = w->tower = true;
        Monster *m = &w->mon[0];
        m->type = MT_GOLEM;
        m->max_hp = 400;
        m->hp = 200;
        m->aggro = 1;
        command(0,BTN_LEFT);
        assert(w->lane == 1 && m->windup == LANE_TICKS);
        m->freeze = 5;
        release_for(5);
        assert(!m->freeze && m->windup == LANE_TICKS && !w->lane_open_until);
        if (interrupt) {
            command(LAMP_PULSE,0);
            release_for(2);
            assert(!w->lane_end && m->stun && !m->windup);
        } else {
            release_for(LANE_TICKS-2);
            command(0,BTN_DODGE|BTN_LEFT);
            release_for(1);
            assert(w->h.dodge_t && w->lane_end);
        }
        assert(!w->tower_impact && w->lane_open_until == w->tick + LANE_OPEN);
        release_for(LANE_OPEN-1);
        assert(m->stun && w->tick < w->lane_open_until);
        release_for(1);
        assert(w->tick == w->lane_open_until && w->lane == 2);
    }
    puts("PASS  lane contact, sidestep, roll, frozen clock, instant interrupt and one recovery");
}

static void slam_circle(void)
{
    /* Walk one fixed-point unit over the boundary on either side. The
     * diagonal pair straddles radius 28 at (20,19) and (20,20). */
    for (int sign = -1; sign <= 1; sign += 2) {
        for (int n = 0; n < 4; ++n) {
            setup(0, 0);
            game.arena = ARENA_FIGHT;
            Monster *m = &w->mon[0];
            m->type = MT_GOLEM;
            m->x += sign * (n < 2 ? FX(28) + n : FX(20));
            m->y += n < 2 ? 0 : sign * (n == 2 ? FX(19) : FX(20));
            m->aggro = m->windup = 1;
            double hp = w->h.hp;
            input_feed(&input, 0);
            practice_tick(&game, &input);
            assert(!m->windup && m->atk_cd);
            assert((w->h.hp < hp) == (n == 0 || n == 2));
        }
    }
    puts("PASS slam boundary, subpixel escape and mirrored diagonals");
}

static void blade_circle(void)
{
    /* A 12 by 12 diagonal is outside 16 even when dist_px returns 16. */
    for (int sign = -1; sign <= 1; sign += 2) {
        for (int n = 0; n < 4; ++n) {
            setup(0, 0);
            game.arena = ARENA_FIGHT;
            Monster *m = &w->mon[0];
            m->x += sign * (n < 2 ? FX(16) + n : FX(12));
            m->y += n < 2 ? 0 : sign * (n == 2 ? FX(12) : FX(10));
            m->aggro = m->windup = 1;
            double hp = w->h.hp;
            input_feed(&input, 0);
            practice_tick(&game, &input);
            assert(!m->windup && m->atk_cd);
            assert((w->h.hp < hp) == (n == 0 || n == 3));
        }
    }
    setup(-12, -12);
    game.arena = ARENA_FIGHT;
    w->mon[0].atk_cd = 0;
    for (int i = 0; i < 5 && !w->mon[0].windup; ++i) {
        input_feed(&input, 0);
        practice_tick(&game, &input);
        assert(w->h.hp == w->st.max_hp);
    }
    assert(w->mon[0].windup == 18);
    puts("PASS sabre boundary, subpixel escape and mirrored diagonals");
}

static void crowded_blades(void)
{
    setup(14, 0);
    game.arena = ARENA_FIGHT;
    w->nmon = 2;
    Monster *a = w->mon, *b = a + 1;
    a->windup = 12;
    *b = *a;
    b->y += FX(4);
    fx x = a->x, y = a->y;
    for (int i = 0; i < 6; ++i) {
        input_feed(&input, 0);
        practice_tick(&game, &input);
        assert(a->x == x && a->y == y && b->x == x && b->y == y + FX(4));
    }
    assert(a->windup == 6 && b->windup == 6);
    puts("PASS overlapping sabre circles hold both centres while winding up");
}

static void roll_recovery(void)
{
    /* Count the start and the last movement step, both of which bypass
     * touch_control. Drinking may not shorten the roll or spend twice. */
    fx end = 0;
    for (int drink = -1; drink < DODGE_TICKS; ++drink) {
        setup(80, 0);
        w->chapter = true;
        w->h.hp = w->st.max_hp * .8;
        for (int t = 0; t < DODGE_TICKS; ++t) {
            input_feed(&input, BTN_LEFT | (t == 0 ? BTN_DODGE : 0) | (t == drink ? BTN_POTION : 0));
            practice_tick(&game, &input);
            assert(w->h.dodge_t == DODGE_TICKS - t - 1);
            assert(w->h.potions == (drink < 0 || t < drink));
            if (t == drink) {
                assert(w->h.hp == w->st.max_hp);
                assert(sounds & (1u << SND_POTION));
            }
        }
        if (drink == -1) end = w->h.x;
        else assert(w->h.x == end);
    }
    puts("PASS recovery on every dodge tick without slowing the roll");
}

int main(void)
{
    roll_recovery();
    crowded_blades();
    slam_circle();
    blade_circle();
    ward_test();
    lantern_test();
    coverage_test();
    lane_test();
    chapter_finishers();
    weapons(false);
    weapons(true);
    breaker();
    flight(0, false, false);
    flight(16, false, false);
    flight(16, true, false);
    flight(0, false, true);
    puts("PASS  outbound and return masks, off-axis miss, sidestep catch and blocked lane");
    setup(36, 0);
    swing(true);
    assert(w->h.x == FX(120) && w->h.y == FX(104));
    assert(w->h.face == 1 && w->sweep == 0 && !w->mon[0].windup);
    w->stick_x = -90;
    w->stick_y = 28;
    input_feed(&input, 0);
    practice_tick(&game, &input);
    assert(w->h.x < FX(120) && w->h.y > FX(104) && w->sweep == 0);
    input_feed(&input, BTN_DODGE);
    practice_tick(&game, &input);
    assert(w->h.dodge_t && w->h.dodge_vx < 0 && w->h.dodge_vy > 0);

    setup(-38, 0);
    swing(true);
    assert(w->h.face == -1 && ABS(w->sweep) == 32);
    setup(0, -38);
    swing(true);
    assert(w->sweep == -16);
    setup(26, 26);
    swing(true);
    assert(w->sweep == 8);
    setup(27, 27);
    swing(false);
    setup(39, 0);
    swing(false);
    setup(38, 0);
    w->mon[0].x++;
    swing(false);
    setup(36, 0);
    w->cell[6][8] = CELL_WALL;
    swing(false);

    /* A held miss can connect on the very next tick if the enemy
     * crosses into reach. Neither cancellation nor the full hit cooldown
     * permits an extra attack. */
    setup(39, 0);
    swing(false);
    assert(!w->mon[0].recoil_t);
    w->mon[0].x = w->h.x + FX(37);
    swing(true);
    assert(w->mon[0].recoil_t == 3 && w->mon[0].recoil_x == 3 && !w->mon[0].recoil_y);
    for (int i = 0; i < 4; i++) {
        input_feed(&input, BTN_SKILL1);
        practice_tick(&game, &input);
    }
    assert(!w->mon[0].recoil_t && w->hs.hits == 1);
    for (int i = 0; i < 30; i++) {
        input_feed(&input, 0);
        practice_tick(&game, &input);
    }
    assert(w->hs.hits == 1);
    setup(39, 0);
    swing(false);
    w->mon[0].x = w->h.x + FX(37);
    input_feed(&input, 0);
    practice_tick(&game, &input);
    assert(!w->hs.hits && !w->mon[0].recoil_t);
    puts("PASS held range entry, recoil decay, full cooldown and clean release");

    setup(20, 0);
    w->nmon = 4;
    w->mon[1] = w->mon[2] = w->mon[3] = w->mon[0];
    w->mon[1].y += FX(16);
    w->mon[2].x = w->h.x - FX(26);
    w->mon[3].y += FX(30);
    swing(true);
    assert(w->hs.hits == 2);
    assert(w->mon[1].hp < w->mon[1].max_hp);
    assert(w->mon[2].hp == w->mon[2].max_hp && w->mon[3].hp == w->mon[3].max_hp);

    for (int rune = RN_FROST; rune <= RN_THUNDER; rune += RN_THUNDER - RN_FROST) {
        setup(-22, 0);
        w->nmon = 2;
        w->mon[1] = w->mon[0];
        w->mon[1].x = w->h.x + FX(36);
        w->cell[6][8] = CELL_WALL;
        game.sparring.rune_eff = rune;
        swing(true);
        assert(w->rune_cd && w->mon[1].hp == w->mon[1].max_hp);
    }
    puts("PASS reach, edge, facing, arc, walls, runes, audio events and mid-swing steering/dodge");
    return 0;
}
