/*
 * world.h - the dungeon floor currently being fought through.
 *
 * Nothing here is saved: floors are regenerated from the profile. All
 * storage is fixed-size, so a floor transition never allocates.
 */
#ifndef AD_WORLD_H
#define AD_WORLD_H

#include "defs.h"
#include "stats.h"
#include "skills.h"
#include "bark.h"
#include "../core/sound.h"
#include "../core/fixed.h"
#include "../core/rng.h"

#define MAP_W 48
#define MAP_H 32
#define MAX_MON    64       /* hit masks are uint64_t: one bit per monster */
#define MAX_PROJ   48
#define MAX_DROP   12
#define MAX_FLOAT  40
#define MAX_FX     64
#define MAX_GROUND 16
#define MAX_ALLY   9
#define MAX_CORPSE 16
#define MAX_ORB    6
#define DOT_KINDS  4            /* burn, poison, bleed, shadow */

typedef char mon_mask_fits[MAX_MON <= 64 ? 1 : -1];

enum { CELL_WALL, CELL_FLOOR, CELL_STAIRS };

typedef enum { MT_SKELETON, MT_BAT, MT_GHOUL, MT_SPIDER, MT_IMP, MT_CULTIST, MT_GOLEM, MT_COUNT } MonType;
/* Not in the random pools (MT_COUNT): the butcher (world_butcher.c). */
#define MT_BUTCHER MT_COUNT
#define MON_TYPES  (MT_COUNT + 1)

typedef struct {
    const char *name;
    double hp, dmg;      /* multipliers on the floor's base values */
    fx speed;            /* px per tick */
    uint8_t ranged;
    uint8_t element;     /* element of its attacks (resistances apply) */
    int min_floor;
    int atk_ticks;
} MonDef;

extern const MonDef mon_defs[MON_TYPES];

/* Monsters with a story of their own (Monster.special). */
enum { MS_NONE, MS_HUNT, MS_BUTCHER };

/* Champion affixes (elites): one below floor 30, two from there on. */
enum { CH_FAST = 1, CH_STURDY = 2, CH_VAMPIRIC = 4, CH_VOLATILE = 8, CH_WARDED = 16, CH_FRENZIED = 32 };
#define CH_KINDS 6

typedef struct {
    uint8_t alive, type, elite, boss, aggro;
    uint8_t champ;       /* CH_* bits */
    uint8_t goblin;      /* treasure goblin: flees, then portals away */
    uint8_t wave;        /* part of an event wave (ambush, cursed chest) */
    uint8_t special;     /* MS_*: bloodmarked champion, the butcher */
    int8_t  face;
    fx      x, y;
    fx      px, py;      /* position at the previous tick (render interpolation) */
    double  hp, max_hp, dmg;
    int16_t atk_cd, flash, anim, slam_cd;
#ifdef PRACTICE_TOUCH
    int8_t recoil_x, recoil_y;
    uint8_t recoil_t;            /* sprite only, never displaces the warning */
#endif
    int16_t windup;      /* boss slam wind-up ticks left (a ring fills on the ground) */
    int16_t weak_t;      /* opened by a perfect dodge: takes WEAK_MULT damage */
    uint8_t dodged;      /* the hero rolled out of this wind-up */
    int16_t freeze, stun, chill, immob, vuln;          /* status timers (ticks) */
    int16_t dot_t[DOT_KINDS];
    double  dot_dps[DOT_KINDS];
} Monster;

static inline bool mon_cc(const Monster *m) { return m->freeze > 0 || m->stun > 0 || m->chill > 0 || m->immob > 0; }
static inline bool mon_dotted(const Monster *m)
{
    return m->dot_t[0] > 0 || m->dot_t[1] > 0 || m->dot_t[2] > 0 || m->dot_t[3] > 0;
}

/* One hit, before the damage pipeline (see deal_damage). */
typedef struct {
    double   base;        /* weapon damage x skill damage */
    uint8_t  element, status;
    int16_t  status_dur;
    uint8_t  skill;       /* class skill index, NO_SKILL for weapon / thorns */
    uint32_t flags;       /* RF_VULN ... */
    bool     dot, minion;
    uint8_t  sig;         /* thrown by a signature power: never triggers another */
    uint8_t  rune;        /* a runeword effect: never feeds a rune trigger */
    double   crit_add, op_add, lucky;
} Hit;

typedef enum { PJ_SKILL, PJ_ENEMY, PJ_MINION } ProjKind;
typedef struct {
    uint8_t alive, kind;
    uint8_t pierce, ground, vfx, explode, wander;
    uint8_t ret, returned;   /* RF_RETURN: turns back once, then flies home */
    uint8_t sig;             /* SIGP_* (world_sig.c) */
    int16_t radius;          /* explosion radius, 0 = single target */
    int16_t life;
    fx x, y, vx, vy, px, py;
    uint64_t hit_mask;       /* monsters already pierced */
    Hit hit;
    double enemy_dmg;
    uint8_t enemy_el;
} Proj;

