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

static void practice_room(World *w, bool start_right)
{
    int x, y;
    memset(w, 0, sizeof *w);
    rng_seed(&w->rng, 0xD12u);
    w->practice = true;
    w->floor = 1;
#ifdef PRACTICE_TOUCH
    w->quota = 5;
#else
    w->quota = 3;
#endif
    w->stairs_x = MAP_W;
    w->ft_target_cell = -1;
    w->ctl.target = w->ctl.drop = w->ctl.cast = w->cmd.cast = -1;
    memset(w->seen, 1, sizeof w->seen);
    for (y = 3; y <= 9; y++)
        for (x = 3; x <= 16; x++) {
            w->cell[y][x] = CELL_FLOOR;
            w->var[y][x] = (uint8_t)rng_range(&w->rng, 0, 7);
        }
    w->h.x = cell_center(start_right ? 12 : 7);
    w->h.y = cell_center(6);
    w->h.face = start_right ? -1 : 1;
    spawn_monster(w, MT_SKELETON, start_right ? 7 : 12, 6, false, false);
    w->mon[0].face = -w->h.face;
    w->mon[0].aggro = 1;
    w->mon[0].dmg = 14;
    world_snapshot_positions(w);
}

static void begin_run(Game *g, bool start_right)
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
#ifndef PRACTICE_TOUCH
    g->first_reply_t = 0;
    g->opening_ticks = 0;
#endif
    g->start_right = start_right;
    practice_room(w, start_right);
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
    g->recovery_t = -1;
    g->title_action = false;
    g->nav_pending = g->toast_t = 0;
    g->nav_ok = false;
}

