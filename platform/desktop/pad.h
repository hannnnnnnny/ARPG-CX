/* Convert an XInput sample without loading a DLL or polling a device.
 * The masks are the documented XINPUT_GAMEPAD wButtons wire values. */
#ifndef AD_DESKTOP_PAD_H
#define AD_DESKTOP_PAD_H
#include "../../src/input/input.h"

enum {
    PAD_UP = 0x0001, PAD_DOWN = 0x0002, PAD_LEFT = 0x0004, PAD_RIGHT = 0x0008,
    PAD_START = 0x0010, PAD_VIEW = 0x0020, PAD_LS = 0x0040, PAD_RS = 0x0080,
    PAD_LB = 0x0100, PAD_RB = 0x0200,
    PAD_A = 0x1000, PAD_B = 0x2000, PAD_X = 0x4000, PAD_Y = 0x8000
};

static inline uint32_t pad_bits(uint16_t buttons, int lx, int ly, int lt, int rt)
{
    static const struct { uint16_t mask; uint32_t bits; } map[] = {
        { PAD_UP, BTN_UP }, { PAD_DOWN, BTN_DOWN }, { PAD_LEFT, BTN_LEFT }, { PAD_RIGHT, BTN_RIGHT },
        { PAD_A, BTN_OK }, { PAD_B, BTN_BACK | BTN_DODGE }, { PAD_START, BTN_OK },
        { PAD_VIEW, BTN_TAB }, { PAD_X, BTN_SKILL1 }, { PAD_Y, BTN_SKILL1 << 1 },
        { PAD_LB, BTN_SKILL1 << 2 }, { PAD_RB, BTN_SKILL1 << 3 },
        { PAD_LS, BTN_POTION }, { PAD_RS, BTN_OK | BTN_AUTO },
    };
    enum { STICK = 16000, TRIGGER = 100 };
    uint32_t b = 0;
    for (int i = 0; i < ARRAY_LEN(map); i++)
        if (buttons & map[i].mask)
            b |= map[i].bits;
    if (lx < -STICK) b |= BTN_LEFT;
    if (lx > STICK)  b |= BTN_RIGHT;
    if (ly > STICK)  b |= BTN_UP;
    if (ly < -STICK) b |= BTN_DOWN;
    if (lt > TRIGGER) b |= BTN_SKILL1 << 4;
    if (rt > TRIGGER) b |= BTN_SKILL1 << 5;
    return b;
}
#endif
