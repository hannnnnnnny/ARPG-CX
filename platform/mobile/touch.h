#ifndef DRAEMVORN_TOUCH_H
#define DRAEMVORN_TOUCH_H

#include "game/world_int.h"

enum { TOUCH_PLAIN, TOUCH_BREAK, TOUCH_RETURN };
#define BREAK_REACH 26
void touch_ward(World *w, bool wick);
enum { LAMP_CAST = 1, LAMP_PULSE, LAMP_PAIR = LAMP_CAST | LAMP_PULSE, LAMP_RANGE = 92, LAMP_RADIUS = 36, LAMP_TRAVEL = 5, PULSE_WIND = 2 };
static inline int lamp_radius(const Lamp *l)
{
    /* Only the linked field grows. Unlinked interrupts stay close range. */
    return l->wide && (l->lift || l->life || l->linked) ? 50 : LAMP_RADIUS;
}
bool lamp_counter(const World *w, const Monster *m);
bool lamp_covers(const World *w, const Monster *m);
void lamp_update(World *w, Profile *p, bool rolling);
enum { LANE_TICKS = 27, LANE_HALF = 12, LANE_OPEN = 18 };
void sentinel_open(World *w, Monster *m);
bool sentinel_inside(const World *w);
bool sentinel_lane(World *w, Monster *m, bool *inside);
/* One shared profile for combat and scene projection. Angle units are
 * 1/64 turn, cadence and poses are simulation ticks. */
typedef struct { int reach, half_arc, interval, pose; double power; } TouchWeapon;
const TouchWeapon *touch_weapon(const World *w);
void touch_flight(World *w, Profile *p, Proj *blade);
void touch_control(World *w, Profile *p, int period);
void touch_strike(World *w, Profile *p, int period);
bool touch_cleave(World *w, Profile *p, int skill);
enum { TWIN_WINDOW = 27 };
int touch_next_links(const World *w);
int touch_links(const World *w);
enum { GUARD_NONE, GUARD_APPROACH, GUARD_CLOSE, GUARD_COUNTER, GUARD_LATE };
int touch_guard_hint(const World *w);
int touch_target(const World *w);
int touch_preview(const World *w);
bool touch_secondary(const World *w, int primary, int other);

#endif