/* A damaging patch on the floor (earthquake, poison cloud, burning ground...). */
typedef struct {
    uint8_t alive, follow, vfx;
    int16_t r, t, dur, every;
    fx x, y;
    Hit hit;                  /* per pulse */
    uint16_t color;
} Ground;

typedef struct { uint8_t alive; fx x, y; int16_t t; Item item; } Drop;

typedef enum { FL_TEXT, FL_DMG, FL_BIG, FL_MEGA } FloatKind;   /* FL_MEGA: signature hits */
typedef struct { uint8_t alive, kind; int16_t x, y, t; uint16_t color; char text[32]; } Floater;

#define LOOT_LOG 8
typedef struct { char name[LOOT_LOG][40]; uint16_t color[LOOT_LOG]; uint8_t n; } LootLog;

typedef enum { FX_SLASH, FX_BOOM, FX_NOVA, FX_BOLT, FX_WHIRL, FX_WARN, FX_METEOR, FX_PUFF, FX_HEAL, FX_LEVEL,
               FX_DASH, FX_RAISE, FX_SKYBOLT, FX_SHARDS, FX_FIRERING, FX_FALL,
               FX_STAR, FX_CRESCENT, FX_VORTEX, FX_REAP, FX_SPARK, FX_GIB } FxKind;
typedef struct { uint8_t alive, kind, vfx; int16_t x, y, x2, y2, t, dur, r; uint16_t color; } Effect;

typedef enum { AK_SKELETON, AK_MAGE, AK_WOLF } AllyKind;
typedef struct {
    uint8_t alive, kind, element, skill;
    int8_t  face;
    fx x, y, px, py;
    int16_t atk_cd, anim, flash, rise;
} Ally;

typedef struct { uint8_t alive; fx x, y; int16_t t; } Corpse;
typedef struct { uint8_t alive; fx x, y; int16_t t; } Orb;  /* health potion on the ground */

typedef enum { TGT_NONE, TGT_MON, TGT_DROP, TGT_STAIRS, TGT_OBJECT } TargetKind;

/* Signature builds (world_sig.c): meteors on their way, screen shake and
 * flash, and per-second limits that keep the effects readable. */
#define MAX_METEOR 8
typedef struct { uint8_t alive; int16_t t, x, y; } SigMeteor;
typedef struct {
    SigMeteor met[MAX_METEOR];
    int16_t shake_t, shake_px, flash_t;
    int16_t hitstop;         /* frames the game layer holds the world still after a heavy blow */
    double res;              /* resonance: [x] damage dealt, [/] damage taken (1 = no signature) */
    uint16_t flash_color;
    int16_t heal_t;          /* ticks left in the current healing window */
    double healed;           /* fraction of life healed in it (capped) */
    int last_bolt, last_nova, last_boom, booms;  /* tick + 1 of the last of each (0 = never) */
    int spears;              /* bone spears cast (every sixth is a giant) */
} SigState;

/* Mythic powers in combat (world_myth.c): timers and per-tick limits. */
typedef struct {
    int16_t star_t, void_t, void_pull, stop_cd, stop_t, dragon_t, devour_t, blink_cd, undying_cd, magma_t;
    int16_t streak, streak_t;  /* Greaves of the Slaughter: [x] % and ticks left */
    int16_t hits;              /* direct hits, for Worldsplitter's every fifth */
    int16_t vx, vy;            /* the singularity (px) */
    int16_t eye_cd, thunder_cd, blade_cd;
    int burst_tick, bursts;    /* explosions this tick (tick + 1) */
    uint8_t blade_a;           /* angle of the circling blades */
} MythRT;

/* What the player asks of the hero this tick (set by the game layer from
 * keyboard and mouse; all zero on the calculator and in simulations). */
typedef struct {
    bool active;          /* any steering input this tick */
    int8_t mx, my;        /* WASD -1..1, touch build -100..100 */
    bool click;           /* left button went down this tick */
    bool hold;            /* left button held */
    fx tx, ty;            /* cursor in world pixels */
    int8_t cast;          /* skill bar slot to cast, -1 none */
    bool potion;
    bool dodge;
} HeroCommand;

/* The door the hero came through (doors.h): a curse and a reward on this floor; 0 = none. */
typedef struct { uint8_t curse, reward; } Door;

