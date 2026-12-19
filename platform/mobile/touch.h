#ifndef DRAEMVORN_TOUCH_H
#define DRAEMVORN_TOUCH_H

#include "game/world_int.h"

#define BLADE_REACH 38
#define HALF_SWEEP 9  /* 1/64 turns, about 51 degrees either side */
void touch_control(World *w, Profile *p, int period);
void touch_strike(World *w, Profile *p, int period);
bool touch_cleave(World *w, Profile *p, int skill);
int touch_target(const World *w);

#endif