void practice_start(Game *g)
{
#ifndef PRACTICE_TOUCH
    g->stepped_clear = false;
    g->flanks = false;
#endif
    begin_run(g, false);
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

static void next_wave(Game *g, int rune)
{
    World *w = &g->s.w;
    int i;
    g->sparring.rune_eff = (uint8_t)rune;
    w->h.hp = w->st.max_hp;
#ifdef PRACTICE_TOUCH
    bool last = w->kills == 3;
    w->h.barrier = w->h.barrier_t = w->h.flash = w->h.dodge_t = 0;
    w->rune_cd = w->swing_face = 0;
    memset(w->pj, 0, sizeof w->pj);
    w->h.x = cell_center(last ? 12 : 7);
#else
    w->h.x = cell_center(7);
    w->link_cd = w->link_ticks = w->reel_mask = 0;
    w->link_order = LINK_NONE;
#endif
    w->h.y = cell_center(6);
    w->h.face = w->h.x > cell_center(9) ? -1 : 1;
    w->h.atk_cd = w->h.attack_t = w->h.dodge_cd = w->h.haste_t = 0;
    w->ctl.target = -1;
    w->ctl.dest = false;
    memset(w->fx, 0, sizeof w->fx);
    memset(w->fl, 0, sizeof w->fl);
#ifdef PRACTICE_TOUCH
    /* Two approaches, then a narrow line on the opposite side. The
     * second pair never spawns until the first pair has been cleared. */
    int first = w->nmon;
    for (i = first; i < first + 2; i++) {
        bool heavy = i == first + 1;
        int x = last ? (heavy ? 8 : 9) : (heavy ? 11 : 12);
        int y = last ? 6 : (heavy ? 7 : 4);
        spawn_monster(w, heavy ? MT_GOLEM : MT_SKELETON, x, y, false, false);
        Monster *m = &w->mon[i];
        m->face = -w->h.face;
        m->aggro = 1;
        m->hp = m->max_hp = heavy ? 54 : 35;
        m->dmg = heavy ? 22 : 12;
    }
#else
    g->opening_ticks = w->tick;
    w->practice_mark = g->flanks ? MARK_HASTE : MARK_WARD;
    w->mark_x = g->flanks ? 96 : 120;
    w->mark_y = g->flanks ? 104 : 72;
    for (i = 1; i <= 2; i++) {
        if (g->flanks) {
            /* Shorter, lighter attacks from opposite sides. Let the
             * nearer foe arrive first so walking toward one side works. */
            spawn_monster(w, MT_SKELETON, i == 1 ? 4 : 11, 6, false, false);
            Monster *m = &w->mon[i];
            m->face = i == 1 ? 1 : -1;
            m->aggro = 1;
            m->hp = m->max_hp = 44;
            m->dmg = 13;
            continue;
        }
        /* The slower golem starts one tile closer. Both arrive together,
         * then the skeleton strikes first and the larger ring gives time to walk. */
        spawn_monster(w, i == 1 ? MT_SKELETON : MT_GOLEM, i == 1 ? 12 : 11, 3 + 2 * i, false, false);
        /* Give the heavy time to show its tell before a stationary
         * player's first Frost strike connects with the skeleton. */
        if (w->mon[i].type == MT_GOLEM)
            w->mon[i].x -= FX(6);
        w->mon[i].aggro = 1;
        w->mon[i].hp = w->mon[i].max_hp = 62;
        w->mon[i].dmg = w->mon[i].type == MT_GOLEM ? 25 : 15;
    }
#endif
    world_snapshot_positions(w);
    g->arena = ARENA_READY;
}

#ifndef PRACTICE_TOUCH
/* Rebuild only the completed slot, never carry a defeated World forward. */
static void retry_fight(Game *g)
{
    World *w = &g->s.w;
    bool second = w->nmon == 3;
    int rune = g->sparring.rune_eff, elapsed = g->opening_ticks;
    begin_run(g, g->start_right);
    if (second) {
        w->mon[0].alive = false;
        w->kills = 1;
        w->tick = elapsed;
        next_wave(g, rune);
    }
}

enum { ROUTE_X = 15, ROUTE_W = 290, ROUTE_Y = 190, ROUTE_H = 20, ROUTE_STEP = 24 };
static bool choose_encounter(Game *g, Input *in)
{
    int pick = in_up(in) ? 0 : in_down(in) ? 1 : -1;
    if (in_click(in) && in->mx >= ROUTE_X && in->mx < ROUTE_X + ROUTE_W)
        for (int i = 0; i < 2; i++) {
            int y = ROUTE_Y + i * ROUTE_STEP;
            if (in->my >= y && in->my < y + ROUTE_H)
                pick = i;
        }
    if (pick < 0)
        return false;
    if (pick != g->flanks) {
        g->flanks = pick != 0;
        game_sfx(g, SND_UI_MOVE);
    }
    return true;
}
#endif

static void choose_rune(Game *g, Input *in, bool ok)
{
    int i;
#ifndef PRACTICE_TOUCH
    if (!ok && !in_back(in) && choose_encounter(g, in))
        return;
#endif
    if (in_click(in) && in->my >= CARD_Y && in->my < CARD_Y + CARD_H)
        for (i = 0; i < ARRAY_LEN(rewards); i++) {
            int x = CARD_X + i * CARD_STEP;
            if (in->mx >= x && in->mx < x + CARD_W) {
                g->rune_pick_arena = i;
                ok = true;
            }
        }
    if (ok || in_back(in)) {
        next_wave(g, ok ? rewards[g->rune_pick_arena] : RN_NONE);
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

enum { HEAL_X = 14, HEAL_Y = 220, HEAL_W = 200, HEAL_H = 16 };

#ifndef PRACTICE_TOUCH
enum { LINK_LEFT = 4, LINK_RIGHT = 256, LINK_W = 60, LINK_Y = 174, LINK_H = 17 };

static void read_link(World *w, const Input *in)
{
    bool click = in->mouse && in_click(in) && in->my >= LINK_Y && in->my < LINK_Y + LINK_H;
    bool reel = in_pressed(in, BTN_SKILL1 << 1) || (click && in->mx >= LINK_LEFT && in->mx < LINK_LEFT+LINK_W);
    bool rush = in_pressed(in, BTN_SKILL1 << 2) || (click && in->mx >= LINK_RIGHT && in->mx < LINK_RIGHT+LINK_W);
    if (w->link_cd > 0) --w->link_cd;
    w->link_order = w->link_cd || reel == rush ? LINK_NONE : reel ? LINK_REEL : LINK_RUSH;
    if (w->link_order) w->cmd.active = true;
}

static void take_mark(Game *g)
{
    World *w = &g->s.w;
    if (!w->practice_mark || w->h.dead_t || w->kills >= w->quota)
        return;
    int dx = FX_TO_INT(w->h.x) - w->mark_x, dy = FX_TO_INT(w->h.y) - w->mark_y;
    if (dx * dx + dy * dy > 9 * 9)
        return;
    if (w->practice_mark == MARK_WARD)
        hero_add_barrier(w, .25);
    else
        w->h.haste_t = 5 * TICK_HZ;
    w->practice_mark = MARK_NONE;
    game_sfx(g, SND_SHRINE);
}

static void update_recovery(Game *g)
{
    const World *w = &g->s.w;
    bool available = g->arena == ARENA_FIGHT && w->h.hp > 0 && w->h.hp <= w->st.max_hp / 2
                  && w->h.potions && !w->h.potion_cd;
    if (g->recovery_t < 0 && available)
        g->recovery_t = 3 * TICK_HZ;
    else if (g->recovery_t > 0)
        g->recovery_t = available ? g->recovery_t - 1 : 0;
}
#endif

void practice_tick(Game *g, Input *in)
{
    World *w = &g->s.w;
#ifndef PRACTICE_TOUCH
    if (in->background) {
        if (g->arena == ARENA_FIGHT) {
            g->before_pause = g->arena;
            g->arena = ARENA_PAUSED;
            g->title_action = false;
        }
        return;
    }
#endif
    bool ok = in_ok(in) && !in_pressed(in, BTN_AUTO);
#ifndef PRACTICE_TOUCH
    /* Practice bypasses game_mouse_ui, including its normal right-click Back. */
    if (in->mouse && in_pressed(in, BTN_MOUSE_R))
        in->pressed |= BTN_BACK;
#endif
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
            else {
#ifdef PRACTICE_TOUCH
                practice_start(g);
#else
                if (g->arena == ARENA_LOST)
                    retry_fight(g);
                else
                    begin_run(g, !g->start_right);
#endif
            }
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
#ifdef PRACTICE_TOUCH
    /* Let the killing hit render first. Advance on the next update and
     * accept the current stick and buttons, including a held attack. */
    if (w->kills == 3 && w->nmon == 3)
        next_wave(g, g->sparring.rune_eff);
#else
    if (g->recovery_t > 0 && in_click(in) && in->mx >= HEAL_X && in->mx < HEAL_X + HEAL_W
        && in->my >= HEAL_Y && in->my < HEAL_Y + HEAL_H)
        in->pressed |= BTN_POTION;
#endif
    game_hero_command(g, in);
#ifndef PRACTICE_TOUCH
    read_link(w, in);
#endif
    if (g->arena == ARENA_READY && !w->cmd.active)
        return;
    g->arena = ARENA_FIGHT;
#ifndef PRACTICE_TOUCH
    bool resolving = !g->stepped_clear && w->nmon == 1 && w->mon[0].windup == 1;
    double hp_before = w->h.hp;
#endif
    world_tick(w, &g->sparring);
#ifndef PRACTICE_TOUCH
    take_mark(g);
    if (g->first_reply_t > 0) g->first_reply_t--;
    if (resolving && w->mon[0].alive && !w->mon[0].windup) {
        /* The first foe attacks alone. Walking away or rolling both
         * count. No damage, interrupts or dodge timing are granted here. */
        g->stepped_clear = w->h.hp >= hp_before;
        g->first_reply_t = MIN(24, w->mon[0].atk_cd);
    }
#endif
    game_world_sounds(g);
    w->snd = 0;
    if (w->h.dead_t || w->kills >= w->quota) {
        g->title_action = false;
        g->arena = w->h.dead_t ? ARENA_LOST : ARENA_WON;
        input_block_held(in);
    } else if (w->kills == 1 && w->nmon == 1) {
#ifdef PRACTICE_TOUCH
        /* The chapter offers a player-initiated choice while walking. */
        if (w->chapter)
            return;
#else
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
#ifndef PRACTICE_TOUCH
    update_recovery(g);
#endif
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
        const char *desc = i == 0 ? practice_text("FREEZE NEARBY FOES", "冻结附近敌人", "凍結附近敵人")
                                  : practice_text("HIT TWO FOES", "连锁攻击第二个敌人", "連鎖攻擊第二個敵人");
        const char *tip = i == 0 ? practice_text("DELAY THE SLAM", "暂停石像重击", "暫停石像重擊")
                                 : practice_text("LET THEM GROUP UP", "等敌人聚在一起", "等敵人聚在一起");
#ifndef PRACTICE_TOUCH
        if (g->flanks && i == 0)
            tip = practice_text("HOLD ONE SIDE", "控制一边", "控制一邊");
#endif
        gfx_fill_rect(x, CARD_Y, CARD_W, CARD_H, RGB565(23, 17, 23));
        gfx_rect(x, CARD_Y, CARD_W, CARD_H, color);
        if (g->rune_pick_arena == i) {
            gfx_rect(x - 2, CARD_Y - 2, CARD_W + 4, CARD_H + 4, 0xffff);
            gfx_fill_rect(x + 3, CARD_Y + CARD_H - 5, CARD_W - 6, 2, color);
        }
        font_draw(x + (CARD_W - font_text_width(name, 2)) / 2, CARD_Y + 7, name, color, 2);
        font_draw(x + (CARD_W - font_text_width(desc, 1)) / 2, CARD_Y + 29, desc, 0xffff, 1);
        font_draw(x + (CARD_W - font_text_width(tip, 1)) / 2, CARD_Y + 44, tip, color, 1);
    }
    const char *nav = g->pad_active
        ? practice_text("LEFT / RIGHT    A SELECT    B SKIP", "左右选择    A 确定    B 跳过", "左右選擇    A 確定    B 跳過")
        : practice_text("LEFT/RIGHT   ENTER/CLICK   ESC/RMB TO SKIP", "左右选择  ENTER 或点击    ESC 或右键跳过",
                        "左右選擇  ENTER 或點擊    ESC 或右鍵跳過");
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
    if (!paused && !g->title_action)
        again = g->pad_active ? practice_text("A    PLAY AGAIN", "A    再战", "A    再戰")
                              : practice_text("ENTER    PLAY AGAIN", "ENTER    再战", "ENTER    再戰");
#ifndef PRACTICE_TOUCH
    if (g->arena == ARENA_LOST)
        again = g->pad_active ? practice_text("A    RETRY THIS FIGHT", "A    本波再战", "A    本波再戰")
                              : practice_text("ENTER    RETRY THIS FIGHT", "ENTER    本波再战", "ENTER    本波再戰");
#endif
    if (paused && !g->title_action)
        again = g->pad_active ? practice_text("A    RESUME", "A    继续", "A    繼續")
                              : practice_text("ENTER    RESUME", "ENTER    继续", "ENTER    繼續");
    const char *title_label = practice_text("TITLE", "返回主菜单", "返回主選單");
    action_button(PRIMARY_Y, again, !g->title_action);
    action_button(TITLE_Y, title_label, g->title_action);
    int waves = won ? 2 : g->s.w.nmon > 1 ? 1 : 0;
    int rune = g->sparring.rune_eff;
    const char *rune_label = rune ? T(rune_name(rune)) : practice_text("NO RUNE", "无符文", "無符文");
    char summary[80];
    snprintf(summary, sizeof summary, practice_text("WAVES %d/2    %s    %d SEC", "完成 %d/2 波    %s    %d 秒",
             "完成 %d/2 波    %s    %d 秒"), waves, rune_label, g->s.w.tick / TICK_HZ);
    font_draw_centered(88, summary, LIGHT, 0, 1);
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

/* Keep incoming attacks above the control strip even near the room edge. */
static const char *warning(const World *w)
{
    bool frozen = false, danger = false;
    for (int i = 0; i < w->nmon; i++) {
        const Monster *m = &w->mon[i];
        if (!m->alive)
            continue;
        if (m->freeze) {
            frozen = true;
            continue;
        }
        if (!m->windup)
            continue;
        if (m->type == MT_GOLEM)
            return practice_text("HEAVY SLAM    LEAVE THE LARGE RING", "重击    离开大红环", "重擊    離開大紅環");
        else
            danger = true;
    }
    if (danger)
        return practice_text("STEP OUT OF THE RED RING", "离开红环", "離開紅環");
    if (frozen)
        return practice_text("FROZEN    ATTACKS PAUSED", "冻结    攻击暂停", "凍結    攻擊暫停");
    return NULL;
}

#ifndef PRACTICE_TOUCH
static void link_button(const Game *g, bool reel)
{
    const World *w = &g->s.w;
    const int x = reel ? LINK_LEFT : LINK_RIGHT;
    const char *key = reel ? (g->pad_active ? "Y" : "2") : (g->pad_active ? "LB" : "3");
    const char *name = reel ? practice_text("PULL", "聚敌", "聚敵") : practice_text("RUSH", "突进", "突進");
    const uint16_t color = reel ? TEAL : GOLD;
    char label[32];
    snprintf(label, sizeof label, "%s %s", key, name);
    gfx_fill_rect(x, LINK_Y, LINK_W, LINK_H, RGB565(39,32,43));
    gfx_rect(x, LINK_Y, LINK_W, LINK_H, w->link_cd ? RGB565(98,92,103) : color);
    font_draw(x+(LINK_W-font_text_width(label,1))/2, LINK_Y+4, label, w->link_cd ? LIGHT : color, 1);
    gfx_hline(x+2, LINK_Y+LINK_H-3, (LINK_W-4)*(PRACTICE_LINK_CD-w->link_cd)/PRACTICE_LINK_CD, color);
}
#endif

static void controls(const Game *g)
{
    char buf[100];
    const World *w = &g->s.w;
    const char *alert = warning(w);
    const char *wave = w->nmon == 1
        ? practice_text("WAVE 1/2    SKELETON", "第一波    骷髅", "第一波    骷髏")
        : practice_text("WAVE 2/2    SKELETON + GOLEM", "第二波    骷髅 + 石像", "第二波    骷髏 + 石像");
#ifndef PRACTICE_TOUCH
    if (w->nmon > 1 && g->flanks)
        wave = practice_text("WAVE 2/2    TWO FLANKERS", "第二波    左右骷髅", "第二波    左右骷髏");
#endif
    if (w->nmon == 1 && g->arena == ARENA_READY)
        wave = g->start_right
            ? practice_text("WAVE 1/2    SKELETON ON LEFT", "第一波    骷髅在左边", "第一波    骷髏在左邊")
            : practice_text("WAVE 1/2    SKELETON ON RIGHT", "第一波    骷髅在右边", "第一波    骷髏在右邊");
#ifndef PRACTICE_TOUCH
    if (w->nmon > 1 && w->h.barrier > 0) {
        snprintf(buf, sizeof buf, practice_text("SHIELD %d    %d SEC", "护盾 %d    %d 秒", "護盾 %d    %d 秒"),
                 (int)(w->h.barrier+.99), (w->h.barrier_t+TICK_HZ-1)/TICK_HZ);
        wave = buf;
    } else if (w->nmon > 1 && w->h.haste_t) {
        snprintf(buf, sizeof buf, practice_text("ATTACK SPEED +20%%    %d SEC", "攻击速度 +20%%    %d 秒", "攻擊速度 +20%%    %d 秒"),
                 (w->h.haste_t+TICK_HZ-1)/TICK_HZ);
        wave = buf;
    }
#endif
    font_draw_centered(179, wave, GOLD, 0, 1);
#ifndef PRACTICE_TOUCH
    link_button(g, true);
    link_button(g, false);
#endif
#ifndef PRACTICE_TOUCH
    if (w->nmon == 1 && w->mon[0].windup && !g->stepped_clear)
        alert = g->pad_active
            ? practice_text("RED RING    WALK OUT WITH THE STICK", "红环    方向键移到环外", "紅環    方向鍵移到環外")
            : practice_text("RED RING    WASD OR CLICK OUTSIDE", "红环    WASD 或点击环外", "紅環    WASD 或點擊環外");
    if (w->nmon == 1 && !alert && g->first_reply_t > 0) {
        const char *reply = g->stepped_clear
            ? (g->pad_active ? practice_text("CLEAR!    HOLD X TO STRIKE", "已闪开    按住 X 攻击", "已閃開    按住 X 攻擊")
                             : practice_text("CLEAR!    HOLD 1 OR CLICK THE FOE", "已闪开    按住 1 或点击敌人", "已閃開    按住 1 或點擊敵人"))
            : practice_text("HIT!    STEP OUT BEFORE THE RING FILLS", "受到攻击    红环充满前离开", "受到攻擊    紅環充滿前離開");
        font_draw_centered(194, reply, g->stepped_clear ? TEAL : GOLD, 0, 1);
    } else
#endif
    if (alert)
        font_draw_centered(194, alert, LIGHT, 0, 1);
#ifndef PRACTICE_TOUCH
    else if (w->practice_mark)
        font_draw_centered(194, g->flanks
            ? practice_text("LEFT FIRST    STEP LEFT FOR FASTER ATTACKS", "左边先到    向左移动提高攻击速度", "左邊先到    向左移動提高攻擊速度")
            : practice_text("HEAVY SLAM    STEP UP FOR A SHIELD", "石像重击    向上移动获得护盾", "石像重擊    向上移動獲得護盾"), TEAL, 0, 1);
#endif
    else if (g->pad_active && g->arena == ARENA_READY)
        font_draw_centered(194, practice_text("MOVE OR ATTACK TO ENGAGE", "移动或攻击开始战斗", "移動或攻擊開始戰鬥"), LIGHT, 0, 1);
    else if (g->pad_active)
        font_draw_centered(194, practice_text("STEP AWAY BEFORE THE RING FILLS", "红环充满前离开", "紅環充滿前離開"), LIGHT, 0, 1);
    else
        font_draw_centered(194, practice_text("HOLD LEFT CLICK ON A FOE TO CHASE AND STRIKE",
                           "按住左键攻击敌人", "按住左鍵攻擊敵人"), LIGHT, 0, 1);
    if (g->pad_active) {
        font_draw_centered(209, practice_text("STICK MOVE    HOLD X ATTACK    B DODGE",
                           "方向键移动    按住 X 攻击    B 闪避", "方向鍵移動    按住 X 攻擊    B 閃避"), LIGHT, 0, 1);
        snprintf(buf, sizeof buf, practice_text("PRESS LS POTION (%d)    A PAUSE",
                 "按下 LS 药水 (%d)    A 暂停", "按下 LS 藥水 (%d)    A 暫停"), w->h.potions);
    } else {
        font_draw_centered(209, practice_text("WASD MOVE    HOLD 1 ATTACK    SHIFT DODGE",
                           "WASD 移动    按住 1 攻击    SHIFT 闪避", "WASD 移動    按住 1 攻擊    SHIFT 閃避"), LIGHT, 0, 1);
        snprintf(buf, sizeof buf, practice_text("Q POTION (%d)    ESC / RIGHT CLICK PAUSE",
                 "Q 药水 (%d)    ESC 或右键暂停", "Q 藥水 (%d)    ESC 或右鍵暫停"), w->h.potions);
    }
    if (g->recovery_t > 0) {
        const char *heal = g->pad_active
            ? practice_text("LOW HP    PRESS LS TO HEAL", "生命低    按下 LS 使用药水", "生命低    按下 LS 使用藥水")
            : practice_text("LOW HP    Q OR CLICK TO HEAL", "生命低    Q 或点击使用药水", "生命低    Q 或點擊使用藥水");
        const char *pause = g->pad_active ? practice_text("A PAUSE", "A 暂停", "A 暫停")
                                          : practice_text("ESC PAUSE", "ESC 暂停", "ESC 暫停");
        gfx_fill_rect(HEAL_X, HEAL_Y, HEAL_W, HEAL_H, RGB565(84, 25, 23));
        gfx_rect(HEAL_X, HEAL_Y, HEAL_W, HEAL_H, GOLD);
        font_draw(HEAL_X + (HEAL_W - font_text_width(heal, 1)) / 2, 224, heal, GOLD, 1);
        font_draw(233, 224, pause, TEAL, 1);
    } else
        font_draw_centered(224, buf, TEAL, 0, 1);
}

static void footer(const Game *g)
{
    gfx_fill_rect(0, 172, SCREEN_W, 68, INK);
    gfx_hline(0, 172, SCREEN_W, RGB565(118, 75, 47));
    if (g->arena == ARENA_CHOICE) {
        const char *receipt = g->potion_refilled
            ? practice_text("POTION REFILLED    1/1", "药水恢复    1/1", "藥水恢復    1/1")
            : practice_text("POTION READY    1/1", "药水    1/1", "藥水    1/1");
#ifndef PRACTICE_TOUCH
        font_draw(ROUTE_X, 177, receipt, TEAL, 1);
        const char *nav = practice_text("UP/DOWN PICK    FULL HP", "上下选择    生命恢复", "上下選擇    生命恢復");
        font_draw(SCREEN_W - ROUTE_X - font_text_width(nav, 1), 177, nav, LIGHT, 1);
        for (int i = 0; i < 2; ++i) {
            bool active = g->flanks == i;
            int y = ROUTE_Y + i * ROUTE_STEP;
            const char *name = i
                ? practice_text("2 SKELETONS", "双骷髅", "雙骷髏")
                : practice_text("SKELETON + GOLEM", "骷髅 + 石像", "骷髏 + 石像");
            const char *tip = i
                ? practice_text("BOTH SIDES   LEFT FOR HASTE", "左右攻击    向左加速", "左右攻擊    向左加速")
                : practice_text("SLAM   MOVE UP FOR SHIELD", "重击    向上获得护盾", "重擊    向上獲得護盾");
            gfx_fill_rect(ROUTE_X, y, ROUTE_W, ROUTE_H, active ? RGB565(76, 42, 23) : INK);
            gfx_rect(ROUTE_X, y, ROUTE_W, ROUTE_H, active ? GOLD : RGB565(99, 81, 69));
            if (active) font_draw(ROUTE_X + 5, y + 6, ">", GOLD, 1);
            font_draw(ROUTE_X + 17, y + 6, name, active ? GOLD : LIGHT, 1);
            font_draw(ROUTE_X + ROUTE_W - 10 - font_text_width(tip, 1), y + 6, tip, LIGHT, 1);
        }
#else
        font_draw_centered(184, receipt, TEAL, 0, 1);
        font_draw_centered(201, practice_text("NEXT    SKELETON + GOLEM    FULL HP",
                           "第二波    骷髅 + 石像    生命恢复", "第二波    骷髏 + 石像    生命恢復"), GOLD, 0, 1);
        font_draw_centered(218, practice_text("WALK OUT OF THE LARGE RING BEFORE THE SLAM",
                           "石像重击前离开大红环", "石像重擊前離開大紅環"), LIGHT, 0, 1);
#endif
    } else if (g->arena == ARENA_WON || g->arena == ARENA_LOST || g->arena == ARENA_PAUSED) {
        const char *nav = g->pad_active
            ? practice_text("UP / DOWN    A SELECT    B TITLE", "上下选择    A 确定    B 返回主菜单", "上下選擇    A 確定    B 返回主選單")
            : practice_text("UP / DOWN    ENTER OR CLICK    ESC TITLE", "上下选择    ENTER 或点击    ESC 返回主菜单",
                            "上下選擇    ENTER 或點擊    ESC 返回主選單");
        font_draw_centered(191, nav, GOLD, 0, 1);
        const char *next = practice_text("MANUAL RUN    NO SAVE", "手动短战    不存档", "手動短戰    不存檔");
#ifndef PRACTICE_TOUCH
        if (g->arena == ARENA_LOST && !g->title_action)
            next = g->s.w.nmon > 1
                ? practice_text("WAVE 2    FULL HP    SAME RUNE AND FOES", "第二波    满血再战    符文和敌人不变", "第二波    滿血再戰    符文和敵人不變")
                : practice_text("WAVE 1    FULL HP    SAME SIDE", "第一波    满血再战    位置不变", "第一波    滿血再戰    位置不變");
        else
#endif
        if (g->arena != ARENA_PAUSED && !g->title_action)
            next = g->start_right
                ? practice_text("NEXT RUN    START ON LEFT", "再战    从左边开始", "再戰    從左邊開始")
                : practice_text("NEXT RUN    START ON RIGHT", "再战    从右边开始", "再戰    從右邊開始");
        font_draw_centered(212, next, LIGHT, 0, 1);
    } else {
        controls(g);
    }
}

void practice_render(const Game *g)
{
    if (g->arena != ARENA_FIGHT)
        render_set_alpha(256);
    render_world(&g->s.w, &g->sparring);
    status_bar(g);
    if (g->arena == ARENA_CHOICE)
        render_choice(g);
    else if (g->arena == ARENA_PAUSED || g->arena == ARENA_WON || g->arena == ARENA_LOST)
        render_result(g);
    footer(g);
}
#endif