/* Manual control state, kept while the player steers. */
typedef struct {
    int manual_t;         /* ticks of manual control left (auto battle resumes at 0) */
    int target;           /* monster to attack, -1 none */
    int drop;             /* drop to pick up, -1 none */
    bool dest;            /* walking to (dx, dy) */
    fx dx, dy;
    int8_t cast;          /* queued bar slot, -1 none */
    int16_t cast_t;       /* ticks the queued cast keeps trying */
    int16_t stairs_msg_t;
} ControlRT;

/* One event on every ordinary floor (events.c, events_d4.c). */
typedef enum {
    EV_NONE, EV_GOBLIN, EV_SHRINE, EV_AMBUSH, EV_CHEST, EV_FALLEN,
    EV_HARVEST,      /* blood harvest: slay a quota of foes before time runs out */
    EV_CURSED,       /* cursed shrine: survive three waves */
    EV_HUNT,         /* a bloodmarked champion and its guard */
    EV_RIFT,         /* hell rift: it spills monsters until it collapses */
    EV_COUNT
} FloorEventKind;
typedef enum { SH_BLESSED, SH_LETHAL, SH_GREED, SH_WISDOM, SH_FRENZY, SH_PROTECT, SH_COUNT } ShrineKind;
typedef enum { ES_WAITING, ES_RUNNING, ES_DONE } EventState;
typedef struct {
    uint8_t kind, state, shrine;  /* FloorEventKind, EventState, ShrineKind */
    int16_t t;                    /* goblin: ticks left before its portal */
    int cx, cy;                   /* the object's cell (shrine, chest, fallen adventurer) */
    int wave_left;                /* event monsters still alive */
    int16_t goal, count;          /* harvest: kills needed / made */
    int16_t stage, spawn_t;       /* cursed shrine wave; ticks to the next spawn */
} FloorEvent;

/* Last notable hit, broken down by damage bucket (HERO > COMBAT page). */
typedef struct {
    double base, stat, add, mult, vuln, crit, op, total;
    uint8_t skill, element;
    bool is_vuln, is_crit, is_op;
} HitLog;

typedef struct {
    double hits, crits, vulns, ops, total;
    double sig;               /* damage from signature powers */
} HitStats;

typedef struct {
    fx  x, y;
    fx  px, py;           /* previous tick position (render interpolation) */
    double hp;
    double barrier;       /* absorbs damage first */
    int barrier_t;
    double res;           /* fury / mana / energy / essence / spirit / vigor */
    int atk_cd;
    int skill_cd[CLASS_SKILLS];
    int channel_t, channel_skill;
    int strike_t, strike_x, strike_y, strike_skill, strike_hits;
    int dash_t, dash_skill;
    fx dash_vx, dash_vy;
    uint64_t dash_hit;
    int buff_t[BUFF_COUNT];
    double buff_val[BUFF_COUNT];
    uint8_t imbue_el, imbue_st;
    uint32_t imbue_flags;
    uint8_t imbue_skill;
    int haste_t;
    int echo_t;              /* RF_ECHO: ticks until the skill casts again */
    uint8_t echo_skill;
    bool echoing;            /* the current cast is an echo (weaker, never echoes) */
    int dodge_t, dodge_cd;   /* roll ticks left (no damage taken), cooldown */
    fx dodge_vx, dodge_vy;
    int potions, potion_cd;
    int stacks, stacks_t; /* ferocity / berserker stacks */
    int target_kind, target_idx;
    int8_t face;
    int anim, flash, dead_t, attack_t, cast_t;
    int stuck;            /* ticks left following the grid path after a snag */
    int idle_ticks;       /* ticks without a kill/pickup: failsafe floor reset */
    int engage;           /* px the hero closes to before attacking */
    bool moving;
} HeroRT;

#ifdef PRACTICE_TOUCH
typedef struct {
    fx x, y, from_x, from_y;
    int throw_cd, pulse_cd, lift, life, wind, after;
    int order, pending, grace, hit_count, travel;
    int cast_aim;
    bool directed, step, linked, wide;
    uint64_t targets;
} Lamp;
#endif

