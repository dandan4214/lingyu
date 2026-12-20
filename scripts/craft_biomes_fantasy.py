"""
灵屿 · 奇幻四大秘境地貌（lava 岩浆 / swamp 毒沼 / ice 冰海 / starlight 液态星光）16 套旗舰奇观精绘模块
每地貌 4 套高辨识度、风格迥异、4 阶连续进化 + 终极 animFx 动效的旗舰主景：
- 🌋 岩浆（lava）：黑曜熔炉高塔、赤炎火山神龛、熔岩紫晶尖塔、炽风热气球港
- 🍄 毒沼（swamp）：擎天荧光巨菇、沼泽炼金木屋、幽光垂柳灵潭、孢子灯廊木桥
- ❄️ 冰海（ice）：极光冰晶圣殿、寒海极光灯塔、雪松暖灯村落、冰封破冰飞艇港
- ✨ 液态星光（starlight）：星海浑天巨仪、弯月星海圣树、浮空星海云城、银河热气球星港
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from import_ai_landmark import add_biome_bottom_underglow, draw_biome_foundation_skirt
from landmark_engine import (
    PAL,
    draw_banner,
    draw_brazier,
    draw_canopy,
    draw_crystal,
    draw_dome,
    draw_gable_roof,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_soft_root,
    draw_sparkle,
    draw_thick_seg,
    draw_willow,
    put,
    save_landmark,
)

OBS_TOP = (PAL["obs_h"], PAL["obs_l"])
OBS_L = (PAL["obs_l"], PAL["obs_m"])
OBS_R = (PAL["obs_m"], PAL["obs_d"])
WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
ICE_TOP = (PAL["snow"], PAL["ice_h"])
ICE_L = (PAL["ice_h"], PAL["ice_l"])
ICE_R = (PAL["ice_m"], PAL["ice_d"])
STAR_TOP = (PAL["star_p"], PAL["star_h"])
STAR_L = (PAL["star_h"], PAL["star_l"])
STAR_R = (PAL["star_m"], PAL["star_d"])
LAVA4 = (PAL["lava_d"], PAL["lava_m"], PAL["lava_l"], PAL["lava_h"])
SHROOM4 = (PAL["shroom_d"], PAL["shroom_m"], PAL["shroom_l"], PAL["shroom_h"])
ICE4 = (PAL["ice_d"], PAL["ice_m"], PAL["ice_l"], PAL["snow"])
STAR4 = (PAL["star_d"], PAL["star_m"], PAL["star_l"], PAL["star_p"])
GOLD4 = (PAL["gold_d"], PAL["gold_m"], PAL["gold_l"], PAL["gold_h"])


def draw_snow_pine(img: Image.Image, px: int, by: int, h: int) -> None:
    for dy in range(4):
        put(img, px, by - dy, PAL["wood_d"])
    tiers = max(2, h // 5)
    for t in range(tiers):
        ty = by - 3 - t * 4
        span = max(2, (tiers - t) * 2 + 1)
        for dy in range(4):
            w = max(0, span - dy)
            for dx in range(-w, w + 1):
                c = PAL["snow"] if dy >= 2 else (PAL["pine_l"] if dx <= 0 else PAL["pine_d"])
                put(img, px + dx, ty - dy, c)


def draw_mushroom(img: Image.Image, mx: int, by: int, stem_h: int, stem_w: int, cap_rx: int, cap_ry: int, spots: bool = True) -> None:
    for dy in range(stem_h):
        hw = max(1, int(round(stem_w * (1.15 - 0.3 * (dy / max(1, stem_h))))))
        for dx in range(-hw, hw + 1):
            put(img, mx + dx, by - dy, PAL["ivory_h"] if dx < 0 else (PAL["ivory_m"] if dx == 0 else PAL["ivory_d"]))
    cy = by - stem_h
    draw_dome(img, mx, cy, cap_rx, cap_ry, SHROOM4, rim=PAL["shroom_p"])
    if spots and cap_rx >= 7:
        for sx, sy in ((-cap_rx // 2, -cap_ry // 2), (cap_rx // 3, -cap_ry // 2 - 1), (0, -cap_ry + 2)):
            put(img, mx + sx, cy + sy, PAL["neon_g"])
            put(img, mx + sx + 1, cy + sy, PAL["shroom_p"])


# ============================================================================
# 🌋 岩浆（lava）4 套旗舰
# ============================================================================
def craft_obsidian_forge(pub: Path) -> dict:
    """岩浆 01：黑曜熔炉高塔：炽热石砧 → 黑曜铁匠炉 → 火山熔炉塔 → 星火巨炉天工殿（v2 冷却玄武岩火山岛礁有机融合）"""
    W, H = 148, 138
    CX, CY = 74, 98

    VOLC_TOP = (PAL["stone_h"], PAL["stone_l"])
    VOLC_L = (PAL["stone_l"], PAL["stone_m"])
    VOLC_R = (PAL["stone_m"], PAL["obs_l"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "lava", CX, CY + 5, rx=22, ry=10, thickness=4, seed=401, lava_fissures=True)
    draw_iso_box(s1, CX, CY, 11, 5, 7, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 401)
    add_biome_bottom_underglow(s1, "lava", strength=0.38)
    draw_brazier(s1, CX, CY - 8, lit=True, flame_c=PAL["lava_h"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "lava", CX, CY + 6, rx=30, ry=14, thickness=4, seed=402, lava_fissures=True)
    draw_iso_box(s2, CX, CY, 16, 8, 13, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 401)
    add_biome_bottom_underglow(s2, "lava", strength=0.38)
    for dy in range(6):
        for dx in range(-4, 5):
            put(s2, CX + dx, CY + 2 - dy, PAL["lava_h"] if abs(dx) <= 2 else PAL["lava_l"])

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 先铺锯齿阶梯冷却玄武岩火山岛礁，再把熔岩槽嵌入岛礁内部，彻底告别圆形大饼硬压岩浆！
    draw_biome_foundation_skirt(s3, "lava", CX, CY + 10, rx=46, ry=21, thickness=5, seed=403, lava_fissures=True)
    draw_pool(s3, CX, CY + 5, 29, 12, LAVA4, PAL["obs_m"], PAL["obs_d"])
    draw_dome(s3, CX, CY + 3, 24, 9, (PAL["obs_d"], PAL["obs_l"], PAL["stone_m"], PAL["stone_l"]))
    draw_iso_box(s3, CX, CY + 1, 20, 10, 15, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 401)
    draw_iso_box(s3, CX, CY - 12, 12, 6, 22, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 402)
    # 真正立体凹陷的 3D 拱形熔炉炉芯室（深黑拱壁+内凹炽白熔岩柱+立体吐舌铁水槽！）
    for dy in range(10):
        for dx in range(-6, 7):
            if abs(dx) == 6 or dy == 9:
                c = PAL["obs_d"]  # 立体厚重凹陷炉框阴影
            elif abs(dx) == 5 or dy == 8:
                c = PAL["lava_d"]
            elif abs(dx) <= 2 and dy <= 6:
                c = PAL["snow"] if (dx == 0 and dy in (3, 4)) else PAL["lava_h"]
            else:
                c = PAL["lava_l"]
            put(s3, CX + dx, CY + 4 - dy, c)
    # 熔炉口向外立体倾泻进底部岩浆池的炽热铁水
    for dy in range(7):
        put(s3, CX - 1, CY + 5 + dy, PAL["lava_l"])
        put(s3, CX, CY + 5 + dy, PAL["lava_h"] if dy % 2 == 0 else PAL["snow"])
        put(s3, CX + 1, CY + 5 + dy, PAL["lava_l"])
    put(s3, CX - 4, CY - 22, PAL["lava_h"])
    put(s3, CX + 4, CY - 22, PAL["lava_h"])
    add_biome_bottom_underglow(s3, "lava", strength=0.40)

    s4 = s3.copy()
    draw_iso_box(s4, CX - 22, CY + 3, 7, 4, 16, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 403)
    draw_iso_box(s4, CX + 22, CY + 3, 7, 4, 16, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 404)
    draw_brazier(s4, CX - 22, CY - 14, lit=True, flame_c=PAL["lava_h"])
    draw_brazier(s4, CX + 22, CY - 14, lit=True, flame_c=PAL["lava_h"])
    draw_brazier(s4, CX, CY - 37, lit=True, flame_c=PAL["lava_h"])

    base_url = "/assets/landmarks/lava/obsidian-forge"
    return save_landmark(
        pub / "lava/obsidian-forge",
        [s1, s2, s3, s4],
        {
            "id": "obsidian-forge",
            "name": "黑曜熔炉高塔",
            "subtitle": "炽热石砧 → 黑曜铁匠炉 → 火山熔炉塔 → 星火巨炉天工殿",
            "theme": "lava",
            "medium": "lava",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.30,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "炽热石砧", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "黑曜铁匠炉", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "glows": [{"dx": 0, "dy": 0, "color": "#f6862c"}]},
                {"stage": 3, "label": "火山熔炉塔", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": 0, "color": "#ffdc76"}], "animFx": [{"type": "chimney_smoke", "dx": 0, "dy": -36, "seed": 2}]},
                {
                    "stage": 4,
                    "label": "星火天工殿",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -40, "color": "#ffdc76"}, {"dx": -22, "dy": -16, "color": "#f6862c"}, {"dx": 22, "dy": -16, "color": "#f6862c"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 0, "dy": -40, "seed": 1},
                        {"type": "chimney_smoke", "dx": -22, "dy": -18, "seed": 4},
                        {"type": "chimney_smoke", "dx": 22, "dy": -18, "seed": 7},
                        {"type": "fireflies", "dx": 0, "dy": -20, "rx": 30, "ry": 18, "count": 10, "color": "#ffae42"},
                    ],
                },
            ],
        },
    )


def craft_volcano_caldera_shrine(pub: Path) -> dict:
    """岩浆 02：赤炎火山神龛：岩浆石堆 → 黑曜火盆阵 → 火山阶梯神殿 → 日冕熔岩星环坛（v2 冷却玄武岩火山岛礁有机融合）"""
    W, H = 152, 134
    CX, CY = 76, 92

    VOLC_TOP = (PAL["stone_h"], PAL["stone_l"])
    VOLC_L = (PAL["stone_l"], PAL["stone_m"])
    VOLC_R = (PAL["stone_m"], PAL["obs_l"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "lava", CX, CY + 4, rx=24, ry=11, thickness=4, seed=411, lava_fissures=True)
    draw_pool(s1, CX, CY, 14, 7, LAVA4, PAL["obs_m"], PAL["obs_d"])
    add_biome_bottom_underglow(s1, "lava", strength=0.38)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "lava", CX, CY + 6, rx=34, ry=16, thickness=4, seed=412, lava_fissures=True)
    draw_iso_box(s2, CX, CY, 20, 10, 5, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 411)
    draw_pool(s2, CX, CY - 5, 11, 5, LAVA4)
    add_biome_bottom_underglow(s2, "lava", strength=0.38)
    draw_brazier(s2, CX - 13, CY - 3, lit=True, flame_c=PAL["lava_h"])
    draw_brazier(s2, CX + 13, CY - 3, lit=True, flame_c=PAL["lava_h"])

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "lava", CX, CY + 10, rx=50, ry=23, thickness=5, seed=413, lava_fissures=True)
    draw_pool(s3, CX, CY + 4, 32, 14, LAVA4, PAL["obs_m"], PAL["obs_d"])
    draw_iso_box(s3, CX, CY + 1, 27, 13, 6, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 411)
    draw_iso_box(s3, CX, CY - 5, 19, 9, 7, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 412)
    draw_iso_box(s3, CX, CY - 12, 12, 6, 8, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 413)
    draw_pool(s3, CX, CY - 20, 9, 4, LAVA4)
    # 神龛顶池炽热岩浆顺着石阶两道流道倾泻汇入底层大池！
    for sx in (-2, 2):
        for dy in range(26):
            ox = sx + (dy // 5) * (-1 if sx < 0 else 1)
            put(s3, CX + ox, CY - 18 + dy, PAL["lava_h"] if dy % 2 == 0 else PAL["lava_l"])
            put(s3, CX + ox + (1 if sx > 0 else -1), CY - 18 + dy, PAL["lava_m"])
    add_biome_bottom_underglow(s3, "lava", strength=0.40)

    s4 = s3.copy()
    # 4 阶大幅升级：四角高耸黑曜烈焰石柱 + 顶部熔岩神龛金冠拱门（彻底消除悬空闪星断层并拉开 S3→S4 差距！）
    for sx, sy, ph in ((-26, 6, 20), (26, 6, 20), (-16, -9, 22), (16, -9, 22)):
        draw_iso_box(s4, CX + sx, CY + sy, 4, 2, ph, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 415 + sx)
        draw_brazier(s4, CX + sx, CY + sy - ph - 1, lit=True, flame_c=PAL["lava_h"])
    # 顶池上方实体熔岩拱框（直接与顶池相连，零断层！）
    for dx in range(-10, 11):
        u = dx / 10.0
        ay = CY - 22 - int(round((1 - u * u) * 10))
        put(s4, CX + dx, ay, PAL["lava_h"] if dx % 2 == 0 else PAL["stone_h"])
        put(s4, CX + dx, ay + 1, PAL["stone_m"])
    for dy in range(4):
        put(s4, CX - 10, CY - 22 + dy, PAL["stone_l"])
        put(s4, CX + 10, CY - 22 + dy, PAL["stone_d"])

    base_url = "/assets/landmarks/lava/volcano-caldera-shrine"
    return save_landmark(
        pub / "lava/volcano-caldera-shrine",
        [s1, s2, s3, s4],
        {
            "id": "volcano-caldera-shrine",
            "name": "赤炎火山神龛",
            "subtitle": "岩浆石堆 → 黑曜火盆阵 → 阶梯神殿 → 熔岩飞流神龛坛",
            "theme": "lava",
            "medium": "lava",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.31,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "岩浆石堆", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "黑曜火盆阵", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "火山神殿", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -20, "color": "#f6862c"}]},
                {
                    "stage": 4,
                    "label": "熔岩神龛坛",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -20, "color": "#ffdc76"}],
                    "animFx": [
                        {"type": "lava_cascade", "dx": -3, "dy": -17, "height": 24, "width": 2},
                        {"type": "lava_cascade", "dx": 3, "dy": -17, "height": 24, "width": 2},
                        {"type": "lava_bubbles", "dx": -26, "dy": 11, "rx": 5, "ry": 3, "count": 3},
                        {"type": "lava_bubbles", "dx": 26, "dy": 11, "rx": 5, "ry": 3, "count": 3},
                        {"type": "chimney_smoke", "dx": 0, "dy": -24, "seed": 3},
                    ],
                },
            ],
        },
    )


def craft_crystal_magma_spire(pub: Path) -> dict:
    """岩浆 03：熔岩紫晶尖塔（顶破天际线）：地壳晶芽 → 黑曜紫晶簇 → 双峰晶柱 → 擎天共振紫晶巨塔"""
    W, H = 112, 128
    CX, CY = 56, 102

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_crystal(s1, CX - 4, CY, 10, 2, SHROOM4)
    draw_crystal(s1, CX + 4, CY + 1, 13, 3, SHROOM4)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_crystal(s2, CX, CY, 24, 5, SHROOM4)
    draw_crystal(s2, CX - 11, CY + 3, 14, 3, LAVA4)
    draw_crystal(s2, CX + 11, CY + 2, 15, 3, SHROOM4)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_crystal(s3, CX - 9, CY + 1, 36, 7, SHROOM4)
    draw_crystal(s3, CX + 10, CY + 2, 30, 6, SHROOM4)
    draw_crystal(s3, CX - 22, CY + 6, 16, 4, LAVA4)
    draw_crystal(s3, CX + 22, CY + 6, 16, 4, LAVA4)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_crystal(s4, CX, CY, 64, 10, SHROOM4)
    draw_crystal(s4, CX - 17, CY + 4, 34, 6, SHROOM4)
    draw_crystal(s4, CX + 17, CY + 4, 34, 6, SHROOM4)
    draw_crystal(s4, CX - 28, CY + 8, 18, 4, LAVA4)
    draw_crystal(s4, CX + 28, CY + 8, 18, 4, LAVA4)
    draw_sparkle(s4, CX, CY - 68, PAL["shroom_p"], PAL["lava_h"])

    base_url = "/assets/landmarks/lava/crystal-magma-spire"
    return save_landmark(
        pub / "lava/crystal-magma-spire",
        [s1, s2, s3, s4],
        {
            "id": "crystal-magma-spire",
            "name": "熔岩紫晶尖塔",
            "subtitle": "地壳晶芽 → 紫晶晶簇 → 双峰晶柱 → 擎天共振紫晶塔",
            "theme": "lava",
            "medium": "lava",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.24,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "地壳晶芽", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "紫晶晶簇", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "双峰晶柱", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": -9, "dy": -34, "color": "#d498f8"}]},
                {
                    "stage": 4,
                    "label": "擎天紫晶塔",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -62, "color": "#f4d8ff", "isBeacon": True}, {"dx": -17, "dy": -28, "color": "#d498f8"}, {"dx": 17, "dy": -28, "color": "#d498f8"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -36, "rx": 32, "ry": 26, "count": 12, "color": "#e4b2ff"}],
                },
            ],
        },
    )


def craft_magma_bridge_gate(pub: Path) -> dict:
    """岩浆 04：炽焰熔岩瀑布火山口（v4 冷却玄武岩火山岛礁有机融合，彻底消除圆盘硬压岩浆感！）"""
    W, H = 150, 136
    CX, CY = 75, 94

    VOLC_TOP = (PAL["stone_h"], PAL["stone_l"])
    VOLC_L = (PAL["stone_l"], PAL["stone_m"])
    VOLC_R = (PAL["stone_m"], PAL["obs_l"])

    def draw_lava_fall(img: Image.Image, fx: int, top_y: int, bot_y: int, w: int = 3) -> None:
        for y in range(top_y, bot_y + 1):
            for dx in range(-w // 2, w // 2 + 1):
                c = PAL["lava_h"] if (dx == 0 and y % 2 == 0) else (PAL["lava_l"] if abs(dx) <= 1 else PAL["lava_m"])
                put(img, fx + dx, y, c)
        # 瀑布入池溅起的亮黄火花
        for sx in (-3, -1, 1, 3):
            put(img, fx + sx, bot_y + 1, PAL["lava_h"])

    # ① 沸腾熔岩喷泉小口
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "lava", CX, CY + 5, rx=25, ry=12, thickness=4, seed=431, lava_fissures=True)
    draw_pool(s1, CX, CY + 1, 15, 7, LAVA4, PAL["obs_m"], PAL["obs_d"])
    add_biome_bottom_underglow(s1, "lava", strength=0.38)
    draw_brazier(s1, CX - 11, CY - 2, lit=True, flame_c=PAL["lava_h"])
    draw_brazier(s1, CX + 11, CY - 2, lit=True, flame_c=PAL["lava_h"])

    # ② 熔岩火柱石阶（亮灰火山岩双火柱+熔岩火槽）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "lava", CX, CY + 7, rx=34, ry=16, thickness=4, seed=432, lava_fissures=True)
    draw_pool(s2, CX, CY + 3, 22, 10, LAVA4, PAL["obs_m"], PAL["obs_d"])
    draw_iso_box(s2, CX - 16, CY + 1, 6, 3, 18, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 431)
    draw_iso_box(s2, CX + 16, CY + 1, 6, 3, 18, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 432)
    add_biome_bottom_underglow(s2, "lava", strength=0.38)
    draw_brazier(s2, CX - 16, CY - 18, lit=True, flame_c=PAL["lava_h"])
    draw_brazier(s2, CX + 16, CY - 18, lit=True, flame_c=PAL["lava_h"])

    # ③ 炽焰熔岩拱桥（拱桥两端深嵌入左右火山石柱内部，严丝合缝一体衔接！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "lava", CX, CY + 10, rx=47, ry=21, thickness=5, seed=433, lava_fissures=True)
    draw_pool(s3, CX, CY + 4, 29, 13, LAVA4, PAL["obs_m"], PAL["obs_d"])
    # 先画实心连贯拱桥体，再画左右巨柱从外侧严密包覆咬合桥端！
    for dx in range(-24, 25):
        u = dx / 24.0
        top_y = CY - 19 - int(round((1.0 - u * u) * 11))
        for dy in range(8):
            if dy == 1:
                c = PAL["lava_h"] if dx % 2 == 0 else PAL["lava_l"]
            elif dy == 0:
                c = PAL["stone_h"]
            elif dy < 5:
                c = PAL["stone_l"] if dx <= 0 else PAL["stone_m"]
            else:
                c = PAL["obs_l"]
            put(s3, CX + dx, top_y + dy, c)
    # 左右厚实火山岩桥墩严密包裹桥拱两端（一体结构，绝不悬空搭接！）
    draw_iso_box(s3, CX - 22, CY + 3, 8, 4, 24, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 433)
    draw_iso_box(s3, CX + 22, CY + 3, 8, 4, 24, VOLC_TOP, VOLC_L, VOLC_R, PAL["obs_d"], 434)
    draw_brazier(s3, CX - 22, CY - 22, lit=True, flame_c=PAL["lava_h"])
    draw_brazier(s3, CX + 22, CY - 22, lit=True, flame_c=PAL["lava_h"])
    add_biome_bottom_underglow(s3, "lava", strength=0.40)

    # ④ 熔岩飞瀑火山圣拱（双道熔岩瀑直接从桥顶方形熔岩槽内倾泻而出，连贯直达底部熔岩池！）
    s4 = s3.copy()
    draw_iso_box(s4, CX, CY - 29, 9, 4, 7, (PAL["lava_h"], PAL["lava_l"]), VOLC_L, VOLC_R, PAL["obs_d"], 435)
    # 熔岩柱起点直连方形岩浆盒内沿 (CY - 35)，无缝向下奔涌至池面 (CY + 3)！
    draw_lava_fall(s4, CX - 6, CY - 34, CY + 3, w=3)
    draw_lava_fall(s4, CX + 6, CY - 34, CY + 3, w=3)
    draw_sparkle(s4, CX, CY - 43, PAL["lava_h"], PAL["gold_h"])

    base_url = "/assets/landmarks/lava/magma-bridge-gate"
    return save_landmark(
        pub / "lava/magma-bridge-gate",
        [s1, s2, s3, s4],
        {
            "id": "magma-bridge-gate",
            "name": "炽焰熔岩瀑布拱桥",
            "subtitle": "熔岩火口 → 火柱石阶 → 熔岩拱桥 → 熔岩飞瀑圣拱",
            "theme": "lava",
            "medium": "lava",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.30,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "熔岩火口", "minRichness": 0.0, "src": f"{base_url}/stage_1.png", "animFx": [{"type": "lava_bubbles", "dx": 0, "dy": 1, "rx": 10, "ry": 4, "count": 3}]},
                {"stage": 2, "label": "火柱石阶", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "animFx": [{"type": "lava_bubbles", "dx": 0, "dy": 3, "rx": 15, "ry": 6, "count": 5}]},
                {"stage": 3, "label": "熔岩拱桥", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": 4, "color": "#f6862c"}], "animFx": [{"type": "lava_bubbles", "dx": 0, "dy": 4, "rx": 22, "ry": 9, "count": 7}]},
                {
                    "stage": 4,
                    "label": "熔岩飞瀑拱",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -36, "color": "#ffdc76"}, {"dx": -22, "dy": -22, "color": "#f6862c"}, {"dx": 22, "dy": -22, "color": "#f6862c"}],
                    "animFx": [
                        {"type": "lava_bubbles", "dx": 0, "dy": 4, "rx": 24, "ry": 10, "count": 9},
                        {"type": "fireflies", "dx": 0, "dy": -16, "rx": 30, "ry": 18, "count": 12, "color": "#ffae42"},
                        {"type": "chimney_smoke", "dx": 0, "dy": -38, "seed": 5},
                    ],
                },
            ],
        },
    )


def craft_volcanic_fossil_bed(pub: Path) -> dict:
    """岩浆 05：熔岩古生化石床（菊石岩板 → 三叶虫化石 → 熔岩古蜥骨架 → 太古巨龙翼骨）"""
    W, H = 164, 116
    CX, CY = 82, 76

    # 严格对齐 dioramaRenderer.ts 熔岩地皮原生玄武岩色板（#211b21 / #2e272e / #3c333b / #443840），消除“异色大饼摆上去”的割裂感！
    SLAB_OUT = (28, 22, 30, 255)
    SLAB_SIDE_D = (33, 27, 33, 255)
    SLAB_SIDE_L = (46, 39, 46, 255)
    SLAB_BED_D = (44, 36, 45, 255)
    SLAB_BED_M = (54, 45, 55, 255)
    SLAB_BED_L = (64, 54, 65, 255)
    ROCK_TOP = (86, 74, 86, 255)
    ROCK_MID = (64, 54, 64, 255)
    ROCK_DARK = (40, 33, 42, 255)

    BONE_CRV = (72, 54, 44, 255)
    BONE_D = (128, 102, 78, 255)
    BONE_M = (176, 146, 114, 255)
    BONE_L = (214, 188, 152, 255)
    BONE_H = (242, 224, 190, 255)

    def put_bone_disc(img: Image.Image, fx: float, fy: float, rad: float, shadow: bool = True) -> None:
        ix0, iy0 = int(round(fx)), int(round(fy))
        ir = max(1, int(math.ceil(rad + 1.0)))
        if shadow:
            for dy in range(-ir, ir + 2):
                for dx in range(-ir, ir + 2):
                    if (dx - 0.8) ** 2 + (dy - 1.1) ** 2 <= (rad + 0.65) ** 2:
                        put(img, ix0 + dx, iy0 + dy, BONE_CRV)
        for dy in range(-ir, ir + 1):
            for dx in range(-ir, ir + 1):
                d2 = dx * dx + dy * dy
                if d2 <= rad * rad:
                    if dy < -rad * 0.25 and dx <= rad * 0.3:
                        c = BONE_H
                    elif dy <= 0:
                        c = BONE_L
                    elif dy <= rad * 0.45:
                        c = BONE_M
                    else:
                        c = BONE_D
                    put(img, ix0 + dx, iy0 + dy, c)

    def draw_bone_curve(
        img: Image.Image,
        pts: list[tuple[float, float, float]],
        steps_per_seg: int = 16,
    ) -> None:
        """沿控制点 (x, y, radius) 绘制带凹陷投影与 3 阶高光的立体骨节"""
        # 第一遍：先铺全部暗凹影，防止后续骨段阴影覆盖前段高光
        sampled: list[tuple[float, float, float]] = []
        for i in range(len(pts) - 1):
            x0, y0, r0 = pts[i]
            x1, y1, r1 = pts[i + 1]
            for s in range(steps_per_seg + 1):
                t = s / steps_per_seg
                sampled.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r0 + (r1 - r0) * t))
        for fx, fy, rad in sampled:
            ix0, iy0 = int(round(fx)), int(round(fy))
            ir = max(1, int(math.ceil(rad + 1.0)))
            for dy in range(-ir, ir + 2):
                for dx in range(-ir, ir + 2):
                    if (dx - 0.7) ** 2 + (dy - 1.0) ** 2 <= (rad + 0.6) ** 2:
                        put(img, ix0 + dx, iy0 + dy, BONE_CRV)
        for fx, fy, rad in sampled:
            put_bone_disc(img, fx, fy, rad, shadow=False)

    def draw_rim_rock(img: Image.Image, rx: int, ry: int, w: int, h: int, seed: int) -> None:
        for dy in range(-h, h // 2 + 2):
            for dx in range(-w, w + 1):
                ang = math.atan2(dy * 1.8, dx)
                n = 0.84 + 0.16 * math.sin(ang * 3 + seed) + 0.08 * math.cos(ang * 5 - seed * 0.7)
                d = math.sqrt((dx / max(1, w)) ** 2 + (dy / max(1, h * 0.72)) ** 2) / n
                if d <= 1.0:
                    if d > 0.86 and dy > 0:
                        c = SLAB_OUT
                    elif dy < -h * 0.25 and dx <= w * 0.25:
                        c = ROCK_TOP
                    elif dx < 0 and dy <= 1:
                        c = ROCK_MID
                    else:
                        c = ROCK_DARK
                    put(img, rx + dx, ry + dy, c)

    def draw_basalt_slab(
        img: Image.Image,
        cx: int,
        cy: int,
        rx: int,
        ry: int,
        thickness: int,
        angle: float = 0.0,
        seed: int = 11,
        lava_glow_rim: bool = True,
    ) -> None:
        """
        去厚重饼干壁！改绘紧贴 3D 熔岩玄武岩地壳的低矮裂隙岩床 + 锯齿破碎过渡边，
        与 dioramaRenderer.ts 的 evalVolcanicFossilCrust 3D 玄武岩台地无缝长成一体！
        """
        ca, sa = math.cos(angle), math.sin(angle)
        pad_x = int(rx * 1.24) + 4
        pad_y = int(ry * 1.38) + 4

        def inside_norm(dx: float, dy: float) -> float:
            ux = dx * ca + dy * sa
            uy = -dx * sa + dy * ca
            ang = math.atan2(uy * 2.0, ux)
            wobble = (
                1.0
                + 0.13 * math.sin(ang * 3 + seed)
                + 0.09 * math.cos(ang * 5 - seed * 1.3)
                + 0.06 * math.sin(ang * 8 + seed * 2.1)
            )
            return math.sqrt((ux / (rx * wobble)) ** 2 + (uy / (ry * wobble)) ** 2)

        # 仅保留 1~2px 极薄嵌入岩缘 + 锯齿状破碎过渡（让 3D 地形自身承担厚度与起伏！）
        for dy in range(-pad_y, pad_y + 1):
            for dx in range(-pad_x, pad_x + 1):
                d = inside_norm(dx, dy)
                if d > 1.02:
                    continue
                px, py = cx + dx, cy + dy
                grain = (px * 19 + py * 31 + seed * 7) % 17
                # 外圈 0.84..1.02 做破碎岩粒羽化过渡，彻底告别规整椭圆贴片边！
                if d > 0.84:
                    keep_thresh = int((1.02 - d) / 0.18 * 17)
                    if grain > keep_thresh:
                        continue
                    c = SLAB_SIDE_D if grain % 2 == 0 else SLAB_SIDE_L
                    put(img, px, py, c)
                elif d > 0.72:
                    c = SLAB_SIDE_L if grain < 6 else (SLAB_BED_D if grain < 13 else SLAB_SIDE_D)
                    put(img, px, py, c)
                else:
                    # 内凹化石基质床：比周边玄武岩略亮半阶的暗灰紫页岩纹理，衬托象牙色古生物骨骼
                    if grain <= 3:
                        c = SLAB_BED_L
                    elif grain >= 13:
                        c = SLAB_BED_D
                    else:
                        c = SLAB_BED_M
                    put(img, px, py, c)

    def draw_mini_ammonite(img: Image.Image, ax: int, ay: int, scale: float = 0.72) -> None:
        """左上角小菊石化石（S1 率先发掘出，S2/S3/S4 原位锁定保留）"""
        pts: list[tuple[float, float, float]] = []
        for i in range(56):
            t = i / 55.0
            theta = t * 2.05 * 2 * math.pi + 0.45
            r = (1.0 + 11.2 * (t ** 1.06)) * scale
            fx = ax + r * math.cos(theta) * 1.05
            fy = ay + r * math.sin(theta) * 0.52
            rad = (0.78 + 1.85 * (t ** 0.9)) * scale
            pts.append((fx, fy, rad))
        draw_bone_curve(img, pts, steps_per_seg=1)
        for i in range(18, 54, 4):
            fx, fy, rad = pts[i]
            ang = math.atan2((fy - ay) * 2.0, fx - ax)
            put(img, int(round(fx + math.cos(ang) * rad * 0.45)), int(round(fy + math.sin(ang) * rad * 0.25)), BONE_D)

    def draw_mini_trilobite(img: Image.Image, tx: int, ty: int, scale: float = 0.68) -> None:
        """右下角小三叶虫化石（宽头甲 + 4 段粗体节，S2 发掘出，S3/S4 原位锁定保留）"""
        ux, uy = 0.90, -0.43
        nx, ny = 0.43, 0.90
        for step in range(-13, 9):
            t = (step + 13) / 21.0
            half_w = (1.6 + 5.0 * math.sin(min(1.0, t * 1.12) * math.pi * 0.64)) * scale
            sx = tx + ux * (step * scale * 1.15)
            sy = ty + uy * (step * scale * 1.15)
            for s in range(-int(round(half_w)) - 1, int(round(half_w)) + 2):
                px = int(round(sx + nx * s))
                py = int(round(sy + ny * s))
                put(img, px, py, BONE_CRV if abs(s) > half_w else (BONE_D if abs(s) >= half_w - 1 else BONE_M))
        for dist, hw in ((-10.5, 2.5), (-6.0, 3.8), (-1.5, 4.6), (3.0, 4.8)):
            sx = tx + ux * (dist * scale * 1.15)
            sy = ty + uy * (dist * scale * 1.15)
            gx = tx + ux * ((dist - 2.0) * scale * 1.15)
            gy = ty + uy * ((dist - 2.0) * scale * 1.15)
            for s in range(-int(round(hw * scale)), int(round(hw * scale)) + 1):
                put(img, int(round(gx + nx * s)), int(round(gy + ny * s)), BONE_CRV)
                px = int(round(sx + nx * s))
                py = int(round(sy + ny * s))
                put(img, px, py, BONE_H if abs(s) <= 1 else (BONE_CRV if abs(s) == 2 else BONE_L))
        hx = tx + ux * (8.2 * scale * 1.15)
        hy = ty + uy * (8.2 * scale * 1.15)
        put_bone_disc(img, hx, hy, 3.6 * scale, shadow=True)
        put(img, int(round(hx - nx * 1.8 * scale)), int(round(hy - ny * 1.8 * scale)), BONE_CRV)
        put(img, int(round(hx + nx * 1.8 * scale)), int(round(hy + ny * 1.8 * scale)), BONE_CRV)

    def draw_mini_dino(img: Image.Image, dx0: int, dy0: int) -> None:
        """左下角紧凑小恐龙骨架（大头骨 + 3~4 道粗肋骨 + 标志弯尾，S3 发掘出，S4 原位锁定保留）"""
        # 脊椎 + 上挑小弯尾
        spine = [
            (dx0 - 6, dy0 - 1, 1.3),
            (dx0 + 0, dy0 - 2.5, 1.5),
            (dx0 + 7, dy0 - 2.0, 1.4),
            (dx0 + 13, dy0 - 1.5, 1.1),
            (dx0 + 19, dy0 + 0.5, 0.9),
            (dx0 + 19, dy0 + 4.0, 0.8),
            (dx0 + 13, dy0 + 5.0, 0.6),
        ]
        draw_bone_curve(img, spine, steps_per_seg=5)
        # 4 道清晰拉开间距的粗肋骨
        for i, rx0 in enumerate((dx0 - 2, dx0 + 1.5, dx0 + 5, dx0 + 8.5)):
            rlen = 5.5 if i in (1, 2) else 4.2
            draw_bone_curve(img, [(rx0, dy0 - 2, 0.9), (rx0 - 1.2, dy0 - 2 + rlen, 0.7)], steps_per_seg=4)
        # 简洁前后折肢
        draw_bone_curve(img, [(dx0 - 2, dy0 + 2, 1.0), (dx0 - 6, dy0 + 6, 0.8)], steps_per_seg=4)
        draw_bone_curve(img, [(dx0 + 8, dy0 + 1, 1.2), (dx0 + 11, dy0 + 6, 0.9), (dx0 + 6, dy0 + 8, 0.8)], steps_per_seg=4)
        # 标志性大恐龙头骨 + 深色大眼眶 + 下颌
        draw_bone_curve(
            img,
            [(dx0 - 7, dy0 - 2.5, 2.8), (dx0 - 12, dy0 - 2.0, 2.5), (dx0 - 17, dy0 - 0.5, 1.6)],
            steps_per_seg=4,
        )
        draw_bone_curve(img, [(dx0 - 8, dy0 + 1.2, 1.1), (dx0 - 15, dy0 + 2.6, 0.9)], steps_per_seg=4)
        put(img, dx0 - 11, dy0 - 2, BONE_CRV)
        put(img, dx0 - 10, dy0 - 2, BONE_CRV)
        put(img, dx0 - 14, dy0 + 1, BONE_H)
        put(img, dx0 - 11, dy0 + 1, BONE_H)

    def draw_dragon_wing(img: Image.Image) -> None:
        """中央至右上宏伟主巨龙翼骨（S1~S3 覆土隐约隆起，S4 彻底破岩发掘而出！）"""
        arm_pts = [
            (CX - 30, CY + 5, 4.4),
            (CX - 22, CY + 0, 3.6),
            (CX - 14, CY - 5, 3.4),
            (CX - 6, CY - 9, 4.0),  # 翼腕主关节
        ]
        draw_bone_curve(img, arm_pts, steps_per_seg=12)
        put_bone_disc(img, CX - 30, CY + 5, 4.8, shadow=False)
        put_bone_disc(img, CX - 6, CY - 9, 4.4, shadow=False)
        draw_bone_curve(
            img,
            [(CX - 7, CY - 12, 1.7), (CX - 8, CY - 18, 1.1), (CX - 5, CY - 22, 0.7)],
            steps_per_seg=6,
        )
        wing_fingers = [
            [(CX - 5, CY - 10, 3.1), (CX + 9, CY - 19, 2.6), (CX + 24, CY - 25, 2.2), (CX + 39, CY - 25, 1.7), (CX + 50, CY - 20, 1.1)],
            [(CX - 3, CY - 7, 2.5), (CX + 13, CY - 13, 2.1), (CX + 30, CY - 14, 1.7), (CX + 46, CY - 10, 1.2), (CX + 53, CY - 6, 0.8)],
            [(CX - 3, CY - 4, 2.2), (CX + 14, CY - 5, 1.8), (CX + 31, CY - 3, 1.4), (CX + 44, CY + 2, 0.9)],
            [(CX - 5, CY - 1, 1.9), (CX + 10, CY + 2, 1.5), (CX + 24, CY + 6, 1.2), (CX + 35, CY + 8, 0.8)],
        ]
        for finger in wing_fingers:
            draw_bone_curve(img, finger, steps_per_seg=12)
            jx, jy, jr = finger[1]
            put_bone_disc(img, jx, jy, jr + 0.6, shadow=False)
            if len(finger) >= 4:
                jx2, jy2, jr2 = finger[2]
                put_bone_disc(img, jx2, jy2, jr2 + 0.5, shadow=False)

    def draw_ash_mound(
        img: Image.Image,
        mx: int,
        my: int,
        rx: int,
        ry: int,
        angle: float = 0.0,
        seed: int = 1,
        cracked: bool = False,
    ) -> None:
        """
        低调的火山灰土包/鼓包（仅呈柔和不规则隆起，绝不提前剧透里面的具体骨骼形状！）
        """
        ca, sa = math.cos(angle), math.sin(angle)
        ASH_SHAD = (30, 24, 33, 255)
        ASH_D = (44, 36, 46, 255)
        ASH_M = (58, 49, 60, 255)
        ASH_L = (72, 62, 74, 255)
        ASH_CRACK = (84, 72, 74, 255)

        pad_x = int(rx * 1.25) + 2
        pad_y = int(ry * 1.45) + 3
        for dy in range(-pad_y, pad_y + 1):
            for dx in range(-pad_x, pad_x + 1):
                ux = dx * ca + dy * sa
                uy = -dx * sa + dy * ca
                ang = math.atan2(uy * 2.0, ux)
                wob = 1.0 + 0.14 * math.sin(ang * 3 + seed) + 0.09 * math.cos(ang * 5 - seed * 1.4)
                d = math.sqrt((ux / max(1.0, rx * wob)) ** 2 + (uy / max(1.0, ry * wob)) ** 2)
                if d > 1.05:
                    continue
                px, py = mx + dx, my + dy
                grain = (px * 19 + py * 31 + seed * 13) % 17
                # 外缘锯齿羽化融入玄武岩底床
                if d > 0.86:
                    if grain > int((1.05 - d) / 0.19 * 17):
                        continue
                    put(img, px, py, ASH_SHAD if dy > 0 else ASH_D)
                    continue
                # 左上受光微亮、右下背阴微暗的自然鼓包立体感
                light = (-dx / max(1.0, rx)) * 0.45 + (-dy / max(1.0, ry)) * 0.55 + (1.0 - d) * 0.65
                if light > 0.72:
                    c = ASH_L if grain < 11 else ASH_M
                elif light > 0.32:
                    c = ASH_M if grain < 12 else ASH_D
                else:
                    c = ASH_D if grain < 13 else ASH_SHAD
                # S3 即将破土时仅在土包顶部加 2~3 点极轻微龟裂灰尘，保持悬念
                if cracked and d < 0.45 and grain == 0:
                    c = ASH_CRACK
                put(img, px, py, c)
        # 鼓包边缘点缀 2 颗极小碎石粒增加自然感
        for sx, sy in ((-rx // 2, ry // 3), (rx // 3, -ry // 3)):
            put(img, mx + sx, my + sy, ASH_L)
            put(img, mx + sx + 1, my + sy + 1, ASH_SHAD)

    # 固定四角坐标（从 S1→S4 严格原位锁定，未发掘处覆盖低调火山灰土包/鼓包，逐阶破土发掘！）
    AMMO_POS = (CX - 30, CY - 13)   # 角 1：左上角（S1 发掘）
    TRILO_POS = (CX + 30, CY + 16)  # 角 2：右下角（S2 发掘）
    DINO_POS = (CX - 14, CY + 20)   # 角 3：左下角（S3 发掘）

    def draw_excavation_bed(img: Image.Image, rx: int, ry: int, seed: int, num_rocks: int) -> None:
        draw_basalt_slab(img, CX, CY + 1, rx=rx, ry=ry, thickness=2, angle=-0.20, seed=seed, lava_glow_rim=True)
        rocks = (
            (-60, 10, 10, 6, 41),
            (-54, -8, 10, 6, 42),
            (-38, -24, 10, 6, 43),
            (-12, -30, 11, 6, 44),
            (18, -33, 11, 6, 45),
            (46, -24, 10, 6, 46),
            (60, -6, 10, 6, 47),
            (56, 14, 10, 6, 48),
            (38, 28, 10, 6, 49),
            (8, 32, 10, 6, 50),
            (-26, 32, 10, 6, 51),
            (-52, 24, 10, 6, 52),
        )
        for ox, oy, rw, rh, sd in rocks[:num_rocks]:
            draw_rim_rock(img, CX + ox, CY + oy, rw, rh, sd)

    # =========================================================================
    # ① S1 · 菊石初现（左上菊石已发掘；其余位置覆盖低调火山灰土包鼓包，不剧透形状）
    # =========================================================================
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_excavation_bed(s1, rx=65, ry=32, seed=17, num_rocks=8)
    draw_ash_mound(s1, TRILO_POS[0], TRILO_POS[1], rx=13, ry=6, angle=-0.32, seed=11)
    draw_ash_mound(s1, DINO_POS[0], DINO_POS[1], rx=18, ry=8, angle=-0.05, seed=12)
    draw_ash_mound(s1, CX + 8, CY - 7, rx=32, ry=14, angle=-0.24, seed=13)
    draw_mini_ammonite(s1, AMMO_POS[0], AMMO_POS[1], scale=0.72)

    # =========================================================================
    # ② S2 · 三叶虫出土（菊石+三叶虫已发掘；左下与中央仍为柔和火山灰土包）
    # =========================================================================
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_excavation_bed(s2, rx=68, ry=33, seed=29, num_rocks=10)
    draw_ash_mound(s2, DINO_POS[0], DINO_POS[1], rx=18, ry=8, angle=-0.05, seed=22)
    draw_ash_mound(s2, CX + 8, CY - 7, rx=34, ry=15, angle=-0.24, seed=23)
    draw_mini_ammonite(s2, AMMO_POS[0], AMMO_POS[1], scale=0.72)
    draw_mini_trilobite(s2, TRILO_POS[0], TRILO_POS[1], scale=0.68)

    # =========================================================================
    # ③ S3 · 小恐龙现世（菊石+三叶虫+小恐龙已发掘；中央大土包微裂蓄势待出！）
    # =========================================================================
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_excavation_bed(s3, rx=70, ry=34, seed=43, num_rocks=11)
    draw_ash_mound(s3, CX + 8, CY - 7, rx=36, ry=16, angle=-0.24, seed=33, cracked=True)
    draw_mini_ammonite(s3, AMMO_POS[0], AMMO_POS[1], scale=0.72)
    draw_mini_trilobite(s3, TRILO_POS[0], TRILO_POS[1], scale=0.68)
    draw_mini_dino(s3, DINO_POS[0], DINO_POS[1])

    # =========================================================================
    # ④ S4 · 太古巨龙翼骨（四角小化石齐聚 + 中央宏伟主巨龙翼骨彻底破土而出！）
    # =========================================================================
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_excavation_bed(s4, rx=72, ry=35, seed=67, num_rocks=12)
    draw_mini_ammonite(s4, AMMO_POS[0], AMMO_POS[1], scale=0.72)
    draw_mini_trilobite(s4, TRILO_POS[0], TRILO_POS[1], scale=0.68)
    draw_mini_dino(s4, DINO_POS[0], DINO_POS[1])
    draw_dragon_wing(s4)

    base_url = "/assets/landmarks/lava/volcanic-fossil-bed"
    return save_landmark(
        pub / "lava/volcanic-fossil-bed",
        [s1, s2, s3, s4],
        {
            "id": "volcanic-fossil-bed",
            "name": "熔岩古生化石床",
            "subtitle": "菊石岩板 → 三叶虫化石 → 火山小恐龙 → 太古巨龙翼骨",
            "theme": "lava",
            "medium": "lava",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "terrainOverlay": "volcanic_fossil_bed",
            "stages": [
                {
                    "stage": 1,
                    "label": "菊石岩板",
                    "minRichness": 0.0,
                    "src": f"{base_url}/stage_1.png",
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -4, "rx": 36, "ry": 14, "count": 6},
                    ],
                },
                {
                    "stage": 2,
                    "label": "三叶虫化石",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -4, "rx": 42, "ry": 16, "count": 8},
                    ],
                },
                {
                    "stage": 3,
                    "label": "火山小恐龙",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [{"dx": -42, "dy": 14, "color": "#f6862c"}, {"dx": 42, "dy": 10, "color": "#f6862c"}],
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -6, "rx": 48, "ry": 18, "count": 10},
                        {"type": "fireflies", "dx": 0, "dy": -14, "rx": 46, "ry": 18, "count": 6, "color": "#ff8c38"},
                    ],
                },
                {
                    "stage": 4,
                    "label": "太古巨龙翼骨",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": -56, "dy": 20, "color": "#ff9e3d"}, {"dx": 54, "dy": 14, "color": "#ff9e3d"}],
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -8, "rx": 54, "ry": 20, "count": 12},
                        {"type": "fireflies", "dx": 0, "dy": -18, "rx": 64, "ry": 26, "count": 12, "color": "#ff943a"},
                    ],
                },
            ],
        },
    )


# ============================================================================
# 🍄 毒沼（swamp）4 套旗舰
# ============================================================================
def craft_giant_glow_mushroom(pub: Path) -> dict:
    """毒沼 01：擎天荧光巨菇（v2 重做：去掉根部违和窗口，周边 8 株大小错落荧光菇随机散布到整块毒沼地图，飘散柔和紫孢子！）"""
    W, H = 176, 140
    CX, CY = 88, 108

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_mushroom(s1, CX - 6, CY, 7, 1, 5, 4)
    draw_mushroom(s1, CX + 9, CY + 2, 5, 1, 4, 3)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_mushroom(s2, CX - 2, CY, 18, 3, 13, 8)
    draw_mushroom(s2, CX - 26, CY + 5, 9, 2, 7, 5)
    draw_mushroom(s2, CX + 22, CY - 4, 11, 2, 8, 5)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_mushroom(s3, CX - 38, CY - 4, 12, 2, 9, 6)
    draw_mushroom(s3, CX + 34, CY + 6, 13, 2, 9, 6)
    draw_mushroom(s3, CX - 18, CY + 14, 9, 2, 7, 4)
    draw_mushroom(s3, CX, CY, 28, 5, 22, 13)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 随机错落散落在整块地图上的 8 株不同高矮荧光菇（彻底去掉根部窗口！）
    draw_mushroom(s4, CX - 54, CY - 6, 14, 2, 10, 6)
    draw_mushroom(s4, CX + 48, CY - 12, 15, 3, 11, 6)
    draw_mushroom(s4, CX - 26, CY - 16, 12, 2, 8, 5)
    draw_mushroom(s4, CX + 60, CY + 6, 11, 2, 8, 5)
    draw_mushroom(s4, CX - 46, CY + 14, 10, 2, 7, 5)
    draw_mushroom(s4, CX + 26, CY + 18, 12, 2, 9, 5)
    draw_mushroom(s4, CX - 14, CY + 20, 9, 2, 6, 4)
    # 中央擎天巨型荧光母菇 + 伞盖发光垂丝
    draw_mushroom(s4, CX - 2, CY, 44, 7, 32, 17)
    draw_willow(s4, CX - 2, CY - 40, 30, 12, 15, PAL["shroom_l"], PAL["neon_g"], PAL["shroom_p"], 501)

    base_url = "/assets/landmarks/swamp/giant-glow-mushroom"
    return save_landmark(
        pub / "swamp/giant-glow-mushroom",
        [s1, s2, s3, s4],
        {
            "id": "giant-glow-mushroom",
            "name": "擎天荧光巨菇",
            "subtitle": "紫孢菌芽 → 三朵荧光菇 → 巨型蘑菇屋 → 千菇荧光秘境",
            "theme": "swamp",
            "medium": "swamp",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.25,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "紫孢菌芽", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "荧光菇丛", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "蘑菇小屋", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -5, "color": "#fff0a0"}]},
                {
                    "stage": 4,
                    "label": "千菇秘境",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -6, "color": "#fff0a0"}],
                    "animFx": [{"type": "purple_spores", "dx": 0, "dy": -40, "rx": 36, "ry": 42, "count": 18}],
                },
            ],
        },
    )


def craft_witch_cauldron_hut(pub: Path) -> dict:
    """毒沼 02：沼泽炼金木屋：冒泡石锅 → 歪斜木棚 → 烟囱炼金高脚屋 → 星雾魔法温室村"""
    W, H = 112, 116
    CX, CY = 56, 88

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_dome(s1, CX, CY, 7, 5, (PAL["obs_d"], PAL["obs_m"], PAL["obs_l"], PAL["neon_g"]), rim=PAL["neon_g"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s2, CX, CY, 11, 5, 10, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 511)
    draw_gable_roof(s2, CX, CY - 10, 13, 6, 9, PAL["shroom_m"], PAL["shroom_d"], PAL["shroom_h"], upturn=True)
    put(s2, CX, CY - 5, PAL["neon_g"])

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s3, CX - 2, CY - 3, 13, 6, 13, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 512)
    draw_gable_roof(s3, CX - 2, CY - 16, 16, 8, 12, PAL["shroom_m"], PAL["shroom_d"], PAL["shroom_h"], upturn=True)
    put(s3, CX - 5, CY - 9, PAL["gold_h"])
    put(s3, CX + 3, CY - 9, PAL["neon_g"])
    draw_mushroom(s3, CX + 18, CY + 4, 10, 2, 7, 5)

    s4 = s3.copy()
    draw_iso_box(s4, CX - 22, CY + 5, 7, 3, 8, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 513)
    draw_gable_roof(s4, CX - 22, CY - 3, 9, 4, 7, PAL["shroom_l"], PAL["shroom_d"], PAL["neon_g"], upturn=True)
    put(s4, CX - 22, CY + 1, PAL["gold_h"])
    draw_dome(s4, CX + 20, CY - 4, 9, 8, (PAL["shroom_m"], PAL["water_m"], PAL["neon_g"], PAL["shroom_p"]), rim=PAL["gold_m"])

    base_url = "/assets/landmarks/swamp/witch-cauldron-hut"
    return save_landmark(
        pub / "swamp/witch-cauldron-hut",
        [s1, s2, s3, s4],
        {
            "id": "witch-cauldron-hut",
            "name": "沼泽炼金木屋",
            "subtitle": "冒泡石锅 → 歪斜木棚 → 炼金高脚屋 → 星雾魔法温室村",
            "theme": "swamp",
            "medium": "swamp",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.25,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "冒泡石锅", "minRichness": 0.0, "src": f"{base_url}/stage_1.png", "animFx": [{"type": "chimney_smoke", "dx": 0, "dy": -6, "seed": 1}]},
                {"stage": 2, "label": "歪斜木棚", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "炼金高脚屋", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "animFx": [{"type": "chimney_smoke", "dx": 6, "dy": -26, "seed": 3}]},
                {
                    "stage": 4,
                    "label": "星雾魔法村",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": -5, "dy": -9, "color": "#fff0a0"}, {"dx": 20, "dy": -8, "color": "#84f2a8"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 6, "dy": -26, "seed": 3},
                        {"type": "chimney_smoke", "dx": -22, "dy": -10, "seed": 8},
                        {"type": "fireflies", "dx": 0, "dy": -14, "rx": 30, "ry": 16, "count": 10, "color": "#d498f8"},
                    ],
                },
            ],
        },
    )


def craft_tentacle_bog_pit(pub: Path) -> dict:
    """毒沼 03：深沼章鱼巨怪坑（v4 饥荒/真实深渊沼泽巨章彻底重做：紫靛鼓囊章鱼头 + 荧光斑纹 + 琥珀翠绿横瞳 + 8条3D S形粗细渐变卷曲吸盘触腕！）"""
    W, H = 184, 144
    CX, CY = 92, 98

    # 暗紫幽绿沸腾沼池色板
    BOG_POOL = (
        (22, 32, 36, 255),
        (36, 52, 56, 255),
        (54, 70, 82, 255),
        (92, 132, 112, 255),
    )
    # 紫靛深渊章鱼体色（5阶无描边立体色阶）
    OCT_XD = (36, 22, 56, 255)
    OCT_D = (58, 34, 88, 255)
    OCT_M = (88, 52, 130, 255)
    OCT_L = (126, 80, 174, 255)
    OCT_H = (172, 126, 218, 255)
    # 浅薰衣草粉嫩吸盘色板
    CUP_L = (244, 208, 234, 255)
    CUP_M = (214, 162, 206, 255)
    CUP_D = (150, 96, 152, 255)
    # 腐木苔藓圆木色板
    LOG_XD = (52, 36, 24, 255)
    LOG_D = (80, 54, 34, 255)
    LOG_M = (112, 76, 48, 255)
    LOG_L = (146, 102, 66, 255)
    MOSS_M = (66, 114, 62, 255)
    MOSS_L = (104, 156, 84, 255)

    def draw_bog_bubbles(img: Image.Image, bubbles: list[tuple[int, int, int]]) -> None:
        for bx, by, br in bubbles:
            for dy in range(-br, br + 1):
                for dx in range(-br, br + 1):
                    d2 = dx * dx + dy * dy
                    if d2 <= br * br:
                        if dx < 0 and dy < 0:
                            c = PAL["neon_g"] if br >= 2 else PAL["shroom_h"]
                        elif d2 >= (br - 1) ** 2:
                            c = BOG_POOL[0]
                        else:
                            c = PAL["shroom_m"]
                        put(img, bx + dx, by + dy, c)
            if br >= 2:
                put(img, bx - br + 1, by - br + 1, PAL["tech_h"])

    def draw_ripple(img: Image.Image, rx_c: int, ry_c: int, rx: int, ry: int) -> None:
        for deg in range(0, 360, 16):
            rad = math.radians(deg)
            px = int(round(rx_c + math.cos(rad) * rx))
            py = int(round(ry_c + math.sin(rad) * ry))
            put(img, px, py, BOG_POOL[3] if deg % 32 == 0 else BOG_POOL[1])

    def draw_mossy_log(img: Image.Image, x0: float, y0: float, x1: float, y1: float, r: float) -> None:
        steps = max(8, int(math.hypot(x1 - x0, y1 - y0) * 1.6))
        for i in range(steps + 1):
            u = i / steps
            px = x0 + (x1 - x0) * u
            py = y0 + (y1 - y0) * u
            ir = max(1, int(math.ceil(r)))
            ix, iy = int(round(px)), int(round(py))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    if dx * dx + dy * dy <= r * r + 0.2:
                        lt = (-dx * 0.4 - dy * 0.8) / max(1.0, r)
                        if dy < -r * 0.35 and ((ix + iy) % 4 != 0) and 0.15 < u < 0.85:
                            c = MOSS_L if lt > 0.35 else MOSS_M
                        elif lt > 0.45:
                            c = LOG_L
                        elif lt > 0.0:
                            c = LOG_M
                        elif lt > -0.5:
                            c = LOG_D
                        else:
                            c = LOG_XD
                        put(img, ix + dx, iy + dy, c)
        # 木端切面
        ex, ey = int(round(x1)), int(round(y1))
        for dy in range(-int(r), int(r) + 1):
            for dx in range(-int(r * 0.7), int(r * 0.7) + 1):
                if (dx / max(1.0, r * 0.7)) ** 2 + (dy / max(1.0, r)) ** 2 <= 1.0:
                    put(img, ex + dx, ey + dy, PAL["sand_l"] if abs(dx) + abs(dy) <= r * 0.55 else LOG_D)

    def draw_octopus_tentacle(
        img: Image.Image,
        p0: tuple[float, float],
        p1: tuple[float, float],
        p2: tuple[float, float],
        p3: tuple[float, float],
        r0: float,
        r1: float,
        curl_dir: int = 1,
        curl_turns: float = 1.15,
        sucker_side: int = 1,
        with_ripple: bool = True,
    ) -> None:
        """粗细渐变的3D S形卷曲章鱼触手 + 浅薰衣草粉嫩吸盘 + 破水水波纹"""
        if with_ripple:
            draw_ripple(img, int(round(p0[0])), int(round(p0[1])) + 1, int(round(r0 * 1.9)), max(2, int(round(r0 * 0.75))))
        pts: list[tuple[float, float]] = []
        seg_n = 38
        for i in range(seg_n):
            t = i / (seg_n - 1)
            mt = 1.0 - t
            x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
            y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
            pts.append((x, y))
        # 顶端优雅螺旋内卷
        tx, ty = pts[-1]
        ang0 = math.atan2(pts[-1][1] - pts[-2][1], pts[-1][0] - pts[-2][0])
        curl_n = 14
        for k in range(1, curl_n + 1):
            u = k / curl_n
            a = ang0 + curl_dir * u * math.pi * curl_turns
            step_len = max(1.1, r1 * 1.35) * (1.0 - u * 0.58)
            tx += math.cos(a) * step_len
            ty += math.sin(a) * step_len
            pts.append((tx, ty))

        tot = max(1, len(pts) - 1)
        suckers: list[tuple[int, int, float]] = []
        for idx, (x, y) in enumerate(pts):
            t = idx / tot
            # 粗到细自然锥形过渡
            r = r0 * ((1.0 - t) ** 0.78) + r1 * (t ** 0.78)
            if t > 0.78:
                r = max(1.0, r * (1.0 - (t - 0.78) * 1.8))
            ir = max(1, int(math.ceil(r)))
            ix, iy = int(round(x)), int(round(y))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    if dx * dx + dy * dy <= (r + 0.15) ** 2:
                        lt = (-dx * 0.55 - dy * 0.75) / max(1.0, r)
                        if lt > 0.54:
                            c = OCT_H
                        elif lt > 0.14:
                            c = OCT_L
                        elif lt > -0.24:
                            c = OCT_M
                        elif lt > -0.62:
                            c = OCT_D
                        else:
                            c = OCT_XD
                        put(img, ix + dx, iy + dy, c)
            # 计算法向量放置内侧浅粉薰衣草吸盘
            if 3 <= idx <= tot - 5 and idx % 4 == 0 and r >= 1.6:
                nx_v = pts[min(tot, idx + 1)][0] - pts[max(0, idx - 1)][0]
                ny_v = pts[min(tot, idx + 1)][1] - pts[max(0, idx - 1)][1]
                ln = max(0.01, math.hypot(nx_v, ny_v))
                px_n = -ny_v / ln * sucker_side
                py_n = nx_v / ln * sucker_side
                sx = int(round(x + px_n * (r * 0.72)))
                sy = int(round(y + py_n * (r * 0.72) + 0.5))
                suckers.append((sx, sy, r))

        # 吸盘最后覆盖渲染，保证清晰锐利不被触手主体吃掉！
        for sx, sy, r in suckers:
            put(img, sx, sy, CUP_L)
            if r >= 2.8:
                put(img, sx + 1, sy, CUP_M)
                put(img, sx, sy + 1, CUP_D)
                put(img, sx + 1, sy + 1, OCT_XD)
            else:
                put(img, sx, sy + 1, CUP_D)

    def draw_octopus_mantle(img: Image.Image, hx: int, hy: int, rx: int, ry: int, spotted: bool = False) -> None:
        """经典饥荒/深渊巨章鼓囊紫靛头颅（后斜梨形囊体 + 荧光斑点 + 深眉骨凶猛琥珀绿横瞳双目！）"""
        tall_ry = int(round(ry * 1.28))
        # 头部入水阴影与波纹
        draw_ripple(img, hx, hy + ry // 2 + 4, int(rx * 1.25), max(4, ry // 3))
        for dy in range(-tall_ry, ry // 2 + 5):
            ny = dy / max(1, tall_ry)
            # 顶部圆鼓略向后左倾、中下段收窄至眉骨与腮部
            tilt_x = ny * rx * 0.22 - math.sin(ny * 2.8) * rx * 0.08
            if ny < -0.10:
                u = (ny + 0.10) / -0.90
                w_m = 1.06 * math.sqrt(max(0.0, 1.0 - u * u))
            else:
                w_m = max(0.68, 1.06 - (ny + 0.10) * 0.42)
            hw = max(1, int(round(rx * w_m)))
            for dx in range(-hw, hw + 1):
                nx = dx / max(1.0, hw)
                lt = -nx * 0.52 - ny * 0.60
                # 顶部肉棱肌理微起伏
                ridge = math.sin(nx * 5.0) * 0.08
                lt += ridge
                if lt > 0.54:
                    c = OCT_H
                elif lt > 0.14:
                    c = OCT_L
                elif lt > -0.24:
                    c = OCT_M
                elif lt > -0.60:
                    c = OCT_D
                else:
                    c = OCT_XD
                put(img, hx + int(round(tilt_x)) + dx, hy + dy, c)

        # 终极形态荧光斑纹（发光青绿/亮紫生物发光斑点）
        if spotted:
            spot_coords = [
                (-0.48, -0.62, 2), (-0.12, -0.78, 2), (0.34, -0.66, 2),
                (-0.62, -0.26, 2), (0.04, -0.44, 3), (0.52, -0.30, 2),
                (-0.34, -0.18, 2), (0.28, -0.16, 2),
            ]
            for sx_n, sy_n, sr in spot_coords:
                ny = sy_n
                tilt_x = ny * rx * 0.22 - math.sin(ny * 2.8) * rx * 0.08
                scx = hx + int(round(tilt_x + sx_n * rx * 0.85))
                scy = hy + int(round(sy_n * tall_ry))
                for sdy in range(-sr + 1, sr):
                    for sdx in range(-sr + 1, sr):
                        if sdx * sdx + sdy * sdy <= (sr - 0.5) ** 2:
                            put(img, scx + sdx, scy + sdy, PAL["neon_g"] if (sdx == 0 and sdy == 0) else PAL["shroom_h"])

        # 眉骨深陷的凶猛发光琥珀-翠绿横瞳章鱼双目
        eye_y = hy + int(round(ry * 0.16))
        eye_sep = max(5, int(round(rx * 0.46)))
        for side in (-1, 1):
            ex = hx + side * eye_sep
            # 怒眉肉棱（外高内低，威严霸气）
            for dx in range(-4, 5):
                brow_y = eye_y - 4 + (1 if dx * side < 0 else 0)
                put(img, ex + dx, brow_y, OCT_H if dx * side > 0 else OCT_L)
                put(img, ex + dx, brow_y + 1, OCT_XD)
            # 发光琥珀翠绿虹膜 + 标志性水平长方横瞳
            for dy in (-2, -1, 0, 1, 2):
                for dx in (-3, -2, -1, 0, 1, 2, 3):
                    if (dx / 3.2) ** 2 + (dy / 2.2) ** 2 <= 1.0:
                        if dy == 0 and abs(dx) <= 2:
                            c = OCT_XD  # 章鱼标志性水平横瞳！
                        elif dy < 0:
                            c = PAL["gold_h"] if abs(dx) <= 1 else PAL["gold_m"]
                        else:
                            c = PAL["neon_g"] if abs(dx) <= 1 else PAL["gold_m"]
                        put(img, ex + dx, eye_y + dy, c)
            # 眼神高光点
            put(img, ex - 1, eye_y - 1, PAL["snow"])

    # S1: 暗紫幽绿沸腾沼池 + 2 条卷曲触手尖破水探出
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX, CY + 4, 28, 12, BOG_POOL, PAL["pine_d"], OCT_XD)
    draw_bog_bubbles(s1, [(CX - 10, CY + 2, 2), (CX + 4, CY + 8, 2), (CX - 2, CY - 1, 1), (CX + 14, CY + 2, 1)])
    draw_octopus_tentacle(s1, (CX - 12, CY + 3), (CX - 15, CY - 7), (CX - 20, CY - 15), (CX - 26, CY - 16), 3.4, 1.1, curl_dir=-1, curl_turns=1.05, sucker_side=1)
    draw_octopus_tentacle(s1, (CX + 11, CY + 6), (CX + 14, CY - 3), (CX + 20, CY - 9), (CX + 25, CY - 8), 3.0, 1.0, curl_dir=1, curl_turns=0.95, sucker_side=-1)

    # S2: 4 条粗壮渐细卷曲触腕（带浅粉吸盘）破沼升起
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s2, CX, CY + 5, 42, 17, BOG_POOL, PAL["pine_d"], OCT_XD)
    draw_bog_bubbles(s2, [(CX - 4, CY + 4, 2), (CX + 8, CY + 10, 2), (CX - 18, CY + 11, 2), (CX + 20, CY + 1, 1)])
    # 后左高扬触手
    draw_octopus_tentacle(s2, (CX - 16, CY - 1), (CX - 19, CY - 16), (CX - 28, CY - 28), (CX - 38, CY - 26), 4.4, 1.2, curl_dir=-1, curl_turns=1.15, sucker_side=1)
    # 后右卷曲触手
    draw_octopus_tentacle(s2, (CX + 14, CY - 2), (CX + 18, CY - 14), (CX + 26, CY - 24), (CX + 35, CY - 22), 4.2, 1.2, curl_dir=1, curl_turns=1.1, sucker_side=-1)
    # 前左探出触手
    draw_octopus_tentacle(s2, (CX - 22, CY + 10), (CX - 30, CY + 4), (CX - 38, CY - 4), (CX - 44, CY + 2), 3.8, 1.1, curl_dir=1, curl_turns=1.0, sucker_side=1)
    # 前右S形卷曲触手
    draw_octopus_tentacle(s2, (CX + 18, CY + 11), (CX + 26, CY + 5), (CX + 36, CY - 2), (CX + 44, CY + 4), 4.0, 1.1, curl_dir=-1, curl_turns=1.05, sucker_side=-1)

    # S3: 紫靛巨型章鱼头破沼现身（琥珀翠绿怒目）+ 6 条触腕缠绕青苔枯木
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s3, CX, CY + 6, 56, 22, BOG_POOL, PAL["pine_d"], OCT_XD)
    draw_bog_bubbles(s3, [(CX - 24, CY + 14, 2), (CX + 14, CY + 16, 2), (CX + 34, CY + 4, 2)])
    # 两侧青苔朽木
    draw_mossy_log(s3, CX - 56, CY + 4, CX - 32, CY + 16, 4.2)
    draw_mossy_log(s3, CX + 34, CY + 14, CX + 58, CY + 2, 4.0)
    # 后排2条高扬触手
    draw_octopus_tentacle(s3, (CX - 22, CY - 4), (CX - 28, CY - 24), (CX - 38, CY - 38), (CX - 50, CY - 34), 5.0, 1.3, curl_dir=-1, curl_turns=1.2, sucker_side=1)
    draw_octopus_tentacle(s3, (CX + 20, CY - 6), (CX + 26, CY - 22), (CX + 36, CY - 34), (CX + 48, CY - 30), 4.8, 1.3, curl_dir=1, curl_turns=1.15, sucker_side=-1)
    # 紫靛巨型章鱼头（略偏后左，打破对称）
    draw_octopus_mantle(s3, CX - 4, CY - 8, rx=16, ry=15, spotted=False)
    # 中排2条缠绕左右青苔枯木的触手！
    draw_octopus_tentacle(s3, (CX - 28, CY + 6), (CX - 40, CY + 2), (CX - 46, CY + 12), (CX - 56, CY + 14), 4.6, 1.2, curl_dir=-1, curl_turns=1.1, sucker_side=1)
    draw_octopus_tentacle(s3, (CX + 26, CY + 4), (CX + 40, CY + 2), (CX + 48, CY + 10), (CX + 58, CY + 12), 4.6, 1.2, curl_dir=1, curl_turns=1.1, sucker_side=-1)
    # 前排2条卷曲触手
    draw_octopus_tentacle(s3, (CX - 14, CY + 14), (CX - 20, CY + 22), (CX - 32, CY + 26), (CX - 40, CY + 20), 4.2, 1.2, curl_dir=1, curl_turns=1.05, sucker_side=1)
    draw_octopus_tentacle(s3, (CX + 12, CY + 14), (CX + 18, CY + 24), (CX + 30, CY + 26), (CX + 38, CY + 18), 4.2, 1.2, curl_dir=-1, curl_turns=1.05, sucker_side=-1)

    # S4: 终极深渊沼泽章鱼巨怪（184×144 广域铺满！发光斑纹巨颅 + 8条不对称有机盘绕3D触腕！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s4, CX, CY + 6, 72, 27, BOG_POOL, PAL["pine_d"], OCT_XD)
    draw_bog_bubbles(s4, [
        (CX - 38, CY + 18, 2), (CX - 6, CY + 24, 3), (CX + 26, CY + 20, 2),
        (CX + 50, CY + 6, 2), (CX - 54, CY + 2, 2), (CX + 10, CY - 14, 2),
    ])
    # 两侧朽木残桩与苔藓圆木
    draw_mossy_log(s4, CX - 70, CY + 2, CX - 42, CY + 18, 4.6)
    draw_mossy_log(s4, CX + 40, CY + 18, CX + 72, CY + 4, 4.4)
    # 1 & 2: 后排左/右擎天冲出并卷曲的巨型S形触腕（不对称高低错落！）
    draw_octopus_tentacle(s4, (CX - 26, CY - 6), (CX - 34, CY - 32), (CX - 48, CY - 52), (CX - 64, CY - 46), 6.0, 1.4, curl_dir=-1, curl_turns=1.25, sucker_side=1)
    draw_octopus_tentacle(s4, (CX + 18, CY - 10), (CX + 26, CY - 34), (CX + 44, CY - 48), (CX + 58, CY - 40), 5.6, 1.4, curl_dir=1, curl_turns=1.2, sucker_side=-1)
    # 3: 远后中偏右偷袭挥舞触腕
    draw_octopus_tentacle(s4, (CX + 38, CY - 4), (CX + 54, CY - 18), (CX + 68, CY - 26), (CX + 76, CY - 16), 4.8, 1.2, curl_dir=1, curl_turns=1.15, sucker_side=-1)
    # 巨型发光斑纹深渊章鱼头（偏后左雄踞沼心）
    draw_octopus_mantle(s4, CX - 6, CY - 12, rx=20, ry=19, spotted=True)
    # 4 & 5: 中排粗壮缠绕左右青苔圆木的触腕
    draw_octopus_tentacle(s4, (CX - 34, CY + 6), (CX - 50, CY - 2), (CX - 62, CY + 12), (CX - 76, CY + 10), 5.4, 1.3, curl_dir=-1, curl_turns=1.15, sucker_side=1)
    draw_octopus_tentacle(s4, (CX + 26, CY + 4), (CX + 44, CY - 2), (CX + 58, CY + 12), (CX + 74, CY + 14), 5.4, 1.3, curl_dir=1, curl_turns=1.15, sucker_side=-1)
    # 6 & 7: 前排向地块前缘舒展盘曲的吸盘触腕
    draw_octopus_tentacle(s4, (CX - 20, CY + 14), (CX - 32, CY + 24), (CX - 48, CY + 30), (CX - 58, CY + 22), 5.0, 1.3, curl_dir=1, curl_turns=1.15, sucker_side=1)
    draw_octopus_tentacle(s4, (CX + 14, CY + 14), (CX + 28, CY + 26), (CX + 44, CY + 30), (CX + 56, CY + 22), 5.0, 1.3, curl_dir=-1, curl_turns=1.15, sucker_side=-1)
    # 8: 正前方短促蓄势勾起的第 8 条触腕
    draw_octopus_tentacle(s4, (CX - 2, CY + 18), (CX + 2, CY + 28), (CX - 10, CY + 34), (CX - 18, CY + 30), 4.2, 1.2, curl_dir=1, curl_turns=1.05, sucker_side=1)
    draw_sparkle(s4, CX - 24, CY - 34, PAL["tech_h"], PAL["neon_g"])
    draw_sparkle(s4, CX + 20, CY - 28, PAL["shroom_p"], PAL["shroom_h"])

    base_url = "/assets/landmarks/swamp/tentacle-bog-pit"
    return save_landmark(
        pub / "swamp/tentacle-bog-pit",
        [s1, s2, s3, s4],
        {
            "id": "tentacle-bog-pit",
            "name": "深沼章鱼巨怪坑",
            "subtitle": "暗瞳沼洼 → 四腕破沼 → 巨颅缠木 → 深渊克拉肯章鱼王",
            "theme": "swamp",
            "medium": "swamp",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.40,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "暗瞳沼洼", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "四腕破沼", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "巨颅缠木", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": -11, "dy": -6, "color": "#84f2a8"}, {"dx": 3, "dy": -6, "color": "#84f2a8"}]},
                {
                    "stage": 4,
                    "label": "深渊章鱼王",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": -15, "dy": -9, "color": "#84f2a8"},
                        {"dx": 3, "dy": -9, "color": "#84f2a8"},
                        {"dx": -6, "dy": -24, "color": "#d498f8"},
                    ],
                    "animFx": [
                        {"type": "purple_spores", "dx": 0, "dy": -14, "rx": 54, "ry": 24, "count": 12},
                        {"type": "chimney_smoke", "dx": 0, "dy": 4, "seed": 6},
                    ],
                },
            ],
        },
    )


def craft_spore_lantern_bridge(pub: Path) -> dict:
    """毒沼 04：孢子灯廊木桥（真 2:1 等距立体风雨廊桥：高脚木桩跨沼泽溪流 + 双排护栏与阶梯桥面 + 3D 坡顶长廊 + 垂挂荧光孢子灯笼！）"""
    W, H = 180, 140
    CX, CY = 90, 96

    def draw_iso_bridge(img: Image.Image, span: int, with_posts: bool, with_roof: bool) -> None:
        # 1. 桥下自然蜿蜒的毒沼溪流（沿与桥身垂直的 2:1 方向流过桥底，非生硬圆池！）
        for i in range(-28, 29):
            sx = CX + int(round(i * 1.4))
            sy = CY + 6 + int(round(i * 0.72 + math.sin(i * 0.2) * 2.5))
            for w in range(-7, 8):
                c = PAL["obs_d"] if abs(w) > 5 else (PAL["pine_d"] if (i + w) % 3 != 0 else PAL["shroom_d"])
                if abs(w) <= 2 and (i % 7 == 0):
                    c = PAL["neon_g"]
                put(img, sx + w, sy + w // 2, c)

        # 2. 两岸木石桥墩与桥下插入泥沼的木桩
        for end_s in (-span, span):
            px = CX + int(round(end_s * 1.0))
            py = CY + 4 - int(round(end_s * 0.5))
            draw_iso_box(img, px, py + 5, 8, 4, 6, (PAL["stone_h"], PAL["stone_l"]), (PAL["stone_l"], PAL["stone_m"]), (PAL["stone_m"], PAL["stone_d"]), PAL["obs_d"], px)
        for pier_s in (-span // 2, 0, span // 2):
            px = CX + int(round(pier_s * 1.0))
            py = CY + 6 - int(round(pier_s * 0.5))
            for dz in range(12):
                put(img, px - 4, py + 4 - dz, PAL["wood_d"])
                put(img, px - 3, py + 4 - dz, PAL["wood_m"])
                put(img, px + 4, py + 8 - dz, PAL["wood_d"])
                put(img, px + 5, py + 8 - dz, PAL["wood_m"])

        # 3. 沿标准 2:1 等距方向 (+2, -1) 向上拱起的立体木板桥面（10px 宽，清晰横木板缝！）
        for s in range(-span, span + 1):
            u = s / max(1, span)
            arch = int(round((1.0 - u * u) * 14))
            bx = CX + s
            by = CY + 4 - int(round(s * 0.5)) - arch
            # 后侧木护栏（先画被桥面部分遮挡）
            put(img, bx - 5, by - 7, PAL["wood_m"])
            if s % 8 == 0:
                for ry in range(1, 7):
                    put(img, bx - 5, by - ry, PAL["wood_d"])
            # 立体宽木板桥面与桥侧厚梁
            plank_seam = (s % 4 == 0)
            for w in range(-5, 6):
                px = bx + w
                py = by + w // 2
                c = PAL["wood_d"] if plank_seam else (PAL["wood_h"] if w < -1 else (PAL["wood_l"] if w < 3 else PAL["wood_m"]))
                put(img, px, py, c)
            # 桥侧底部厚木拱梁
            put(img, bx + 5, by + 3, PAL["wood_d"])
            put(img, bx + 5, by + 4, PAL["obs_d"])
            # 前侧清晰木护栏与立柱
            put(img, bx + 5, by - 3, PAL["wood_h"])
            put(img, bx + 5, by - 2, PAL["wood_m"])
            if s % 8 == 0:
                for ry in range(0, 5):
                    put(img, bx + 5, by + 2 - ry, PAL["wood_l"] if ry < 3 else PAL["wood_d"])

        # 4. 双排通透廊柱与垂挂发光孢子灯笼
        if with_posts:
            for s in range(-span + 10, span - 9, 14):
                u = s / max(1, span)
                arch = int(round((1.0 - u * u) * 14))
                bx = CX + s
                by = CY + 4 - int(round(s * 0.5)) - arch
                for dz in range(16):
                    put(img, bx - 5, by - 2 - dz, PAL["wood_d"])
                    put(img, bx + 5, by + 2 - dz, PAL["wood_l"] if dz % 2 == 0 else PAL["wood_d"])
                    put(img, bx + 6, by + 2 - dz, PAL["wood_d"])
                # 垂挂暖金/荧光绿灯笼
                put(img, bx + 1, by - 13, PAL["wood_d"])
                put(img, bx + 1, by - 12, PAL["gold_h"])
                put(img, bx + 1, by - 11, PAL["neon_g"])
                put(img, bx + 2, by - 12, PAL["gold_l"])

        # 5. 立体 3D 坡顶风雨长廊瓦顶（双坡面：上亮紫瓦 + 下暗紫檐 + 亮青荧光脊饰！）
        if with_roof:
            for s in range(-span + 6, span - 5):
                u = s / max(1, span)
                arch = int(round((1.0 - u * u) * 14))
                bx = CX + s
                ry_top = CY - 16 - int(round(s * 0.5)) - arch
                # 后坡与前坡（形成清晰人字坡顶断面！）
                for w in range(-7, 8):
                    slope_drop = abs(w)
                    px = bx + w
                    py = ry_top + slope_drop // 2 + (w // 2)
                    tile = (s % 4 == 0)
                    if w == 0:
                        c = PAL["neon_g"] if s % 4 == 0 else PAL["shroom_p"]
                    elif w < 0:
                        c = PAL["shroom_l"] if not tile else PAL["shroom_m"]
                    else:
                        c = PAL["shroom_h"] if (w < 4 and not tile) else (PAL["shroom_m"] if not tile else PAL["shroom_d"])
                    put(img, px, py, c)
                    put(img, px, py + 1, PAL["shroom_d"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_bridge(s1, span=26, with_posts=False, with_roof=False)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_bridge(s2, span=34, with_posts=True, with_roof=False)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_bridge(s3, span=42, with_posts=True, with_roof=True)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_bridge(s4, span=48, with_posts=True, with_roof=True)
    draw_mushroom(s4, CX - 52, CY + 26, 11, 2, 8, 5)
    draw_mushroom(s4, CX + 52, CY - 16, 11, 2, 8, 5)
    draw_brazier(s4, CX - 38, CY + 28, lit=True)

    base_url = "/assets/landmarks/swamp/spore-lantern-bridge"
    return save_landmark(
        pub / "swamp/spore-lantern-bridge",
        [s1, s2, s3, s4],
        {
            "id": "spore-lantern-bridge",
            "name": "孢子灯廊木桥",
            "subtitle": "沼泽拱桥 → 灯笼木桥 → 幻紫风雨廊桥 → 宏伟荧光灯廊大桥",
            "theme": "swamp",
            "medium": "swamp",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.4,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "沼泽拱桥", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "灯笼木桥", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "glows": [{"dx": 0, "dy": -18, "color": "#84f2a8"}]},
                {"stage": 3, "label": "风雨廊桥", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": -14, "dy": -12, "color": "#84f2a8"}, {"dx": 14, "dy": -24, "color": "#d498f8"}]},
                {
                    "stage": 4,
                    "label": "荧光大廊桥",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": -20, "dy": -10, "color": "#84f2a8"}, {"dx": 0, "dy": -24, "color": "#fff0a0"}, {"dx": 20, "dy": -30, "color": "#d498f8"}],
                    "animFx": [
                        {"type": "purple_spores", "dx": 0, "dy": -30, "rx": 46, "ry": 26, "count": 14},
                        {"type": "fireflies", "dx": 0, "dy": -12, "rx": 48, "ry": 20, "count": 10, "color": "#84f2a8"},
                    ],
                },
            ],
        },
    )


# ============================================================================
# ❄️ 冰海（ice）4 套旗舰
# ============================================================================
def craft_aurora_ice_palace(pub: Path) -> dict:
    """冰海 01：极光冰晶圣殿（顶破天际线）：冰棱晶石 → 雪拱冰屋 → 多尖塔冰宫 → 擎天极光水晶城堡"""
    W, H = 112, 128
    CX, CY = 56, 102

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_crystal(s1, CX - 4, CY, 11, 3, ICE4)
    draw_crystal(s1, CX + 5, CY + 1, 8, 2, ICE4)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_dome(s2, CX, CY, 13, 10, ICE4, rim=PAL["snow"])
    draw_crystal(s2, CX - 13, CY + 2, 12, 3, ICE4)
    draw_crystal(s2, CX + 13, CY + 2, 12, 3, ICE4)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s3, CX, CY, 20, 10, 14, ICE_TOP, ICE_L, ICE_R, PAL["ice_d"], 601)
    draw_crystal(s3, CX, CY - 14, 28, 6, ICE4)
    draw_crystal(s3, CX - 16, CY - 4, 22, 4, ICE4)
    draw_crystal(s3, CX + 16, CY - 4, 22, 4, ICE4)
    put(s3, CX, CY - 6, PAL["gold_h"])

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s4, CX, CY, 25, 12, 18, ICE_TOP, ICE_L, ICE_R, PAL["ice_d"], 601)
    draw_crystal(s4, CX, CY - 18, 48, 8, (PAL["ice_m"], PAL["ice_l"], PAL["tech_m"], PAL["snow"]))
    draw_crystal(s4, CX - 20, CY - 6, 34, 5, ICE4)
    draw_crystal(s4, CX + 20, CY - 6, 34, 5, ICE4)
    draw_crystal(s4, CX - 30, CY + 4, 20, 4, ICE4)
    draw_crystal(s4, CX + 30, CY + 4, 20, 4, ICE4)
    put(s4, CX - 6, CY - 8, PAL["gold_h"])
    put(s4, CX + 6, CY - 8, PAL["gold_h"])
    draw_sparkle(s4, CX, CY - 70, PAL["tech_h"], PAL["neon_g"])

    base_url = "/assets/landmarks/ice/aurora-ice-palace"
    return save_landmark(
        pub / "ice/aurora-ice-palace",
        [s1, s2, s3, s4],
        {
            "id": "aurora-ice-palace",
            "name": "极光冰晶圣殿",
            "subtitle": "冰棱晶石 → 雪拱冰屋 → 多尖塔冰宫 → 擎天极光水晶城堡",
            "theme": "ice",
            "medium": "ice",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.25,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "冰棱晶石", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "雪拱冰屋", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "多尖塔冰宫", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -36, "color": "#dcfdff"}]},
                {
                    "stage": 4,
                    "label": "极光水晶城",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -64, "color": "#dcfdff", "isBeacon": True}, {"dx": 0, "dy": -8, "color": "#fff0a0"}],
                    "animFx": [
                        {"type": "aurora_ribbon", "dx": 0, "dy": -62, "span": 38},
                        {"type": "snowfall", "dx": 0, "dy": -20, "span": 46, "count": 12},
                    ],
                },
            ],
        },
    )


def craft_walrus_igloo_camp(pub: Path) -> dict:
    """冰海 02：极光彩窗冰屋村（v4 广域错落重做：放大画幅至 184×138，7 座大小与朝向各异的冰屋随性零星散布到整个冰海板块！）"""
    W, H = 184, 138
    CX, CY = 92, 96

    def draw_igloo(img: Image.Image, ix: int, iy: int, rx: int = 13, ry: int = 10, warm: bool = True, skylight: bool = False, facing: int = 1) -> None:
        for dy in range(-ry, 2):
            for dx in range(-rx, rx + 1):
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                if d <= 1.0:
                    is_h_seam = (dy % 3 == 0)
                    is_v_seam = ((dx + (dy // 3) * 3) % 6 == 0)
                    if skylight and dy <= -ry + 4 and abs(dx) <= rx // 2:
                        c = PAL["tech_h"] if (dx + dy) % 2 == 0 else PAL["neon_g"]
                    elif is_h_seam or is_v_seam:
                        c = PAL["water_m"] if dx < rx // 3 else PAL["ice_d"]
                    else:
                        c = PAL["snow"] if dx < -rx // 5 else (PAL["ice_h"] if dx < rx // 3 else PAL["ice_m"])
                    put(img, ix + dx, iy + dy, c)
        if skylight:
            for dy in range(5):
                put(img, ix - facing * (rx // 3), iy - ry - dy, PAL["stone_d"])
                put(img, ix - facing * (rx // 3) + 1, iy - ry - dy, PAL["stone_l"])
        # 按 facing (-1朝左 / 0朝正前 / +1朝右) 画出不同朝向的门廊与暖黄灯火！
        tx = ix + facing * (rx // 2)
        ty = iy + (3 if facing == 0 else 2)
        draw_dome(img, tx, ty, max(4, rx // 3 + 1), max(4, ry // 2), ICE4, rim=PAL["ice_m"])
        for dy in range(5):
            for dx in range(-2, 3):
                put(img, tx + dx, ty - dy, PAL["gold_h"] if (warm and abs(dx) <= 1 and dy >= 1) else (PAL["gold_m"] if warm and dy == 0 else PAL["ice_d"]))
        put(img, tx, ty - max(4, ry // 2), PAL["cloth_h"])
        put(img, tx, ty - max(4, ry // 2) + 1, PAL["gold_h"])

    def draw_sled(img: Image.Image, sx: int, sy: int) -> None:
        for dx in range(-7, 8):
            put(img, sx + dx, sy + 1, PAL["wood_d"])
            put(img, sx + dx, sy - 1, PAL["cloth_h"] if dx % 2 == 0 else PAL["wood_h"])
            if -4 <= dx <= 3:
                put(img, sx + dx, sy - 2, PAL["gold_l"] if dx < 0 else PAL["cloth_m"])
        put(img, sx + 8, sy, PAL["wood_d"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX - 10, CY + 4, 11, 5, (PAL["star_d"], PAL["water_d"], PAL["water_m"], PAL["ice_h"]), PAL["snow"], PAL["ice_m"])
    draw_line(s1, CX - 21, CY - 7, CX - 10, CY + 4, PAL["wood_m"])
    draw_igloo(s1, CX + 14, CY - 2, rx=11, ry=8, warm=True, skylight=False, facing=-1)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_igloo(s2, CX - 26, CY - 8, rx=14, ry=11, warm=True, skylight=True, facing=1)
    draw_igloo(s2, CX + 22, CY + 6, rx=11, ry=8, warm=True, skylight=False, facing=-1)
    draw_pool(s2, CX + 2, CY + 12, 9, 4, (PAL["star_d"], PAL["water_d"], PAL["water_m"], PAL["ice_h"]), PAL["snow"], PAL["ice_m"])
    draw_sled(s2, CX - 8, CY + 10)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_snow_pine(s3, CX - 56, CY - 4, 17)
    draw_snow_pine(s3, CX + 52, CY - 8, 16)
    draw_igloo(s3, CX - 34, CY - 14, rx=15, ry=12, warm=True, skylight=True, facing=1)
    draw_igloo(s3, CX + 26, CY - 10, rx=13, ry=10, warm=True, skylight=True, facing=-1)
    draw_igloo(s3, CX - 8, CY + 8, rx=10, ry=8, warm=True, skylight=False, facing=0)
    draw_igloo(s3, CX + 38, CY + 14, rx=11, ry=9, warm=True, skylight=False, facing=-1)
    draw_brazier(s3, CX + 8, CY + 4, lit=True)
    draw_sled(s3, CX - 36, CY + 14)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 广域错落零星散布在整块冰海板块上的 6 座不同大小、不同朝向的冰屋 + 篝火 + 冰钓洞 + 零散雪松！
    draw_snow_pine(s4, CX - 64, CY - 2, 18)
    draw_snow_pine(s4, CX + 62, CY - 6, 17)
    draw_snow_pine(s4, CX - 10, CY - 26, 15)
    draw_igloo(s4, CX - 38, CY - 16, rx=17, ry=14, warm=True, skylight=True, facing=1)
    draw_igloo(s4, CX + 24, CY - 20, rx=12, ry=9, warm=True, skylight=True, facing=-1)
    draw_igloo(s4, CX + 48, CY + 2, rx=14, ry=11, warm=True, skylight=False, facing=-1)
    draw_igloo(s4, CX - 54, CY + 12, rx=11, ry=8, warm=True, skylight=False, facing=1)
    draw_igloo(s4, CX - 6, CY + 2, rx=13, ry=10, warm=True, skylight=True, facing=0)
    draw_igloo(s4, CX + 18, CY + 20, rx=10, ry=8, warm=True, skylight=False, facing=0)
    draw_pool(s4, CX - 26, CY + 22, 9, 4, (PAL["star_d"], PAL["water_d"], PAL["water_m"], PAL["ice_h"]), PAL["snow"], PAL["ice_m"])
    draw_brazier(s4, CX + 16, CY - 2, lit=True)
    draw_brazier(s4, CX - 30, CY + 8, lit=True)
    draw_sled(s4, CX + 42, CY + 18)

    base_url = "/assets/landmarks/ice/walrus-igloo-camp"
    return save_landmark(
        pub / "ice/walrus-igloo-camp",
        [s1, s2, s3, s4],
        {
            "id": "walrus-igloo-camp",
            "name": "极光彩窗冰屋村",
            "subtitle": "冰面钓屋 → 双屋渔营 → 四屋错落村 → 广域极光冰屋聚落",
            "theme": "ice",
            "medium": "ice",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.42,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "冰面钓屋", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "双屋渔营", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "glows": [{"dx": -26, "dy": -8, "color": "#fff0a0"}]},
                {"stage": 3, "label": "错落冰屋村", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 8, "dy": 0, "color": "#efc247"}]},
                {
                    "stage": 4,
                    "label": "极光冰屋聚落",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": -38, "dy": -16, "color": "#fff0a0"}, {"dx": 16, "dy": -6, "color": "#efc247"}, {"dx": 48, "dy": 2, "color": "#fff0a0"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -44, "dy": -34, "seed": 2},
                        {"type": "chimney_smoke", "dx": 28, "dy": -32, "seed": 6},
                        {"type": "snowfall", "dx": 0, "dy": -20, "span": 64, "count": 12},
                    ],
                },
            ],
        },
    )


def craft_snowy_pine_village(pub: Path) -> dict:
    """冰海 03：雪松暖灯村落（v2 广域错落重做：184×138 广域散落大小不一、朝向与屋顶各异的北欧木屋与雪松林，绝不扎堆正中间！）"""
    W, H = 184, 138
    CX, CY = 92, 96

    def draw_cabin(img: Image.Image, hx: int, hy: int, rx: int, h: int, roof_style: str = "snow") -> None:
        draw_iso_box(img, hx, hy, rx, max(3, rx // 2), h, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], hx)
        if roof_style == "red":
            draw_gable_roof(img, hx, hy - h, rx + 2, max(4, rx // 2 + 1), 7, PAL["cloth_h"], PAL["cloth_d"], PAL["snow"])
        else:
            draw_gable_roof(img, hx, hy - h, rx + 2, max(4, rx // 2 + 1), 7, PAL["snow"], PAL["ice_l"], PAL["snow"])
        put(img, hx - 2, hy - h // 2, PAL["gold_h"])
        put(img, hx - 2, hy - h // 2 - 1, PAL["snow"])
        if rx >= 7:
            put(img, hx + 2, hy - h // 2, PAL["gold_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cabin(s1, CX - 12, CY + 2, 7, 8, "snow")
    draw_snow_pine(s1, CX + 14, CY - 4, 15)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cabin(s2, CX - 30, CY - 6, 8, 9, "red")
    draw_cabin(s2, CX + 24, CY + 8, 6, 7, "snow")
    draw_snow_pine(s2, CX - 48, CY + 6, 16)
    draw_snow_pine(s2, CX + 40, CY - 8, 15)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_snow_pine(s3, CX - 58, CY - 4, 18)
    draw_snow_pine(s3, CX + 54, CY - 10, 17)
    draw_cabin(s3, CX - 34, CY - 16, 10, 12, "red")
    draw_cabin(s3, CX + 28, CY - 12, 8, 9, "snow")
    draw_cabin(s3, CX - 42, CY + 12, 7, 8, "snow")
    draw_cabin(s3, CX + 12, CY + 14, 7, 8, "red")
    draw_snow_pine(s3, CX + 48, CY + 16, 16)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_snow_pine(s4, CX - 66, CY - 2, 19)
    draw_snow_pine(s4, CX - 12, CY - 26, 17)
    draw_snow_pine(s4, CX + 62, CY - 8, 18)
    draw_cabin(s4, CX - 40, CY - 16, 10, 13, "red")
    draw_cabin(s4, CX + 28, CY - 18, 9, 10, "snow")
    draw_cabin(s4, CX + 50, CY + 4, 8, 9, "red")
    draw_cabin(s4, CX - 52, CY + 14, 7, 8, "snow")
    draw_cabin(s4, CX - 4, CY + 2, 8, 9, "snow")
    draw_cabin(s4, CX + 22, CY + 22, 7, 8, "red")
    draw_snow_pine(s4, CX - 24, CY + 22, 15)
    draw_snow_pine(s4, CX + 46, CY + 22, 14)
    draw_brazier(s4, CX + 10, CY + 8, lit=True)
    draw_brazier(s4, CX - 24, CY + 4, lit=True)

    base_url = "/assets/landmarks/ice/snowy-pine-village"
    return save_landmark(
        pub / "ice/snowy-pine-village",
        [s1, s2, s3, s4],
        {
            "id": "snowy-pine-village",
            "name": "雪松暖灯村落",
            "subtitle": "孤立雪屋 → 散落双屋 → 广域雪松村 → 错落暖灯极地雪镇",
            "theme": "ice",
            "medium": "ice",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.42,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "孤立雪屋", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "散落双屋", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "animFx": [{"type": "chimney_smoke", "dx": -30, "dy": -20, "seed": 1}]},
                {"stage": 3, "label": "广域雪松村", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "animFx": [{"type": "chimney_smoke", "dx": -34, "dy": -32, "seed": 2}, {"type": "chimney_smoke", "dx": 28, "dy": -24, "seed": 5}]},
                {
                    "stage": 4,
                    "label": "暖灯极地雪镇",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": -40, "dy": -22, "color": "#fff0a0"}, {"dx": 10, "dy": 4, "color": "#efc247"}, {"dx": 50, "dy": 0, "color": "#fff0a0"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -40, "dy": -34, "seed": 2},
                        {"type": "chimney_smoke", "dx": 28, "dy": -32, "seed": 6},
                        {"type": "chimney_smoke", "dx": 22, "dy": 8, "seed": 9},
                        {"type": "snowfall", "dx": 0, "dy": -22, "span": 66, "count": 12},
                    ],
                },
            ],
        },
    )


def craft_glacier_ice_arch(pub: Path) -> dict:
    """冰海 04：等距立体蓝冰拱桥（v3 深化：从扁平2D正视图升级为真正的2.5D斜45°立体冰桥！带清晰桥面宽度、石冰桥墩、双侧极光冰灯与冰溪瀑布！）"""
    W, H = 114, 114
    CX, CY = 57, 86

    def draw_ice_gorge(img: Image.Image, rx: int, ry: int) -> None:
        # 桥下深蓝寒冰溪谷（带碎冰块反光）
        draw_pool(img, CX, CY + 5, rx, ry, (PAL["star_d"], PAL["water_d"], PAL["ice_d"], PAL["ice_m"]), PAL["snow"], PAL["ice_l"])
        for ix, iy in ((-10, 4), (9, 6), (0, 8)):
            put(img, CX + ix, CY + iy, PAL["ice_h"])
            put(img, CX + ix + 1, CY + iy, PAL["snow"])

    def draw_iso_ice_bridge(img: Image.Image, half_len: int, arch_h: int, deck_w: int = 8, rails: bool = False, lanterns: bool = False) -> None:
        # 2.5D 斜向等距立体蓝冰拱桥（从左下向右上跨越冰谷，桥面与桥身厚度立体分明！）
        for s in range(-half_len, half_len + 1):
            u = s / max(1, half_len)
            bx = CX + s
            # 等距斜向纵坐标（左下低、右上高）+ 优美拱起弧度
            base_y = CY - int(round(s * 0.34))
            arch_lift = int(round((1.0 - u * u) * arch_h))
            deck_y = base_y - arch_lift - 2

            # 1. 桥身正面厚实深蓝冰拱壁（强化与白雪地皮的高对比立体感！）
            wall_h = 7 if abs(u) < 0.62 else (7 + int(round((abs(u) - 0.62) / 0.38 * 11)))
            for dy in range(1, wall_h + 1):
                c = PAL["ice_m"] if dy <= 2 else (PAL["water_m"] if dy <= 4 else PAL["water_d"])
                put(img, bx, deck_y + deck_w // 2 + dy, c)
            # 拱底垂挂小冰锥
            if rails and abs(u) < 0.52 and s % 6 == 0:
                for ic in range(1, 5):
                    put(img, bx, deck_y + deck_w // 2 + wall_h + ic, PAL["tech_h"] if ic < 4 else PAL["snow"])

            # 2. 桥面立体宽度（覆盖白雪的宽阔桥道 + 蓝冰边沿）
            for dw in range(-deck_w // 2, deck_w // 2 + 1):
                is_edge = (dw == -deck_w // 2 or dw == deck_w // 2)
                c = PAL["ice_h"] if is_edge else (PAL["snow"] if (s + dw) % 5 != 0 else PAL["ice_h"])
                put(img, bx, deck_y + dw, c)

        if rails:
            # 双侧立体蓝冰矮护栏（后排+前排，强化 2.5D 纵深！）
            for side_off in (-deck_w // 2, deck_w // 2):
                for s in range(-half_len + 3, half_len - 2, 7):
                    u = s / max(1, half_len)
                    bx = CX + s
                    top_y = CY - int(round(s * 0.34)) - int(round((1.0 - u * u) * arch_h)) - 2 + side_off
                    for dy in range(5):
                        put(img, bx, top_y - dy, PAL["snow"] if dy == 4 else PAL["ice_l"])
                for s in range(-half_len + 3, half_len - 2):
                    u = s / max(1, half_len)
                    bx = CX + s
                    top_y = CY - int(round(s * 0.34)) - int(round((1.0 - u * u) * arch_h)) - 6 + side_off
                    put(img, bx, top_y, PAL["ice_h"])

        if lanterns:
            # 桥头与桥顶双侧 4 盏暖金极地灯柱（清晰发光！）
            for s in (-half_len + 5, 0, half_len - 5):
                u = s / max(1, half_len)
                bx = CX + s
                top_y = CY - int(round(s * 0.34)) - int(round((1.0 - u * u) * arch_h)) - 2 - deck_w // 2
                for dy in range(11):
                    put(img, bx, top_y - dy, PAL["wood_d"] if dy < 9 else PAL["ice_h"])
                put(img, bx, top_y - 11, PAL["gold_h"])
                put(img, bx - 1, top_y - 11, PAL["gold_l"])
                put(img, bx + 1, top_y - 11, PAL["gold_l"])
                put(img, bx, top_y - 12, PAL["snow"])

    # ① 深蓝冰溪谷 + 两岸冰砖桥墩
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_gorge(s1, 21, 8)
    draw_iso_box(s1, CX - 16, CY + 6, 7, 4, 7, ICE_TOP, ICE_L, ICE_R, PAL["ice_d"], 631)
    draw_iso_box(s1, CX + 16, CY - 2, 7, 4, 7, ICE_TOP, ICE_L, ICE_R, PAL["ice_d"], 632)

    # ② 天然等距立体蓝冰小桥
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_gorge(s2, 25, 10)
    draw_iso_ice_bridge(s2, half_len=24, arch_h=10, deck_w=7, rails=False, lanterns=False)

    # ③ 雕栏立体蓝冰拱桥（双排立体护栏 + 垂挂晶莹冰锥）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_gorge(s3, 31, 12)
    draw_iso_ice_bridge(s3, half_len=31, arch_h=16, deck_w=9, rails=True, lanterns=False)

    # ④ 极光暖灯冰川圣桥（桥头极光冰晶塔 + 双侧暖金灯柱 + 雪松相映！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_gorge(s4, 35, 13)
    draw_snow_pine(s4, CX + 39, CY - 14, 15)
    draw_iso_ice_bridge(s4, half_len=34, arch_h=19, deck_w=10, rails=True, lanterns=True)
    draw_crystal(s4, CX - 34, CY + 13, 15, 4, (PAL["ice_m"], PAL["ice_l"], PAL["tech_m"], PAL["neon_g"]))
    draw_sparkle(s4, CX, CY - 38, PAL["tech_h"], PAL["neon_g"])

    base_url = "/assets/landmarks/ice/glacier-ice-arch"
    return save_landmark(
        pub / "ice/glacier-ice-arch",
        [s1, s2, s3, s4],
        {
            "id": "glacier-ice-arch",
            "name": "冰川立体蓝冰桥",
            "subtitle": "深蓝冰溪谷 → 立体蓝冰桥 → 雕栏冰拱桥 → 极光暖灯冰桥",
            "theme": "ice",
            "medium": "ice",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.27,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "深蓝冰溪谷", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "立体蓝冰桥", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "雕栏冰拱桥", "minRichness": 0.58, "src": f"{base_url}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "极光暖灯冰桥",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -34, "color": "#fff0a0", "isBeacon": True}, {"dx": -28, "dy": -6, "color": "#fff0a0"}, {"dx": 28, "dy": -24, "color": "#fff0a0"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -20, "rx": 34, "ry": 16, "count": 12, "color": "#84f2a8"}],
                },
            ],
        },
    )


# ============================================================================
# ✨ 液态星光（starlight）4 套旗舰
# ============================================================================
def craft_starlight_astrolabe(pub: Path) -> dict:
    """星光 01：星海浑天巨仪（v2 强科技感重做：全息电路发光星盘底座 + 四座激光传导能量塔 + 悬浮等离子核心 + 三重全息科技星环！）"""
    W, H = 148, 136
    CX, CY = 74, 104

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX, CY, 14, 6, (PAL["star_d"], PAL["star_m"], PAL["tech_m"], PAL["tech_h"]), PAL["tech_h"], PAL["star_d"])
    draw_crystal(s1, CX, CY - 1, 16, 4, (PAL["star_m"], PAL["tech_m"], PAL["tech_h"], PAL["snow"]))

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s2, CX, CY + 2, 22, 9, (PAL["star_d"], PAL["star_m"], PAL["tech_m"], PAL["tech_h"]), PAL["tech_h"], PAL["star_d"])
    draw_iso_box(s2, CX, CY, 16, 8, 6, (PAL["tech_h"], PAL["star_h"]), STAR_L, STAR_R, PAL["star_d"], 701)
    draw_crystal(s2, CX, CY - 6, 22, 5, (PAL["star_m"], PAL["tech_m"], PAL["tech_h"], PAL["snow"]))

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 发光科技电路星盘底座
    draw_pool(s3, CX, CY + 4, 34, 14, (PAL["star_d"], PAL["star_m"], PAL["tech_m"], PAL["tech_h"]), PAL["tech_h"], PAL["star_d"])
    draw_iso_box(s3, CX, CY, 22, 11, 7, (PAL["tech_h"], PAL["star_h"]), STAR_L, STAR_R, PAL["star_d"], 701)
    # 两侧科幻能量传导柱 + 青色激光束汇聚核心
    for sx in (-26, 26):
        draw_iso_box(s3, CX + sx, CY + 2, 5, 3, 24, (PAL["tech_h"], PAL["snow"]), STAR_L, STAR_R, PAL["star_d"], 702 + sx)
        draw_line(s3, CX + sx, CY - 22, CX, CY - 32, PAL["tech_h"])
    draw_dome(s3, CX, CY - 7, 11, 10, (PAL["star_d"], PAL["tech_m"], PAL["tech_h"], PAL["snow"]), rim=PAL["tech_h"])
    # 悬浮全息科技双环与等离子核
    for deg in range(0, 360, 6):
        rad = math.radians(deg)
        put(s3, CX + int(round(math.cos(rad) * 18)), CY - 32 + int(round(math.sin(rad) * 8)), PAL["tech_h"] if deg % 12 == 0 else PAL["snow"])

    s4 = s3.copy()
    # 四向科幻能量塔 + 垂直全息光轴 + 三重交叉星环！
    for sx, sy in ((-36, 8), (36, 8)):
        draw_iso_box(s4, CX + sx, CY + sy, 4, 2, 18, (PAL["tech_h"], PAL["snow"]), STAR_L, STAR_R, PAL["star_d"], 706 + sx)
        draw_line(s4, CX + sx, CY + sy - 18, CX, CY - 34, PAL["tech_h"])
    for deg in range(0, 360, 5):
        rad = math.radians(deg)
        put(s4, CX + int(round(math.cos(rad) * 24)), CY - 34 + int(round(math.sin(rad) * 18)), PAL["tech_h"] if deg % 15 != 0 else PAL["snow"])
        put(s4, CX + int(round(math.cos(rad) * 12)), CY - 34 + int(round(math.sin(rad) * 24)), PAL["gold_h"] if deg % 20 == 0 else PAL["tech_m"])
    draw_dome(s4, CX, CY - 34, 6, 6, (PAL["tech_m"], PAL["tech_h"], PAL["snow"], PAL["snow"]))

    base_url = "/assets/landmarks/starlight/starlight-astrolabe"
    return save_landmark(
        pub / "starlight/starlight-astrolabe",
        [s1, s2, s3, s4],
        {
            "id": "starlight-astrolabe",
            "name": "星海浑天巨仪",
            "subtitle": "星能基座 → 单环星仪 → 双塔全息仪 → 科幻星海浑天圣仪",
            "theme": "starlight",
            "medium": "starlight",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "星能基座", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "单环星仪", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "全息星仪", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "animFx": [{"type": "armillary_orbit", "dx": 0, "dy": -32, "rx": 18, "ry": 8}]},
                {
                    "stage": 4,
                    "label": "科幻浑天仪",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -34, "color": "#76ecff"}],
                    "animFx": [
                        {"type": "armillary_orbit", "dx": 0, "dy": -34, "rx": 24, "ry": 10},
                        {"type": "armillary_orbit", "dx": 0, "dy": -34, "rx": 14, "ry": 14},
                    ],
                },
            ],
        },
    )


def craft_crescent_moon_cradle(pub: Path) -> dict:
    """星光 02：星湾荧光圣树（v3 去掉水池，粗壮盘根直接扎进地表，垂落触须升级高亮青紫荧光发光体！）"""
    W, H = 164, 156
    CX, CY = 82, 122
    STAR_LEAF5 = (PAL["star_d"], PAL["star_m"], PAL["shroom_h"], PAL["tech_h"], PAL["snow"])
    FLUOR_CYAN = (108, 252, 255, 255)
    FLUOR_PINK = (242, 156, 255, 255)
    FLUOR_CORE = (244, 255, 255, 255)

    def draw_tree_roots(img: Image.Image, cx: int, cy: int, scale: float) -> None:
        # 粗壮盘结树根直接扎进星光地皮（完全无水池/毒池！）
        draw_ground_shadow(img, cx, cy + 4, int(round(24 * scale)), int(round(10 * scale)), (28, 30, 62, 165))
        root_arms = [
            (-20, 7, 2.6), (-12, 10, 2.2), (10, 10, 2.2), (20, 7, 2.6),
            (-16, -2, 1.8), (16, -2, 1.8), (0, 11, 2.0),
        ]
        for rx, ry, rad in root_arms:
            ex = cx + int(round(rx * scale))
            ey = cy + int(round(ry * scale))
            mx = (cx + ex) // 2
            my = (cy + ey) // 2 - int(round(3 * scale))
            r_mid = max(1, int(round(rad * scale)))
            r_end = max(1, int(round(rad * 0.45 * scale)))
            root_pal = (PAL["star_d"], PAL["star_m"], PAL["star_l"], PAL["star_h"])
            draw_thick_seg(img, cx, cy - 2, mx, my, r_mid * 1.15, r_mid, root_pal)
            draw_thick_seg(img, mx, my, ex, ey, r_mid, r_end, root_pal)
            # 根系节点微光星脉
            put(img, mx, my - 1, FLUOR_CYAN)

    def draw_glow_tendrils(img: Image.Image, cx: int, top_y: int, span_x: int, count: int, max_len: int, seed: int) -> None:
        # 散乱飘逸、长短错落的野生荧光垂柳触须（彻底告别梳子排排站！）
        for i in range(count):
            # 非均匀伪随机横坐标分布 + 起垂高度错落
            h1 = ((i * 73 + seed * 19) % 100) / 100.0
            h2 = ((i * 41 + seed * 31 + 17) % 100) / 100.0
            t = (i / max(1, count - 1)) * 2.0 - 1.0
            jitter_x = (h1 - 0.5) * (span_x * 0.32)
            x0 = cx + int(round(t * span_x * 0.92 + jitter_x))
            y_start = top_y + int(round((h2 - 0.4) * 8))
            # 长度剧烈错落：短至 35% 到长至 108%，形成自然野生飘逸层次！
            length = max(8, int(round(max_len * (0.35 + 0.72 * h2) * (1.0 - abs(t) * 0.25))))
            is_cyan = ((i + int(h1 * 5)) % 2 == 0)
            c_mid = FLUOR_CYAN if is_cyan else FLUOR_PINK
            c_soft = PAL["tech_m"] if is_cyan else PAL["shroom_h"]
            drift = (h1 - 0.5) * 0.28  # 自然微风飘斜
            for dy in range(length):
                sway = int(round(math.sin(dy * (0.14 + h2 * 0.12) + i * 1.7) * (1.6 + h1 * 1.4) + dy * drift))
                px = x0 + sway
                py = y_start + dy
                if dy > length - 5:
                    put(img, px, py, FLUOR_CORE)
                    if dy > length - 3:
                        put(img, px - 1, py, c_mid)
                        put(img, px + 1, py, c_mid)
                elif dy % 4 == 0:
                    put(img, px, py, FLUOR_CORE)
                else:
                    put(img, px, py, c_mid if dy % 2 == 0 else c_soft)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_tree_roots(s1, CX, CY + 2, 0.35)
    for dy in range(13):
        put(s1, CX, CY - dy, PAL["star_h"])
    draw_sparkle(s1, CX, CY - 14, FLUOR_CORE, FLUOR_CYAN)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_tree_roots(s2, CX, CY + 2, 0.62)
    for dy in range(24):
        for dx in (-2, -1, 0, 1, 2):
            put(s2, CX + dx, CY - dy, PAL["star_h"] if dx <= 0 else PAL["star_d"])
    draw_canopy(s2, CX, CY - 26, 18, 8, STAR_LEAF5, 711)
    draw_canopy(s2, CX, CY - 34, 10, 8, STAR_LEAF5, 712)
    draw_glow_tendrils(s2, CX, CY - 20, 16, 9, 18, 712)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_tree_roots(s3, CX, CY + 2, 0.85)
    for dy in range(40):
        hw = 7 if dy < 7 else (5 if dy < 16 else 3)
        for dx in range(-hw, hw + 1):
            put(s3, CX + dx, CY - dy, PAL["star_h"] if dx <= 0 else PAL["star_d"])
    draw_canopy(s3, CX, CY - 40, 36, 11, STAR_LEAF5, 713)
    draw_canopy(s3, CX, CY - 52, 24, 10, STAR_LEAF5, 714)
    draw_canopy(s3, CX, CY - 64, 12, 11, STAR_LEAF5, 715)
    draw_glow_tendrils(s3, CX, CY - 34, 33, 15, 32, 714)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 粗壮盘根直接扎进星光地皮（完全无水池！）
    draw_tree_roots(s4, CX, CY + 3, 1.15)
    # 庞大盘根银白圣树干（带发光星脉纹）
    for dy in range(52):
        hw = 9 if dy < 8 else (6 if dy < 20 else 4)
        for dx in range(-hw, hw + 1):
            if dx == 0 and dy % 4 < 2:
                c = FLUOR_CYAN
            elif dx == -hw + 1:
                c = PAL["snow"]
            else:
                c = PAL["star_h"] if dx <= 0 else PAL["star_d"]
            put(s4, CX + dx, CY - dy, c)
    # 巍峨四层尖顶星光神树华盖
    draw_canopy(s4, CX, CY - 50, 48, 13, STAR_LEAF5, 713)
    draw_canopy(s4, CX, CY - 64, 34, 12, STAR_LEAF5, 714)
    draw_canopy(s4, CX, CY - 78, 20, 11, STAR_LEAF5, 715)
    draw_canopy(s4, CX, CY - 90, 9, 12, STAR_LEAF5, 716)
    draw_sparkle(s4, CX, CY - 104, FLUOR_CORE, FLUOR_CYAN)
    # 璀璨荧光垂落触须幕帘（高亮发光感！）
    draw_glow_tendrils(s4, CX, CY - 42, 44, 21, 40, 717)

    base_url = "/assets/landmarks/starlight/crescent-moon-cradle"
    return save_landmark(
        pub / "starlight/crescent-moon-cradle",
        [s1, s2, s3, s4],
        {
            "id": "crescent-moon-cradle",
            "name": "星湾荧光圣树",
            "subtitle": "星尘嫩芽 → 尖顶星树 → 荧光垂须树 → 庞大阿凡达荧光神树",
            "theme": "starlight",
            "medium": "starlight",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.4,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "星尘嫩芽", "minRichness": 0.0, "src": f"{base_url}/stage_1.png", "glows": [{"dx": 0, "dy": -14, "color": "#76ecff"}]},
                {"stage": 2, "label": "尖顶星树", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "glows": [{"dx": 0, "dy": -14, "color": "#76ecff"}]},
                {"stage": 3, "label": "荧光垂须树", "minRichness": 0.58, "src": f"{base_url}/stage_3.png",
                 "glows": [{"dx": -18, "dy": -14, "color": "#76ecff"}, {"dx": 18, "dy": -14, "color": "#f29cff"}]},
                {
                    "stage": 4,
                    "label": "星海荧光神树",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": 0, "dy": -96, "color": "#dcfdff"},
                        {"dx": -34, "dy": -14, "color": "#76ecff"},
                        {"dx": -14, "dy": -8, "color": "#f29cff"},
                        {"dx": 14, "dy": -8, "color": "#76ecff"},
                        {"dx": 34, "dy": -14, "color": "#f29cff"},
                    ],
                    "animFx": [{"type": "purple_spores", "dx": 0, "dy": -42, "rx": 46, "ry": 44, "count": 18}],
                },
            ],
        },
    )


def craft_floating_star_citadel(pub: Path) -> dict:
    """星光 03：浮空星海云城（散落星塔无大底座）：微光浮石塔 → 双塔驿站 → 错落星光城 → 云端银河星灯都"""
    W, H = 112, 118
    CX, CY = 56, 90

    def draw_star_tower(img: Image.Image, tx: int, ty: int, rx: int, h: int, dome: bool = False) -> None:
        draw_iso_box(img, tx, ty, rx, max(3, rx // 2), h, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], tx)
        put(img, tx, ty - h // 2, PAL["gold_h"])
        if dome:
            draw_dome(img, tx, ty - h - 2, max(4, rx - 1), max(4, rx - 1), (PAL["star_m"], PAL["star_l"], PAL["tech_m"], PAL["tech_h"]), rim=PAL["gold_h"], finial=PAL["gold_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_star_tower(s1, CX, CY, 6, 13, dome=True)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_star_tower(s2, CX - 10, CY - 2, 7, 16, dome=True)
    draw_star_tower(s2, CX + 11, CY + 3, 6, 11, dome=False)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_star_tower(s3, CX, CY - 10, 9, 26, dome=True)
    draw_star_tower(s3, CX - 19, CY - 2, 7, 15, dome=True)
    draw_star_tower(s3, CX + 18, CY - 1, 7, 16, dome=True)
    draw_star_tower(s3, CX - 8, CY + 8, 5, 9, dome=False)
    draw_star_tower(s3, CX + 9, CY + 9, 5, 9, dome=False)

    s4 = s3.copy()
    draw_star_tower(s4, CX - 29, CY + 6, 5, 11, dome=True)
    draw_star_tower(s4, CX + 29, CY + 6, 5, 11, dome=True)
    draw_sparkle(s4, CX, CY - 50, PAL["gold_h"], PAL["tech_h"])

    base_url = "/assets/landmarks/starlight/floating-star-citadel"
    return save_landmark(
        pub / "starlight/floating-star-citadel",
        [s1, s2, s3, s4],
        {
            "id": "floating-star-citadel",
            "name": "浮空星海云城",
            "subtitle": "微光浮石塔 → 双塔驿站 → 错落星光城 → 云端银河星灯都",
            "theme": "starlight",
            "medium": "starlight",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.26,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "微光星塔", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "双塔驿站", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "错落星光城", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -30, "color": "#dcfdff"}]},
                {
                    "stage": 4,
                    "label": "银河星灯都",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -46, "color": "#fff0a0", "isBeacon": True}, {"dx": -19, "dy": -14, "color": "#9ef4ff"}, {"dx": 18, "dy": -14, "color": "#9ef4ff"}],
                    "animFx": [
                        {"type": "drifting_clouds", "dx": 0, "dy": -38, "span": 46, "count": 4},
                        {"type": "fireflies", "dx": 0, "dy": -16, "rx": 34, "ry": 20, "count": 14, "color": "#fff0a0"},
                    ],
                },
            ],
        },
    )


def craft_crescent_star_anchor(pub: Path) -> dict:
    """星光 04：悬星水晶宫殿（彻底替换看不懂的十字船锚，改做多尖塔水晶宫殿+纤细银链悬挂发光星星与金月）：悬星水晶拱 → 双塔悬星门 → 悬星水晶宫 → 弯月千星水晶圣殿"""
    W, H = 114, 126
    CX, CY = 57, 98

    def draw_hanging_star(img: Image.Image, sx: int, top_y: int, chain_len: int, big: bool = False) -> None:
        # 垂坠银线 + 发光金色五角星
        for dy in range(chain_len):
            put(img, sx, top_y + dy, PAL["star_p"] if dy % 2 == 0 else PAL["star_h"])
        sy = top_y + chain_len + 1
        put(img, sx, sy, PAL["snow"])
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            put(img, sx + dx, sy + dy, PAL["gold_h"])
        if big:
            for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2), (-1, -1), (1, -1), (-1, 1), (1, 1)):
                put(img, sx + dx, sy + dy, PAL["gold_l"] if abs(dx) + abs(dy) == 2 else PAL["gold_h"])

    def draw_crescent_moon(img: Image.Image, mx: int, my: int, r: int = 6) -> None:
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                d1 = math.hypot(dx, dy)
                d2 = math.hypot(dx - 3, dy + 1)
                if d1 <= r and d2 > r * 0.78:
                    put(img, mx + dx, my + dy, PAL["snow"] if dx < -1 else PAL["gold_h"])

    def draw_palace_spire(img: Image.Image, px: int, py: int, rx: int, body_h: int, spire_h: int) -> None:
        draw_iso_box(img, px, py, rx, max(3, rx // 2), body_h, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], px + body_h)
        # 暖金拱窗
        put(img, px, py - body_h // 2, PAL["gold_h"])
        put(img, px, py - body_h // 2 - 1, PAL["snow"])
        # 晶莹多棱水晶尖塔顶
        draw_crystal(img, px, py - body_h, spire_h, max(3, rx - 1), (PAL["star_m"], PAL["star_l"], PAL["tech_m"], PAL["snow"]))

    # ① 悬星水晶小拱门（晶莹水晶门框正中垂挂一颗大金星）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s1, CX - 9, CY, 3, 2, 16, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 741)
    draw_iso_box(s1, CX + 9, CY, 3, 2, 16, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 742)
    for dx in range(-10, 11):
        u = dx / 10.0
        ay = CY - 16 - int(round((1.0 - u * u) * 7))
        for dy in range(3):
            put(s1, CX + dx, ay + dy, PAL["snow"] if dy == 0 else PAL["tech_h"])
    draw_hanging_star(s1, CX, CY - 20, chain_len=7, big=True)

    # ② 双塔悬星水晶门（双晶塔 + 高拱门 + 3颗错落悬挂的金星）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s2, CX, CY + 2, 18, 9, 4, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 743)
    draw_palace_spire(s2, CX - 13, CY - 2, 5, 16, 14)
    draw_palace_spire(s2, CX + 13, CY - 2, 5, 16, 14)
    for dx in range(-13, 14):
        u = dx / 13.0
        ay = CY - 20 - int(round((1.0 - u * u) * 9))
        for dy in range(3):
            put(s2, CX + dx, ay + dy, PAL["snow"] if dy == 0 else PAL["tech_h"])
    draw_hanging_star(s2, CX, CY - 26, chain_len=9, big=True)
    draw_hanging_star(s2, CX - 6, CY - 23, chain_len=5, big=False)
    draw_hanging_star(s2, CX + 6, CY - 23, chain_len=6, big=False)

    # ③ 悬星水晶宫殿（三座高低水晶尖塔 + 发光蓝白圆顶大殿 + 5颗垂悬金星）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s3, CX, CY + 3, 25, 12, 5, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 744)
    # 主殿与水晶圆顶
    draw_iso_box(s3, CX, CY - 2, 15, 7, 16, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 745)
    draw_dome(s3, CX, CY - 19, 11, 10, (PAL["star_m"], PAL["star_l"], PAL["tech_m"], PAL["snow"]), rim=PAL["gold_h"], finial=PAL["gold_h"])
    for wx in (-5, 0, 5):
        put(s3, CX + wx, CY - 9, PAL["gold_h"])
        put(s3, CX + wx, CY - 10, PAL["snow"])
    # 左右高耸水晶双尖塔
    draw_palace_spire(s3, CX - 20, CY - 2, 6, 20, 20)
    draw_palace_spire(s3, CX + 20, CY - 2, 6, 20, 20)
    # 从双塔挑檐垂悬的发光金星
    draw_hanging_star(s3, CX - 26, CY - 22, chain_len=8, big=False)
    draw_hanging_star(s3, CX - 13, CY - 26, chain_len=7, big=True)
    draw_hanging_star(s3, CX + 13, CY - 26, chain_len=7, big=True)
    draw_hanging_star(s3, CX + 26, CY - 22, chain_len=8, big=False)

    # ④ 弯月千星水晶圣殿（圆顶严密嵌合进大殿主体，彻底告别盖上去的分离感！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s4, CX, CY + 4, 30, 14, 6, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 746)
    draw_iso_box(s4, CX, CY - 2, 18, 9, 18, STAR_TOP, STAR_L, STAR_R, PAL["star_d"], 747)
    draw_dome(s4, CX, CY - 18, 14, 12, (PAL["star_m"], PAL["star_l"], PAL["tech_m"], PAL["snow"]), rim=PAL["gold_h"], finial=PAL["gold_h"])
    for wx in (-7, -2, 2, 7):
        put(s4, CX + wx, CY - 10, PAL["gold_h"])
        put(s4, CX + wx, CY - 11, PAL["snow"])
    # 四座对称水晶高塔
    draw_palace_spire(s4, CX - 21, CY - 3, 6, 22, 24)
    draw_palace_spire(s4, CX + 21, CY - 3, 6, 22, 24)
    draw_palace_spire(s4, CX - 31, CY + 3, 5, 14, 15)
    draw_palace_spire(s4, CX + 31, CY + 3, 5, 14, 15)
    # 跨越左右双高塔的星光水晶天桥，正中悬挂大金弯月与一排发光星星！
    for dx in range(-21, 22):
        u = dx / 21.0
        ay = CY - 45 - int(round((1.0 - u * u) * 14))
        put(s4, CX + dx, ay, PAL["snow"])
        put(s4, CX + dx, ay + 1, PAL["tech_h"])
    # 天桥正中悬挂发光大金弯月
    for dy in range(6):
        put(s4, CX, CY - 58 + dy, PAL["star_p"])
    draw_crescent_moon(s4, CX, CY - 48, r=6)
    # 错落零散悬挂的 12 颗星星挂坠（高高低低遍布宫殿天桥与飞檐！）
    for sx, top_y, clen, big in (
        (-15, -53, 8, True), (-8, -56, 12, False), (8, -56, 10, False), (15, -53, 8, True),
        (-27, -25, 9, False), (-23, -44, 7, False), (23, -44, 9, False), (27, -25, 9, False),
        (-36, -12, 7, False), (36, -12, 7, False), (-18, -32, 6, False), (18, -32, 6, False),
    ):
        draw_hanging_star(s4, CX + sx, CY + top_y, chain_len=clen, big=big)

    base_url = "/assets/landmarks/starlight/crescent-star-anchor"
    return save_landmark(
        pub / "starlight/crescent-star-anchor",
        [s1, s2, s3, s4],
        {
            "id": "crescent-star-anchor",
            "name": "悬星水晶宫殿",
            "subtitle": "悬星水晶拱 → 双塔悬星门 → 悬星水晶宫 → 强极光千星圣殿",
            "theme": "starlight",
            "medium": "starlight",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.27,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "悬星水晶拱", "minRichness": 0.0, "src": f"{base_url}/stage_1.png", "glows": [{"dx": 0, "dy": -12, "color": "#fff0a0"}]},
                {"stage": 2, "label": "双塔悬星门", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "glows": [{"dx": 0, "dy": -16, "color": "#fff0a0"}]},
                {"stage": 3, "label": "悬星水晶宫", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -26, "color": "#dcfdff"}]},
                {
                    "stage": 4,
                    "label": "极光千星殿",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -48, "color": "#fff0a0"}, {"dx": -15, "dy": -44, "color": "#fff0a0"}, {"dx": 15, "dy": -44, "color": "#fff0a0"}],
                    "animFx": [
                        {"type": "aurora_ribbon", "dx": 0, "dy": -60, "span": 46, "intensity": 2.2},
                        {"type": "aurora_ribbon", "dx": 4, "dy": -52, "span": 38, "intensity": 1.6},
                    ],
                },
            ],
        },
    )


def craft_nordic_snowglobe_village(pub: Path) -> dict:
    """冰海 05：北欧冬日飘雪水晶球（经典圣诞八音盒玩具水晶球：雪松球 → 暖灯木屋球 → 圣诞小镇球 → 北欧童话八音盒雪球！）"""
    W, H = 128, 134
    CX, CY = 64, 108

    # 经典酒红漆木 + 复古黄铜镶边八音盒底座
    BASE_D = (72, 18, 26, 255)
    BASE_M = (114, 28, 38, 255)
    BASE_L = (154, 42, 50, 255)
    BASE_H = (192, 68, 72, 255)
    GOLD_D = PAL["gold_d"]
    GOLD_M = PAL["gold_m"]
    GOLD_L = PAL["gold_l"]
    GOLD_H = PAL["gold_h"]
    # 引擎识别的半透明淡冰蓝水晶玻璃层（r∈[150..205], g>=205, b>=220 会被 dioramaRenderer 自动半透明折射渲染！）
    GLASS_TINT = (176, 224, 242, 255)
    GLASS_RIM = (132, 194, 224, 255)
    GLASS_EDGE_H = (220, 248, 255, 255)
    GLASS_SPEC = (255, 255, 255, 255)
    SNOW_H = (250, 253, 255, 255)
    SNOW_M = (212, 232, 244, 255)
    SNOW_D = (164, 196, 218, 255)
    ROOF_R = (196, 54, 52, 255)
    ROOF_D = (142, 34, 36, 255)
    WALL_L = (232, 206, 174, 255)
    WALL_D = (182, 150, 118, 255)
    PINE_D = (34, 78, 56, 255)
    PINE_L = (58, 116, 78, 255)
    WARM_WIN = (255, 226, 120, 255)
    WARM_CORE = (255, 250, 200, 255)

    def draw_pedestal(img: Image.Image, rx_top: int, rx_bot: int, h: int, has_key: bool = False, has_medallion: bool = False) -> int:
        top_y = CY - h
        for dy in range(h + 1):
            t = dy / max(1, h)
            cur_rx = int(round(rx_top + (rx_bot - rx_top) * (t ** 1.25)))
            cur_ry = max(3, int(round(cur_rx * 0.38)))
            y_row = top_y + dy
            for dx in range(-cur_rx, cur_rx + 1):
                arc_drop = int(round(math.sqrt(max(0.0, 1.0 - (dx / max(1, cur_rx)) ** 2)) * cur_ry))
                py = y_row + arc_drop
                nx = dx / max(1, cur_rx)
                if dy in (0, 1) or dy in (h - 2, h - 1):
                    c = GOLD_H if -0.55 < nx < -0.1 else (GOLD_L if nx < 0.35 else (GOLD_M if nx < 0.72 else GOLD_D))
                else:
                    c = BASE_H if -0.55 < nx < -0.15 else (BASE_L if nx < 0.25 else (BASE_M if nx < 0.68 else BASE_D))
                put(img, CX + dx, py, c)
                if dy < h:
                    put(img, CX + dx, py + 1, c)
        top_ry = max(3, int(round(rx_top * 0.38)))
        for dy in range(-top_ry, top_ry + 1):
            for dx in range(-rx_top, rx_top + 1):
                if (dx / max(1, rx_top)) ** 2 + (dy / max(1, top_ry)) ** 2 <= 1.0:
                    put(img, CX + dx, top_y + dy, BASE_D if dy < 0 else BASE_M)
        if has_medallion:
            my = top_y + h // 2 + top_ry - 1
            for dy in range(-2, 3):
                for dx in range(-2, 3):
                    if dx == 0 or dy == 0 or abs(dx) == abs(dy):
                        put(img, CX + dx, my + dy, GOLD_H if (dx == 0 and dy == 0) else GOLD_L)
        if has_key:
            kx = CX + rx_bot - 1
            ky = top_y + h // 2 + 2
            for dx in range(0, 6):
                put(img, kx + dx, ky, GOLD_L)
                put(img, kx + dx, ky + 1, GOLD_D)
            for dy in (-3, -2, 2, 3):
                for dx in (5, 6, 7):
                    put(img, kx + dx, ky + dy, GOLD_H if dy < 0 else GOLD_M)
            put(img, kx + 6, ky - 1, GOLD_L)
            put(img, kx + 6, ky + 1, GOLD_L)
        return top_y

    def draw_crystal_dome(img: Image.Image, gcx: int, gcy: int, r: int, draw_inside_fn) -> None:
        # 1) 真正 3D 球面法线渐变玻璃球体（菲涅尔厚玻璃折射边缘 + 球形夜空深浅层次，彻底告别平贴图！）
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                d = math.hypot(dx, dy)
                if d <= r:
                    nx, ny = dx / max(1.0, r), dy / max(1.0, r)
                    fresnel = d / max(1.0, r)
                    if fresnel > 0.92:
                        c = GLASS_SPEC if (nx + ny < -0.35) else ((64, 118, 178, 255) if (nx + ny > 0.35) else GLASS_EDGE_H)
                    elif fresnel > 0.80:
                        c = (162, 224, 252, 220) if (nx < 0 and ny < 0) else (86, 152, 214, 210)
                    else:
                        # 球体内部深浅天空曲率渐变
                        c = (44, 78, 134, 200) if ny < -0.35 else ((66, 116, 176, 190) if ny < 0.1 else (106, 168, 220, 185))
                    put(img, gcx + dx, gcy + dy, c)
        # 2) 球内实色北欧冬日微缩雪景（严格裁切在球内！）
        inner = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_inside_fn(inner, gcx, gcy, r)
        px_in = inner.load()
        for dy in range(-r + 2, r - 1):
            for dx in range(-r + 2, r - 1):
                if dx * dx + dy * dy <= (r - 2.0) ** 2:
                    col = px_in[gcx + dx, gcy + dy]
                    if col[3] > 0:
                        put(img, gcx + dx, gcy + dy, col)
        # 3) 玻璃球前景强立体弧形镜面月牙高光（宽弧反光+二次星点+右下环境反光弧！）
        for deg in range(196, 260, 2):
            rad = math.radians(deg)
            for dr in (r - 5.2, r - 4.0, r - 3.0):
                hx = int(round(gcx + math.cos(rad) * dr))
                hy = int(round(gcy + math.sin(rad) * dr))
                if dr < r - 4.5 and not (212 <= deg <= 244):
                    continue
                put(img, hx, hy, GLASS_SPEC if (212 <= deg <= 244 and dr > r - 4.6) else GLASS_EDGE_H)
        # 二次镜面亮点
        for ox, oy in ((0, 0), (1, 0), (0, 1)):
            put(img, gcx - int(r * 0.54) + ox, gcy - int(r * 0.20) + oy, GLASS_SPEC)
        # 右下曲面反光弧（强化球体 3D 体积感！）
        for deg in range(18, 72, 3):
            rad = math.radians(deg)
            for dr in (r - 3.4, r - 2.4):
                put(img, int(round(gcx + math.cos(rad) * dr)), int(round(gcy + math.sin(rad) * dr)), GLASS_EDGE_H if dr > r - 3.0 else (142, 206, 248, 220))

    def draw_snow_floor(inner: Image.Image, gcx: int, gcy: int, r: int, snow_top_off: int) -> int:
        sy = gcy + snow_top_off
        for y in range(sy, gcy + r):
            for x in range(gcx - r, gcx + r + 1):
                if (x - gcx) ** 2 + (y - gcy) ** 2 <= (r - 1.5) ** 2:
                    hill = int(round(math.sin((x - gcx) / max(1, r) * 2.2) * 1.5))
                    c = SNOW_H if y <= sy + 2 + hill else (SNOW_M if y <= sy + 6 else SNOW_D)
                    put(inner, x, y, c)
        return sy

    def draw_mini_pine(inner: Image.Image, px: int, by: int, h: int, ornaments: bool = False) -> None:
        for dy in range(3):
            put(inner, px, by - dy, PAL["wood_d"])
        tiers = max(2, h // 4)
        for t in range(tiers):
            ty = by - 2 - t * 3
            span = max(1, tiers - t + 1)
            for dy in range(3):
                w = max(0, span - dy)
                for dx in range(-w, w + 1):
                    c = SNOW_H if dy == 2 else (PINE_L if dx <= 0 else PINE_D)
                    put(inner, px + dx, ty - dy, c)
        # 圣诞树顶金星 + 彩球装饰
        if ornaments:
            top_y = by - 2 - tiers * 3
            put(inner, px, top_y, GOLD_H)
            put(inner, px, top_y - 1, GOLD_L)
            put(inner, px - 2, by - 5, ROOF_R)
            put(inner, px + 2, by - 7, GOLD_H)
            put(inner, px - 1, by - 9, (110, 224, 255, 255))

    def draw_nordic_cabin(inner: Image.Image, cx0: int, by: int, hw: int, wall_h: int, spire: bool = False) -> None:
        # 木墙体
        for dy in range(wall_h):
            for dx in range(-hw, hw + 1):
                put(inner, cx0 + dx, by - dy, WALL_L if dx <= 0 else WALL_D)
        # 温暖发光金窗
        for wy in range(max(1, wall_h // 2 - 1), min(wall_h - 1, wall_h // 2 + 2)):
            for wx in (-hw // 2, hw // 2):
                if abs(wx) < hw:
                    put(inner, cx0 + wx, by - wy, WARM_CORE if wy == wall_h // 2 else WARM_WIN)
        if spire:
            put(inner, cx0, by - wall_h // 2, WARM_CORE)
            put(inner, cx0, by - wall_h // 2 - 1, WARM_WIN)
        # 红色尖顶雪檐屋顶
        roof_h = hw + (5 if spire else 2)
        for dy in range(roof_h):
            rw = max(0, hw + 1 - int(dy * (hw + 1) / max(1, roof_h)))
            for dx in range(-rw, rw + 1):
                if abs(dx) >= rw - 1 or dy >= roof_h - 2:
                    c = SNOW_H  # 厚厚白雪覆檐
                else:
                    c = ROOF_R if dx <= 0 else ROOF_D
                put(inner, cx0 + dx, by - wall_h - dy, c)
        if spire:
            put(inner, cx0, by - wall_h - roof_h, GOLD_H)
            put(inner, cx0, by - wall_h - roof_h - 1, GOLD_L)

    def draw_snowman(inner: Image.Image, sx: int, sy: int) -> None:
        for dx, dy in ((-1, 0), (0, 0), (1, 0), (-1, -1), (0, -1), (1, -1), (0, -2), (0, -3)):
            put(inner, sx + dx, sy + dy, SNOW_H if dx <= 0 else SNOW_M)
        put(inner, sx, sy - 2, ROOF_R)      # 小红围巾
        put(inner, sx + 1, sy - 3, (248, 134, 42, 255))  # 胡萝卜小鼻子

    # =========================================================================
    # ① S1 · 雪松水晶球（紧凑酒红金边底座 + R=16 小雪球 + 球内雪松金星）
    # =========================================================================
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top1 = draw_pedestal(s1, rx_top=14, rx_bot=18, h=10)
    def inside_s1(inner, gcx, gcy, r):
        sy = draw_snow_floor(inner, gcx, gcy, r, snow_top_off=5)
        draw_mini_pine(inner, gcx, sy, h=12, ornaments=True)
    draw_crystal_dome(s1, CX, top1 - 12, 16, inside_s1)

    # =========================================================================
    # ② S2 · 暖灯木屋雪球（R=22 水晶球 + 球内红顶暖灯北欧小屋与双雪松）
    # =========================================================================
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top2 = draw_pedestal(s2, rx_top=19, rx_bot=24, h=12, has_medallion=True)
    def inside_s2(inner, gcx, gcy, r):
        sy = draw_snow_floor(inner, gcx, gcy, r, snow_top_off=7)
        draw_mini_pine(inner, gcx - 10, sy + 1, h=11)
        draw_mini_pine(inner, gcx + 10, sy + 1, h=10)
        draw_nordic_cabin(inner, gcx, sy + 1, hw=5, wall_h=6)
    draw_crystal_dome(s2, CX, top2 - 17, 22, inside_s2)

    # =========================================================================
    # ③ S3 · 圣诞小镇雪球（带复古黄铜发条钥匙 + R=28 水晶球 + 双小屋+圣诞松树）
    # =========================================================================
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top3 = draw_pedestal(s3, rx_top=24, rx_bot=30, h=14, has_key=True, has_medallion=True)
    def inside_s3(inner, gcx, gcy, r):
        sy = draw_snow_floor(inner, gcx, gcy, r, snow_top_off=8)
        draw_mini_pine(inner, gcx - 15, sy + 1, h=12)
        draw_nordic_cabin(inner, gcx - 6, sy + 1, hw=5, wall_h=6)
        draw_nordic_cabin(inner, gcx + 9, sy + 2, hw=4, wall_h=5)
        draw_mini_pine(inner, gcx + 1, sy + 2, h=15, ornaments=True)
    draw_crystal_dome(s3, CX, top3 - 22, 28, inside_s3)

    # =========================================================================
    # ④ S4 · 北欧童话八音盒雪球（华丽酒红金边发条底座 + R=35 巨型雪球 + 尖顶教堂/双暖灯木屋/圣诞大松树/小雪人！）
    # =========================================================================
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top4 = draw_pedestal(s4, rx_top=30, rx_bot=38, h=17, has_key=True, has_medallion=True)
    # 底座四周散落的迷你圣诞礼盒与冬青浆果
    for gx, gy, box_c in ((-35, CY + 5, ROOF_R), (-30, CY + 7, PINE_L), (31, CY + 6, ROOF_R)):
        for dy in range(-2, 2):
            for dx in range(-2, 3):
                c = GOLD_H if (dx == 0 or dy == 0) else box_c
                put(s4, CX + gx + dx, gy + dy, c)
    def inside_s4(inner, gcx, gcy, r):
        sy = draw_snow_floor(inner, gcx, gcy, r, snow_top_off=10)
        # 背景尖顶北欧圣诞教堂（温暖金窗 + 金星尖顶）
        draw_nordic_cabin(inner, gcx, sy, hw=6, wall_h=9, spire=True)
        # 左右错落的暖灯红顶北欧小屋
        draw_nordic_cabin(inner, gcx - 16, sy + 2, hw=5, wall_h=6)
        draw_nordic_cabin(inner, gcx + 16, sy + 2, hw=5, wall_h=6)
        # 璀璨圣诞大松树 + 远景小雪松 + 可爱红围巾小雪人！
        draw_mini_pine(inner, gcx - 8, sy + 3, h=16, ornaments=True)
        draw_mini_pine(inner, gcx + 23, sy + 2, h=11)
        draw_snowman(inner, gcx + 8, sy + 4)
    draw_crystal_dome(s4, CX, top4 - 28, 35, inside_s4)

    base_url = "/assets/landmarks/ice/nordic-snowglobe-village"
    return save_landmark(
        pub / "ice/nordic-snowglobe-village",
        [s1, s2, s3, s4],
        {
            "id": "nordic-snowglobe-village",
            "name": "北欧冬日飘雪水晶球",
            "subtitle": "雪松水晶球 → 暖灯木屋雪球 → 圣诞小镇雪球 → 北欧童话八音盒雪球",
            "theme": "ice",
            "medium": "ice",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.25,
            "groundShadow": "soft",
            "stages": [
                {
                    "stage": 1,
                    "label": "雪松水晶球",
                    "minRichness": 0.0,
                    "src": f"{base_url}/stage_1.png",
                    "animFx": [{"type": "snowglobe_glitter", "dx": 0, "dy": -22, "r": 15, "count": 10, "color": "#f4fbff"}],
                },
                {
                    "stage": 2,
                    "label": "暖灯木屋雪球",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "glows": [{"dx": 0, "dy": -24, "color": "#ffe28a"}],
                    "animFx": [{"type": "snowglobe_glitter", "dx": 0, "dy": -29, "r": 21, "count": 16, "color": "#f4fbff"}],
                },
                {
                    "stage": 3,
                    "label": "圣诞小镇雪球",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [{"dx": -6, "dy": -30, "color": "#ffe28a"}, {"dx": 9, "dy": -29, "color": "#ffe28a"}],
                    "animFx": [{"type": "snowglobe_glitter", "dx": 0, "dy": -36, "r": 27, "count": 22, "color": "#ffffff"}],
                },
                {
                    "stage": 4,
                    "label": "北欧童话雪球",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": 0, "dy": -44, "color": "#ffe28a"},
                        {"dx": -16, "dy": -35, "color": "#ffd972"},
                        {"dx": 16, "dy": -35, "color": "#ffd972"},
                    ],
                    "animFx": [
                        {"type": "snowglobe_glitter", "dx": 0, "dy": -45, "r": 34, "count": 32, "color": "#ffffff"},
                    ],
                },
            ],
        },
    )


def build_fantasy_biomes(pub: Path) -> list[dict]:
    return [
        # lava (5)
        craft_obsidian_forge(pub),
        craft_volcano_caldera_shrine(pub),
        craft_crystal_magma_spire(pub),
        craft_magma_bridge_gate(pub),
        craft_volcanic_fossil_bed(pub),
        # swamp (4)
        craft_giant_glow_mushroom(pub),
        craft_witch_cauldron_hut(pub),
        craft_tentacle_bog_pit(pub),
        craft_spore_lantern_bridge(pub),
        # ice (5)
        craft_aurora_ice_palace(pub),
        craft_walrus_igloo_camp(pub),
        craft_snowy_pine_village(pub),
        craft_glacier_ice_arch(pub),
        craft_nordic_snowglobe_village(pub),
        # starlight (4)
        craft_starlight_astrolabe(pub),
        craft_crescent_moon_cradle(pub),
        craft_floating_star_citadel(pub),
        craft_crescent_star_anchor(pub),
    ]
