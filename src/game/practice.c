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
#include <stdio.h>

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
    p->show_fps = g->p.show_fps;
    /* Frenzy, the non-bleeding basic. No damage continues on release. */
    memset(p->skill_rank, 0, sizeof p->skill_rank);
    p->skill_rank[1] = 1;
    p->bar[0] = 1;
    practice_room(w);
    w->cls = p->cls;
    world_refresh_stats(w, p);
    w->st.aps = 2.6;
    w->st.thorns = 0;  /* even starter armour reflects damage in the campaign */
    w->h.hp = w->st.max_hp;
    w->h.potions = 1;
    g->state = GS_PRACTICE;
    g->arena = ARENA_READY;
    g->rune_pick_arena = 0;
    g->potion_refilled = false;
    g->title_action = false;
    g->nav_pending = g->toast_t = 0;
    g->nav_ok = false;
}

static void leave_room(Game *g)
{
    /* Campaign floor creation preserves some state across floors. */
    memset(&g->s.w, 0, sizeof g->s.w);
    g->state = GS_TITLE;
    title_default(g);
}

static const int rewards[] = { RN_FROST, RN_THUNDER };
enum { ACTION_X = 55, ACTION_W = 210, ACTION_H = 21, PRIMARY_Y = 99, TITLE_Y = 126 };

static bool action_clicked(const Input *in, int y)
{
    return in_click(in) && in->mx >= ACTION_X && in->mx < ACTION_X + ACTION_W
        && in->my >= y && in->my < y + ACTION_H;
}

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
#ifdef PRACTICE_TOUCH
        spawn_monster(w, MT_SKELETON, 12, 3 + 2 * i, false, false);
#else
        /* The slower golem starts one tile closer. Both arrive together,
         * then the skeleton strikes first and the larger ring gives time to walk. */
        spawn_monster(w, i == 1 ? MT_SKELETON : MT_GOLEM, i == 1 ? 12 : 11, 3 + 2 * i, false, false);
#endif
        w->mon[i].aggro = 1;
        w->mon[i].hp = w->mon[i].max_hp = 62;
        w->mon[i].dmg = w->mon[i].type == MT_GOLEM ? 25 : 15;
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
#ifdef PRACTICE_TOUCH
        g->rune_pick_arena ^= 1;
#else
        /* A held stick repeats. Point at a card instead of toggling it. */
        int pick = in_right(in) ? 1 : 0;
        if (pick == g->rune_pick_arena)
            return;
        g->rune_pick_arena = pick;
#endif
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
        if (in_up(in) || in_down(in)) {
            bool menu = in_down(in);
            if (menu != g->title_action)
                game_sfx(g, SND_UI_MOVE);
            g->title_action = menu;
        }
        if (in_back(in) || action_clicked(in, TITLE_Y) || (ok && g->title_action))
            leave_room(g);
        else if (ok || action_clicked(in, PRIMARY_Y)) {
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
        g->title_action = false;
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
        g->title_action = false;
        g->arena = w->h.dead_t ? ARENA_LOST : ARENA_WON;
        input_block_held(in);
    } else if (w->kills == 1 && w->nmon == 1) {
#ifndef PRACTICE_TOUCH
        /* First clear is the only transition with one spawned foe. Refill
         * a spent charge now, never on pause, choice input or subsequent kills. */
        if (!w->h.potions) {
            w->h.potions = 1;
            w->h.potion_cd = 0;
            g->potion_refilled = true;
        }
#endif
        g->arena = ARENA_CHOICE;
        input_block_held(in);
    }
}

static void render_choice(const Game *g)
{
    int i;
    gfx_dim_rect(0, 0, SCREEN_W, SCREEN_H);
    gfx_fill_rect(12, 31, 296, 140, RGB565(16, 12, 20));
    font_draw_centered(41, practice_text("CHOOSE A RUNE", "选择符文", "選擇符文"), 0xffff, 0, 2);
    font_draw_centered(63, practice_text("ON HIT  /  3 SEC COOLDOWN", "命中时触发  /  冷却3秒", "命中時觸發  /  冷卻3秒"),
                       0xffff, 0, 1);
    for (i = 0; i < ARRAY_LEN(rewards); i++) {
        int x = CARD_X + i * CARD_STEP;
        uint16_t color = rune_color(rewards[i]);
        const char *name = rune_name(rewards[i]);
        const char *desc = i == 0 ? practice_text("FREEZE WINDUPS", "冻结敌人和重击", "凍結敵人和重擊")
                                  : practice_text("CHAIN TO NEARBY FOE", "连锁雷击附近敌人", "連鎖雷擊附近敵人");
        gfx_fill_rect(x, CARD_Y, CARD_W, CARD_H, RGB565(23, 17, 23));
        gfx_rect(x, CARD_Y, CARD_W, CARD_H, color);
        if (g->rune_pick_arena == i) {
            gfx_rect(x - 2, CARD_Y - 2, CARD_W + 4, CARD_H + 4, 0xffff);
            gfx_fill_rect(x + 3, CARD_Y + CARD_H - 5, CARD_W - 6, 2, color);
        }
        font_draw(x + (CARD_W - font_text_width(name, 2)) / 2, CARD_Y + 11, name, color, 2);
        font_draw(x + (CARD_W - font_text_width(desc, 1)) / 2, CARD_Y + 39, desc, 0xffff, 1);
    }
    const char *nav = g->pad_active
        ? practice_text("LEFT / RIGHT    A SELECT    B SKIP", "左右选择    A 确定    B 跳过", "左右選擇    A 確定    B 跳過")
        : practice_text("LEFT / RIGHT    ENTER OR CLICK    ESC SKIP", "左右选择    ENTER 或点击    ESC 跳过",
                        "左右選擇    ENTER 或點擊    ESC 跳過");
    font_draw_centered(155, nav, 0xffff, 0, 1);
}