typedef struct {
    uint8_t cell[MAP_H][MAP_W];
    uint8_t var[MAP_H][MAP_W];
    uint8_t seen[MAP_H][MAP_W];
    int16_t fh[MAP_H][MAP_W];  /* path distance from the hero (monsters chase with it) */
    int16_t ft[MAP_H][MAP_W];  /* path distance from the hero's target */
    int floor, theme;
    int cls;
    char boss_name[64];
    uint16_t accent;           /* build colour: staff orb, buff glow */
    bool boss_floor;
#ifdef GFX_HD
#ifdef PRACTICE_TOUCH
    bool chapter, finisher;
    bool tower, wick_taken;
    int ward_hit_until;
    fx ward_dx, ward_dy;
    bool ward_broken;
    int ward_split_t; /* earlier expiry when two shields overlap */
    double ward_cap; /* surviving layer, never replenished on expiry */
    int lane_open_until; /* actual recovery after a missed or interrupted charge */
    int lane, lane_end; /* 0 ready, 1 winding, 2 spent */
    fx lane_x, lane_y, lane_dx, lane_dy;
    Lamp lamp;
    bool aimed;
    int8_t aim;  /* 1/64 turn, independent of movement and the last swing */
    int tower_impact, impact_x, impact_y; /* resolved sentinel strike, fixed ground position */
    uint8_t links;
    int last_contact;
    uint64_t shove_targets;
    uint8_t weapon_heavy, blade_hand, strike_count;
    uint8_t technique, breaks, counters, outward_hits, return_hits;
    int8_t stick_x, stick_y, sweep; /* percent movement and captured blade angle */
#else
    enum { MARK_NONE, MARK_WARD, MARK_HASTE } practice_mark;
    enum { LINK_NONE, LINK_REEL, LINK_RUSH } link_order;
    int link_cd, link_ticks, rush_to; /* desktop manual practice only */
    unsigned reel_mask;
    int mark_x, mark_y; /* floor pixels, one optional pickup per second fight */
#endif
    bool practice;        /* desktop arena, no loot or progression */
    int8_t swing_face, swing_lift;  /* visual aim at contact, zero face on a miss */
#endif
    int quota, kills;
    int stairs_x, stairs_y;    /* cell */
    HeroRT h;
    Monster mon[MAX_MON];
    int nmon;
    Proj pj[MAX_PROJ];
    Drop dr[MAX_DROP];
    Floater fl[MAX_FLOAT];
    Effect fx[MAX_FX];
    Ground gr[MAX_GROUND];
    Ally al[MAX_ALLY];
    Corpse co[MAX_CORPSE];
    Orb orb[MAX_ORB];
    Stats st;
    Rng rng;
    int tick;
    int ft_target_cell;
    uint8_t dmg_numbers;       /* DamageNumbers option */
    /* Message line shown over the battle view (loot, level ups...). */
    char msg[112];
    uint16_t msg_color;
    int msg_t;
    /* Big centred banner for ancestral / unique / mythic drops. */
    char banner[80];
    uint16_t banner_color;
    int banner_t;
    HitLog last_big;
    HitStats hs;               /* this floor's hit statistics */
    FloorEvent ev;
    SigState sig;
    MythRT myth;
    uint8_t core_skill;        /* the preset's core skill: mythic hits carry its numbers */
    int butcher_t;             /* ticks until the butcher walks in (0 = not this floor) */
    int16_t hook_t, hook_cd;   /* his chain: wind-up left, then cooldown */
    bool hook_dodged;          /* the hero rolled while the hook wound up */
    uint8_t perfect_dodges;    /* this floor: a boss felled after one drops an extra legendary */
    HeroCommand cmd;
    ControlRT ctl;
    Door door;
    int16_t chain_left;        /* RF_CHAIN bursts left this second (keeps chain reactions sane) */
    int16_t rune_cd, rune_crits, rune_swift;   /* runeword inner cooldown and trigger counters */
    /* Carried across floors: the shrine blessing, the remarks, recent loot. */
    LootLog loot;
    uint8_t shrine;            /* ShrineKind of the active blessing */
    int shrine_t;              /* ticks left, 0 = none */
    BarkState bark;
    /* Kill-rate tracking for offline gains. */
    int minute_ticks, minute_kills;
    /* Events for the game layer, cleared each tick. */
    bool ev_died, ev_floor_done, ev_stuck;
    int ev_lore;               /* lost page found: page + 1 (the session queues it) */
    uint64_t snd;              /* SoundId bits of this tick, played by the game layer */
} World;

void world_init_floor(World *w, const Profile *p, int floor);
void world_tick(World *w, Profile *p);
void world_refresh_stats(World *w, const Profile *p);
void world_message(World *w, const char *text, uint16_t color);
/* Remember a notable pickup (newest first, LOOT_LOG kept) for the side panel. */
void world_log_loot(World *w, const char *name, uint16_t color);
void world_banner(World *w, const char *text, uint16_t color);
static inline void world_sound(World *w, int id) { w->snd |= (uint64_t)1 << id; }
static inline bool world_shrine(const World *w, int kind) { return w->shrine_t > 0 && w->shrine == kind; }
/* Remember current positions as "previous" (start of tick / after spawning). */
void world_snapshot_positions(World *w);
double world_max_res(const World *w);

/* Exposed for tests. */
bool world_walkable(const World *w, int cx, int cy);
int  world_alive_monsters(const World *w);

static inline int px_to_cell(fx v) { return FX_TO_INT(v) >> TILE_SHIFT; }
static inline fx cell_center(int c) { return FX_FROM_INT(c * TILE_SIZE + TILE_SIZE / 2); }

#endif
