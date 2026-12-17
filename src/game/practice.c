/* The desktop warm-up never enters the campaign session or binds a slot. */
#ifdef GFX_HD
#include "game.h"
#include "world_int.h"
#include "render.h"
#include "runes.h"
#include "../gfx/font.h"
#include "../gfx/gfx.h"
#include "../i18n/i18n.h"
#include <string.h>

/* Desktop-only strings use the glyphs already shipped in the HD font. */
const char *practice_text(const char *en, const char *hans, const char *hant)
{
    return lang_get() == LANG_ZHS ? hans : lang_get() == LANG_ZHT ? hant : en;
}

static void practice_room(World *w)
{
    int x, y;
    memset(w, 0, sizeof *w);
    rng_seed(&w->rng, 0xD12u);
    w->practice = true;
    w->floor = 1;
    w->quota = 3;
    w->stairs_x = MAP_W;
    w->ft_target_cell = -1;
    w->ctl.target = w->ctl.drop = w->ctl.cast = w->cmd.cast = -1;
    memset(w->seen, 1, sizeof w->seen);
    for (y = 3; y <= 9; y++)
        for (x = 3; x <= 16; x++) {
            w->cell[y][x] = CELL_FLOOR;
            w->var[y][x] = (uint8_t)rng_range(&w->rng, 0, 7);
        }
    w->h.x = cell_center(7);
    w->h.y = cell_center(6);
    w->h.face = 1;
    spawn_monster(w, MT_SKELETON, 12, 6, false, false);
    w->mon[0].aggro = 1;
    w->mon[0].dmg = 14;
    world_snapshot_positions(w);
}

void practice_start(Game *g)
{
    World *w = &g->s.w;
    Profile *p = &g->sparring;
    prog_new(p, 0xACEu, CLASS_BARBARIAN);
    p->auto_battle = 0;
    p->dmg_numbers = g->p.dmg_numbers;
    p->low_power = g->p.low_power;
    /* Frenzy, the non-bleeding basic. No damage continues on release. */
    memset(p->skill_rank, 0, sizeof p->skill_rank);
    p->skill_rank[1] = 1;
    p->bar[0] = 1;
    practice_room(w);
    w->cls = p->cls;
    world_refresh_stats(w, p);
    w->st.aps = 2.6;
    w->h.hp = w->st.max_hp;
    w->h.potions = 1;
    g->state = GS_PRACTICE;
    g->arena = ARENA_READY;
    g->rune_pick_arena = 0;
    g->nav_pending = g->toast_t = 0;
    g->nav_ok = false;
}

static void leave_room(Game *g)
{
    /* Campaign floor creation preserves some state across floors. */
    memset(&g->s.w, 0, sizeof g->s.w);
    g->state = GS_TITLE;
}

static const int rewards[] = { RN_FROST, RN_THUNDER };
enum { CARD_X = 24, CARD_Y = 80, CARD_STEP = 140, CARD_W = 132, CARD_H = 62 };

static void second_wave(Game *g, int rune)
{
    World *w = &g->s.w;
    int i;
    g->sparring.rune_eff = (uint8_t)rune;
    w->h.hp = w->st.max_hp;
    w->h.x = cell_center(7);
    w->h.y = cell_center(6);
    w->h.face = 1;
    w->h.atk_cd = w->h.attack_t = w->h.dodge_cd = w->h.haste_t = 0;
    w->ctl.target = -1;
    w->ctl.dest = false;
    memset(w->fx, 0, sizeof w->fx);
    memset(w->fl, 0, sizeof w->fl);
    for (i = 1; i <= 2; i++) {
        spawn_monster(w, MT_SKELETON, 12, 3 + 2 * i, false, false);
        w->mon[i].aggro = 1;
        w->mon[i].hp = w->mon[i].max_hp = 62;
        w->mon[i].dmg = 15;
    }
    world_snapshot_positions(w);
    g->arena = ARENA_READY;
}

static void choose_rune(Game *g, Input *in, bool ok)
{
    int i;
    if (in_click(in) && in->my >= CARD_Y && in->my < CARD_Y + CARD_H)
        for (i = 0; i < ARRAY_LEN(rewards); i++) {
            int x = CARD_X + i * CARD_STEP;
            if (in->mx >= x && in->mx < x + CARD_W) {
                g->rune_pick_arena = i;
                ok = true;
            }
        }
    if (ok || in_back(in)) {
        second_wave(g, ok ? rewards[g->rune_pick_arena] : RN_NONE);
        game_sfx(g, SND_UI_OK);
        input_block_held(in);
    } else if (in_left(in) || in_right(in)) {
        g->rune_pick_arena ^= 1;
        game_sfx(g, SND_UI_MOVE);
    }
}