#define INK   RGB565(16, 12, 20)
#define GOLD  RGB565(255, 202, 105)
#define LIGHT RGB565(244, 233, 216)
#define TEAL  RGB565(110, 235, 216)

static void action_button(int y, const char *label, bool primary)
{
    gfx_fill_rect(ACTION_X, y, ACTION_W, ACTION_H, primary ? RGB565(100, 44, 20) : INK);
    gfx_rect(ACTION_X, y, ACTION_W, ACTION_H, primary ? GOLD : RGB565(111, 95, 85));
    font_draw_centered(y + 7, label, primary ? GOLD : LIGHT, 0, 1);
}

static void render_result(const Game *g)
{
    bool paused = g->arena == ARENA_PAUSED;
    bool won = g->arena == ARENA_WON;
    const char *title = paused ? practice_text("PAUSED", "暂停", "暫停") :
                        won ? practice_text("VICTORY", "战斗完成", "戰鬥完成")
                            : practice_text("DEFEAT", "战斗失败", "戰鬥失敗");
    gfx_dim_rect(0, 0, SCREEN_W, SCREEN_H);
    gfx_fill_rect(39, 54, 242, 106, INK);
    gfx_rect(39, 54, 242, 106, GOLD);
    font_draw_centered(69, title, paused || won ? GOLD : RGB565(255, 120, 98), 0, 2);
    const char *again = paused ? practice_text("RESUME", "继续", "繼續")
                               : practice_text("PLAY AGAIN", "再战", "再戰");
    const char *title_label = practice_text("TITLE", "返回主菜单", "返回主選單");
    action_button(PRIMARY_Y, again, !g->title_action);
    action_button(TITLE_Y, title_label, g->title_action);
    font_draw_centered(88, g->pad_active ? practice_text("A SELECT    B TITLE", "A 确定    B 主菜单", "A 確定    B 主選單")
                                        : practice_text("ENTER SELECT    ESC TITLE", "ENTER 确定    ESC 主菜单", "ENTER 確定    ESC 主選單"),
                       LIGHT, 0, 1);
}

static void gauge(int x, int width, double value, uint16_t color)
{
    gfx_fill_rect(x, 15, width, 4, RGB565(64, 51, 60));
    gfx_fill_rect(x, 15, (int)(width * CLAMP(value, 0.0, 1.0)), 4, color);
}

static void status_bar(const Game *g)
{
    const World *w = &g->s.w;
    int rune = g->sparring.rune_eff;
    char buf[48];
    gfx_fill_rect(0, 0, SCREEN_W, 24, INK);
    snprintf(buf, sizeof buf, "%s %d/%d", practice_text("HP", "生命", "生命"),
             (int)(w->h.hp + 0.5), (int)(w->st.max_hp + 0.5));
    font_draw(9, 4, buf, LIGHT, 1);
    gauge(9, 86, w->h.hp / w->st.max_hp, RGB565(239, 65, 69));
    snprintf(buf, sizeof buf, "%s %d/%d", practice_text("KILLS", "击杀", "擊殺"), w->kills, w->quota);
    font_draw(111, 4, buf, GOLD, 1);
    gauge(111, 61, (double)w->kills / w->quota, GOLD);
    font_draw(186, 4, practice_text("DODGE", "闪避", "閃避"), TEAL, 1);
    gauge(186, 50, 1.0 - (double)w->h.dodge_cd / DODGE_CD, TEAL);
    if (rune) {
        font_draw(249, 4, rune_name(rune), rune_color(rune), 1);
        gauge(249, 61, 1.0 - (double)w->rune_cd / RUNE_SWIFT_TICKS, rune_color(rune));
    } else {
        font_draw(249, 4, practice_text("MANUAL", "手动", "手動"), LIGHT, 1);
    }
}

static void hints(const Game *g)
{
    char buf[80];
    gfx_fill_rect(0, 172, SCREEN_W, 68, INK);
    gfx_hline(0, 172, SCREEN_W, RGB565(118, 75, 47));
    font_draw_centered(179, practice_text("HOLD LEFT CLICK ON A FOE TO CHASE AND STRIKE",
                       "按住左键攻击敌人", "按住左鍵攻擊敵人"), GOLD, 0, 1);
    font_draw_centered(194, practice_text("WASD MOVE    HOLD 1 ATTACK    SHIFT DODGE",
                       "WASD 移动    按住 1 攻击    SHIFT 闪避", "WASD 移動    按住 1 攻擊    SHIFT 閃避"), LIGHT, 0, 1);
    snprintf(buf, sizeof buf, practice_text("Q POTION (%d)    ESC PAUSE    AVOID RED RINGS",
             "Q 药水 (%d)    ESC 暂停    离开红环", "Q 藥水 (%d)    ESC 暫停    離開紅環"), g->s.w.h.potions);
    font_draw_centered(209, buf, LIGHT, 0, 1);
    font_draw_centered(224, practice_text("PAD   STICK MOVE   X ATTACK   B DODGE   A PAUSE",
                       "手柄   方向键移动   X 攻击   B 闪避   A 暂停",
                       "手把   方向鍵移動   X 攻擊   B 閃避   A 暫停"), TEAL, 0, 1);
}

void practice_render(const Game *g)
{
    if (g->arena != ARENA_FIGHT)
        render_set_alpha(256);
    render_world(&g->s.w, &g->sparring);
    status_bar(g);
    hints(g);
    if (g->arena == ARENA_CHOICE)
        render_choice(g);
    else if (g->arena == ARENA_PAUSED || g->arena == ARENA_WON || g->arena == ARENA_LOST)
        render_result(g);
}
#endif
