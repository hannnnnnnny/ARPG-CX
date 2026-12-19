/* Win32 presentation and pointer input share the same integer viewport.
 * Excluding the borders here also keeps side-panel clicks out of menus. */
#ifndef AD_VIEWPORT_H
#define AD_VIEWPORT_H
#include "../../src/gfx/gfx.h"

static inline void layout(int cw, int ch, int *scale, int *ox, int *oy)
{
    *scale = MAX(1, MIN(cw / FB_W, ch / FB_H));
    *ox = (cw - FB_W * *scale) / 2;
    *oy = (ch - FB_H * *scale) / 2;
}

static inline bool view_pointer(int px, int py, int scale, int ox, int oy, int *x, int *y)
{
    int fx = (px - ox) / scale, fy = (py - oy) / scale;
    if (px < ox || py < oy || fx >= FB_W || fy >= FB_H)
        return false;
    *x = fx / GFX_S;
    *y = fy / GFX_S;
    return true;
}
#endif