void practice_tick(Game *g, Input *in)
{
    World *w = &g->s.w;
    bool ok = in_ok(in) && !in_pressed(in, BTN_AUTO);
    bool back = in_back(in) && !in_pressed(in, BTN_DODGE);
    if (g->arena == ARENA_CHOICE) {
        choose_rune(g, in, ok);
        return;
    }
    if (g->arena == ARENA_PAUSED || g->arena == ARENA_WON || g->arena == ARENA_LOST) {
        if (in_back(in))
            leave_room(g);
        else if (ok || in_click(in)) {
            if (g->arena == ARENA_PAUSED)
                g->arena = g->before_pause;
            else
                practice_start(g);
        } else
            return;
        game_sfx(g, SND_UI_OK);
        input_block_held(in);
        return;
    }
    if (back || ok) {
        g->before_pause = g->arena;
        g->arena = ARENA_PAUSED;
        input_block_held(in);
        return;
    }
    game_hero_command(g, in);
    if (g->arena == ARENA_READY && !w->cmd.active)
        return;
    g->arena = ARENA_FIGHT;
    world_tick(w, &g->sparring);
    game_world_sounds(g);
    w->snd = 0;
    if (w->h.dead_t || w->kills >= w->quota) {
        g->arena = w->h.dead_t ? ARENA_LOST : ARENA_WON;
        input_block_held(in);
    } else if (w->kills == 1 && w->nmon == 1) {
        g->arena = ARENA_CHOICE;
        input_block_held(in);
    }
}

static void render_choice(const Game *g)
{
    int i;
    gfx_dim_rect(0, 0, SCREEN_W, SCREEN_H);
    font_draw_centered(41, practice_text("CHOOSE A RUNE", "选择符文", "選擇符文"), 0xffff, 0, 2);
    font_draw_centered(63, practice_text("ON HIT  /  3 SEC COOLDOWN", "命中时触发  /  冷却3秒", "命中時觸發  /  冷卻3秒"),
                       0xffff, 0, 1);
    for (i = 0; i < ARRAY_LEN(rewards); i++) {
        int x = CARD_X + i * CARD_STEP;
        uint16_t color = rune_color(rewards[i]);
        const char *name = rune_name(rewards[i]);
        const char *desc = i == 0 ? practice_text("FREEZE NEARBY FOES", "冻结附近敌人", "凍結附近敵人")
                                  : practice_text("BOLT BOTH FOES", "雷击两个敌人", "雷擊兩個敵人");
        gfx_fill_rect(x, CARD_Y, CARD_W, CARD_H, RGB565(23, 17, 23));
        gfx_rect(x, CARD_Y, CARD_W, CARD_H, color);
        if (g->rune_pick_arena == i)
            gfx_rect(x - 2, CARD_Y - 2, CARD_W + 4, CARD_H + 4, 0xffff);
        font_draw(x + (CARD_W - font_text_width(name, 2)) / 2, CARD_Y + 11, name, color, 2);
        font_draw(x + (CARD_W - font_text_width(desc, 1)) / 2, CARD_Y + 39, desc, 0xffff, 1);
    }
    font_draw_centered(158, practice_text("LEFT / RIGHT    ENTER / A    ESC / B SKIP",
                       "左右选择    ENTER / A 确定    ESC / B 跳过", "左右選擇    ENTER / A 確定    ESC / B 跳過"),
                       0xffff, 0, 1);
}

void practice_render(const Game *g)
{
    render_world(&g->s.w, &g->sparring);
    gfx_fill_rect(0, 200, SCREEN_W, 40, 0);
    font_draw_centered(210, "WASD MOVE    HOLD 1 ATTACK    SHIFT DODGE", 0xffff, 0, 1);
    if (g->arena == ARENA_CHOICE)
        render_choice(g);
    if (g->arena >= ARENA_PAUSED)
        font_draw_centered(70, g->arena == ARENA_PAUSED ? "PAUSED" :
                           g->arena == ARENA_WON ? "VICTORY" : "DEFEAT", 0xffff, 0, 2);
}
#endif
