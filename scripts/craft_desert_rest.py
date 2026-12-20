"""
灵屿 · 沙漠地貌（sand）剩余 9 套奇观精绘模块（v2 · 逐条响应全部美术审图反馈！）
- 08. 沙海领航灯塔（已过关保留）
- 09. 风蚀红石巨拱（重做：厚重连贯一体红岩巨拱，绝不断裂！）
- 10. 沙漠马戏大帐篷（重做：标志性红白金顶马戏团大圆顶主帐+彩旗灯串）
- 11. 黄金狮身人面像（替换掉违和的冰湖盐湖！100% 纯正沙漠奇观）
- 12. 引水拱桥渡槽（已过关保留）
- 13. 沙原大风车谷仓（重做：清晰绿苗围圃→石磨房→巨翼大风车→丰收草垛庄园）
- 14. 龙蝇岩浆骨池（重做：去掉违和房子！纯《饥荒》沸腾岩浆+巨兽白骨骷髅+熔岩龙卵）
- 15. 远古巨兽头骨化石（重做：一眼可辨的巨大双角头骨+眼窝+脊骨+琥珀晶光）
- 16. 拱形玻璃温室大棚（重做：清晰维多利亚拱形白框大棚+透亮玻璃+内部郁郁葱葱绿树）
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
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_soft_root,
    draw_sparkle,
    hash2,
    put,
    save_landmark,
)

SAND_TOP = (PAL["sand_p"], PAL["sand_h"])
SAND_L = (PAL["sand_h"], PAL["sand_l"])
SAND_R = (PAL["sand_m"], PAL["sand_d"])
IVORY_TOP = (PAL["ivory_h"], PAL["ivory_m"])
IVORY_L = (PAL["ivory_m"], PAL["ivory_d"])
IVORY_R = (PAL["ivory_d"], PAL["sand_m"])
WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
GOLD_TOP = (PAL["gold_h"], PAL["gold_l"])
GOLD_L = (PAL["gold_l"], PAL["gold_m"])
GOLD_R = (PAL["gold_m"], PAL["gold_d"])
OBS_TOP = (PAL["obs_h"], PAL["obs_l"])
OBS_L = (PAL["obs_l"], PAL["obs_m"])
OBS_R = (PAL["obs_m"], PAL["obs_d"])
LEAF5 = (PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"], PAL["leaf_p"])
WATER4 = (PAL["water_d"], PAL["water_m"], PAL["water_l"], PAL["water_h"])
GLASS4 = (PAL["water_m"], PAL["water_l"], PAL["water_h"], PAL["water_p"])
GOLD4 = (PAL["gold_d"], PAL["gold_m"], PAL["gold_l"], PAL["gold_h"])
LAVA4 = (PAL["lava_d"], PAL["lava_m"], PAL["lava_l"], PAL["lava_h"])


def draw_tent(img: Image.Image, cx: int, cy: int, rx: int = 6, h: int = 7, teal: bool = False) -> None:
    draw_soft_root(img, cx, cy + 1, rx + 1, max(2, rx // 2), PAL["sand_m"], PAL["sand_l"])
    for dy in range(h):
        t = dy / max(1, h - 1)
        span = max(1, int(round(rx * (1 - t * 0.85))))
        for dx in range(-span, span + 1):
            stripe = ((dx + span) // 2) % 2 == 0
            if teal:
                c = (PAL["water_h"] if dx < 0 else PAL["water_m"]) if stripe else (PAL["ivory_h"] if dx < 0 else PAL["ivory_d"])
            else:
                c = (PAL["cloth_h"] if dx < 0 else PAL["cloth_m"]) if stripe else (PAL["ivory_h"] if dx < 0 else PAL["ivory_d"])
            put(img, cx + dx, cy - dy, c)
    for dy in range(min(4, h - 2)):
        put(img, cx, cy - dy, PAL["shad_d"])
        put(img, cx + 1, cy - dy, PAL["shad_d"])
    put(img, cx, cy - h, PAL["gold_l"])


def draw_palm(img: Image.Image, cx: int, by: int, lean: int = -1, height: int = 15) -> None:
    tx, ty = cx, by
    for i in range(height):
        t = i / max(1, height)
        tx = cx + int(round(lean * t * t * 6))
        ty = by - i
        put(img, tx, ty, PAL["sand_d"] if i % 2 == 0 else PAL["shad"])
        put(img, tx - 1, ty, PAL["sand_m"])
    for fx, fy in [(-8, -2), (-6, 2), (-4, -5), (0, -6), (4, -5), (8, -2), (6, 2), (4, 4), (-4, 4)]:
        steps = max(abs(fx), abs(fy))
        for s in range(1, steps + 1):
            u = s / steps
            px = tx + int(round(fx * u))
            py = ty + int(round(fy * u + u * u * 2.0))
            put(img, px, py, PAL["leaf_h"] if fy < 0 else (PAL["leaf_l"] if u < 0.72 else PAL["leaf_d"]))


def craft_dune_lighthouse(pub: Path) -> dict:
    """08. 沙海领航灯塔（已过关保留）"""
    W, H = 104, 124
    CX, CY = 52, 98

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s1, CX, CY, 13, 6, PAL["sand_m"], PAL["sand_l"])
    draw_iso_box(s1, CX, CY, 10, 5, 6, SAND_TOP, SAND_L, SAND_R, PAL["shad"], 11)
    draw_brazier(s1, CX, CY - 7, lit=True)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s2, CX, CY, 16, 8, PAL["sand_m"], PAL["sand_l"])
    draw_iso_box(s2, CX, CY, 13, 6, 8, SAND_TOP, SAND_L, SAND_R, PAL["shad"], 11)
    draw_iso_box(s2, CX, CY - 8, 8, 4, 18, SAND_TOP, SAND_L, SAND_R, PAL["shad"], 12)
    draw_iso_box(s2, CX, CY - 26, 10, 5, 3, IVORY_TOP, IVORY_L, IVORY_R, PAL["sand_d"], 13)
    draw_brazier(s2, CX, CY - 30, lit=True)
    draw_banner(s2, CX + 6, CY - 28, 7, 3)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s3, CX, CY, 20, 10, PAL["sand_m"], PAL["sand_l"])
    draw_iso_box(s3, CX, CY, 16, 8, 9, SAND_TOP, SAND_L, SAND_R, PAL["shad"], 11)
    draw_iso_box(s3, CX, CY - 9, 10, 5, 22, IVORY_TOP, IVORY_L, IVORY_R, PAL["sand_d"], 14)
    draw_iso_box(s3, CX, CY - 31, 8, 4, 15, SAND_TOP, SAND_L, SAND_R, PAL["shad"], 15)
    draw_iso_box(s3, CX, CY - 46, 10, 5, 2, GOLD_TOP, GOLD_L, GOLD_R, PAL["gold_d"], 16)
    draw_iso_box(s3, CX, CY - 48, 6, 3, 9, GOLD_TOP, GOLD_L, GOLD_R, PAL["gold_d"], 17)
    draw_dome(s3, CX, CY - 59, 7, 5, WATER4, rim=PAL["gold_l"], finial=PAL["gold_h"])
    draw_tent(s3, CX - 19, CY + 4, 5, 6, teal=True)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s4, CX, CY, 25, 12, PAL["sand_m"], PAL["sand_l"])
    draw_iso_box(s4, CX, CY, 18, 9, 10, SAND_TOP, SAND_L, SAND_R, PAL["shad"], 11)
    draw_iso_box(s4, CX, CY - 10, 12, 6, 26, IVORY_TOP, IVORY_L, IVORY_R, PAL["sand_d"], 14)
    draw_iso_box(s4, CX, CY - 36, 9, 4, 22, SAND_TOP, SAND_L, SAND_R, PAL["shad"], 15)
    draw_iso_box(s4, CX, CY - 58, 12, 6, 2, GOLD_TOP, GOLD_L, GOLD_R, PAL["gold_d"], 16)
    draw_iso_box(s4, CX, CY - 60, 7, 3, 11, GOLD_TOP, GOLD_L, GOLD_R, PAL["gold_d"], 17)
    draw_dome(s4, CX, CY - 73, 8, 6, WATER4, rim=PAL["gold_h"], finial=PAL["gold_h"])
    draw_iso_box(s4, CX - 20, CY + 2, 6, 3, 12, IVORY_TOP, IVORY_L, IVORY_R, PAL["sand_d"], 18)
    draw_brazier(s4, CX - 20, CY - 11, lit=True)
    draw_iso_box(s4, CX + 20, CY + 2, 6, 3, 12, IVORY_TOP, IVORY_L, IVORY_R, PAL["sand_d"], 19)
    draw_brazier(s4, CX + 20, CY - 11, lit=True)
    draw_tent(s4, CX - 27, CY + 8, 5, 6, teal=False)
    draw_palm(s4, CX + 28, CY + 6, 1, 14)
    draw_sparkle(s4, CX, CY - 84, PAL["gold_h"], PAL["water_p"])

    base_url = "/assets/landmarks/desert/dune-lighthouse"
    return save_landmark(
        pub / "desert/dune-lighthouse",
        [s1, s2, s3, s4],
        {
            "id": "dune-lighthouse",
            "name": "沙海领航灯塔",
            "subtitle": "石堆烽火 → 砂岩瞭望塔 → 琥珀灯塔 → 双环星塔",
            "theme": "desert",
            "medium": "sand",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.23,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "石堆烽火", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "砂岩瞭望塔", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "glows": [{"dx": 0, "dy": -32, "color": "#efc247"}]},
                {"stage": 3, "label": "琥珀灯塔", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -52, "color": "#fff0a0", "isBeacon": True}]},
                {
                    "stage": 4,
                    "label": "沙海烽燧塔",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -66, "color": "#fff0a0", "isBeacon": True}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 0, "dy": -78, "seed": 4},
                        {"type": "drifting_clouds", "dx": 0, "dy": -58, "span": 42, "count": 3},
                    ],
                },
            ],
        },
    )


def craft_redrock_arch(pub: Path) -> dict:
    """09. 风蚀红石巨拱（v4 重做：非对称自然风蚀不规则岩拱！左峰高耸险峻、右柱风化纤细、孔洞歪斜自然、岩脊崎岖不平！）"""
    W, H = 148, 128
    CX, CY = 74, 98

    def draw_iso_redrock_arch(img: Image.Image, span: int, arch_h: int, depth_d: int, hole_r: int, hole_h: int, seed: int) -> None:
        for d in range(depth_d, -1, -1):
            off_x = -d
            off_y = -int(round(d * 0.48))
            is_front = d == 0
            is_back = d == depth_d
            for s in range(-span, span + 1):
                px_base = CX + s + off_x
                py_base = CY - int(round(s * 0.34)) + off_y
                u = s / max(1, span)
                # 强烈非对称自然风蚀轮廓：左侧山脊高耸崎岖，右侧斜坡自然倾落，边缘带锯齿风蚀缺口
                asym = -u * (arch_h * 0.18) + math.sin(u * 5.2 + seed) * 3.8 + math.cos(u * 11.0 + d * 0.4) * 1.9
                edge_drop = (u * u) * (arch_h * (0.18 if u < 0 else 0.34))
                top_h = max(4, int(round(arch_h + asym - edge_drop)))
                # 底部宽度也随风蚀凹凸不平
                base_cut = int(round(max(0.0, math.sin(u * 7.0 + seed) * 2.0))) if abs(u) > 0.72 else 0
                for y_off in range(base_cut, top_h + 1):
                    if hole_r > 0 and y_off < hole_h + 4:
                        # 歪斜不规则风蚀穿洞（中心偏右、上方呈不规则浪形）
                        hs = (s - hole_r * 0.14) / max(1, hole_r * (1.05 if s > 0 else 0.88))
                        hy = (y_off - math.sin(s * 0.28 + seed) * 2.2) / max(1, hole_h)
                        if hs * hs + hy * hy < 1.0:
                            continue
                    strata = ((y_off + int(math.sin(s * 0.15) * 2)) // 3) % 2
                    if y_off >= top_h - 1:
                        c = PAL["rock_h"] if (d > depth_d // 2 or strata == 0) else PAL["rock_l"]
                    elif is_front:
                        c = PAL["rock_l"] if (s < 0 and strata == 0) else (PAL["rock_m"] if hash2(s, y_off, seed) > 0.3 else PAL["rock_d"])
                    elif is_back:
                        c = PAL["shad_d"]
                    else:
                        c = PAL["rock_d"] if y_off > hole_h * 0.55 else PAL["shad"]
                    put(img, px_base, py_base - y_off, c)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_redrock_arch(s1, span=14, arch_h=18, depth_d=7, hole_r=0, hole_h=0, seed=21)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_redrock_arch(s2, span=23, arch_h=26, depth_d=9, hole_r=9, hole_h=14, seed=22)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_redrock_arch(s3, span=33, arch_h=38, depth_d=12, hole_r=15, hole_h=22, seed=23)
    draw_brazier(s3, CX - 4, CY + 6, lit=True)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_redrock_arch(s4, span=39, arch_h=44, depth_d=14, hole_r=18, hole_h=25, seed=24)
    for s in (-9, -3, 3, 9, 15):
        top_hole_y = CY - int(round(s * 0.34)) - int(round(24 * math.sqrt(max(0.0, 1 - ((s - 2.5) / 18.0) ** 2))))
        for dy in range(4):
            put(s4, CX + s, top_hole_y + dy, PAL["shad"])
        put(s4, CX + s, top_hole_y + 4, PAL["gold_h"])
        put(s4, CX + s, top_hole_y + 5, PAL["cloth_h"])
    draw_banner(s4, CX - 24, CY - 44, 10, 4)
    draw_banner(s4, CX + 12, CY - 42, 9, 4, (PAL["water_h"], PAL["water_m"], PAL["water_d"]))
    draw_tent(s4, CX - 28, CY + 14, 6, 7, teal=False)
    draw_brazier(s4, CX - 4, CY + 7, lit=True)
    draw_palm(s4, CX + 38, CY - 2, 1, 16)

    base_url = "/assets/landmarks/desert/redrock-arch"
    return save_landmark(
        pub / "desert/redrock-arch",
        [s1, s2, s3, s4],
        {
            "id": "redrock-arch",
            "name": "风蚀红石巨拱",
            "subtitle": "风蚀红岩峰 → 穿孔红石拱 → 宏伟红石巨拱 → 悬崖风铃商道",
            "theme": "desert",
            "medium": "sand",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.26,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "红岩风蚀峰", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "穿孔红石拱", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "宏伟红石拱", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": 0, "color": "#efc247"}]},
                {
                    "stage": 4,
                    "label": "风铃商道",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": -6, "dy": -22, "color": "#fff0a0"}, {"dx": 6, "dy": -22, "color": "#fff0a0"}, {"dx": 4, "dy": 4, "color": "#efc247"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -20, "rx": 28, "ry": 14, "count": 8, "color": "#ffdf80"}],
                },
            ],
        },
    )


def craft_caravan_bazaar(pub: Path) -> dict:
    """10. 沙漠马戏大帐篷（v2 重做：告别乱七八糟小棚，聚焦标志性红白金顶马戏团大帐篷！）"""
    W, H = 112, 114
    CX, CY = 56, 86

    def draw_circus_bigtop(img: Image.Image, cx: int, cy: int, rx: int, wall_h: int, roof_h: int, lights: bool = False) -> None:
        # 圆形大帐墙面（红白清晰宽条纹，檐口与顶盖按同一椭圆弧严丝合缝咬合！）
        for dy in range(wall_h + 2):
            for dx in range(-rx, rx + 1):
                ry_arc = int(round(math.sqrt(max(0.0, 1 - (dx / max(1, rx)) ** 2)) * (rx * 0.32)))
                stripe = ((dx + rx) // max(3, rx // 4)) % 2 == 0
                c = (PAL["cloth_h"] if dx < 0 else PAL["cloth_m"]) if stripe else (PAL["ivory_h"] if dx < 0 else PAL["ivory_d"])
                put(img, cx + dx, cy + ry_arc - dy, c)
        # 大拱形入口门帘（金边+深暗内堂+暖光）
        door_w = max(4, rx // 4)
        for dy in range(wall_h - 1):
            for dx in range(-door_w, door_w + 1):
                c = PAL["gold_h"] if (abs(dx) == door_w or dy == wall_h - 2) else (PAL["gold_l"] if dy < 3 and abs(dx) <= 1 else PAL["shad_d"])
                put(img, cx + dx, cy + int(rx * 0.32) - dy, c)
        # 经典凹弧尖顶马戏大圆顶（干净顺滑的垂直放射红白宽条纹，彻底去掉杂乱斜格花纹！）
        roof_top_y = cy - wall_h - roof_h
        for dy in range(roof_h + 1):
            t = dy / max(1, roof_h)
            span = max(1, int(round((rx + 2) * ((1 - t) ** 1.22))))
            for dx in range(-span, span + 1):
                arc_drop = int(round(math.sqrt(max(0.0, 1 - (dx / max(1, span)) ** 2)) * (span * 0.32) * (1 - t)))
                # 按归一化角度分成干净利落的 6 片红白扇面，绝不产生噪点花纹
                sector = int(math.floor(((dx / max(1.0, span)) + 1.0) * 3.0))
                stripe = sector % 2 == 0
                c = (PAL["cloth_h"] if dx < 0 else PAL["cloth_m"]) if stripe else (PAL["ivory_h"] if dx < 0 else PAL["ivory_d"])
                if dy <= 1:
                    c = PAL["gold_h"] if (dx % 3 == 0) else PAL["gold_m"]
                put(img, cx + dx, cy - wall_h + arc_drop - dy, c)
        # 屋顶金杆与飘动长彩旗
        for dy in range(7):
            put(img, cx, roof_top_y - dy, PAL["gold_h"])
        draw_banner(img, cx + 1, roof_top_y - 6, 11, 4, (PAL["gold_h"], PAL["cloth_h"], PAL["cloth_d"]))
        if lights:
            for dx in range(-rx + 2, rx - 1, 5):
                ry_arc = int(round(math.sqrt(max(0.0, 1 - (dx / max(1, rx)) ** 2)) * (rx * 0.32)))
                put(img, cx + dx, cy - wall_h + ry_arc + 1, PAL["gold_h"])

    # ① 孤立小彩棚
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_tent(s1, CX, CY, 8, 9, teal=False)
    draw_brazier(s1, CX - 10, CY + 4, lit=True)

    # ② 中型马戏帐篷
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_circus_bigtop(s2, CX, CY, rx=16, wall_h=8, roof_h=15, lights=False)

    # ③ 沙漠大马戏团主帐
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_circus_bigtop(s3, CX, CY, rx=25, wall_h=11, roof_h=22, lights=True)
    draw_brazier(s3, CX - 18, CY + 11, lit=True)
    draw_brazier(s3, CX + 18, CY + 11, lit=True)

    # ④ 璀璨星夜大马戏团（超大双翼马戏主帐 + 左右对称小彩棚 + 满圈霓虹灯串 + 入口大旗）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_tent(s4, CX - 30, CY + 3, 8, 10, teal=True)
    draw_tent(s4, CX + 30, CY + 3, 8, 10, teal=True)
    draw_circus_bigtop(s4, CX, CY, rx=29, wall_h=13, roof_h=26, lights=True)
    draw_brazier(s4, CX - 20, CY + 13, lit=True)
    draw_brazier(s4, CX + 20, CY + 13, lit=True)
    draw_sparkle(s4, CX, CY - 49, PAL["gold_h"], PAL["cloth_h"])

    base_url = "/assets/landmarks/desert/caravan-bazaar"
    return save_landmark(
        pub / "desert/caravan-bazaar",
        [s1, s2, s3, s4],
        {
            "id": "caravan-bazaar",
            "name": "沙漠马戏大帐篷",
            "subtitle": "孤立小彩棚 → 中型马戏帐 → 沙漠大马戏团 → 星夜璀璨马戏城",
            "theme": "desert",
            "medium": "sand",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.26,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "孤立彩棚", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "中型马戏帐", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "马戏团主帐", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -8, "color": "#fff0a0"}]},
                {
                    "stage": 4,
                    "label": "星夜马戏城",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -46, "color": "#fff0a0"}, {"dx": -20, "dy": 9, "color": "#efc247"}, {"dx": 20, "dy": 9, "color": "#efc247"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -16, "rx": 34, "ry": 18, "count": 10, "color": "#ffdf80"}],
                },
            ],
        },
    )


def craft_golden_sphinx(pub: Path) -> dict:
    """11. 黄金狮身人面像（v3 彻底重构：真正朝向前右方的 2.5D 3/4 侧面立体卧狮像！头巾自然垂落双肩，绝不再是悬浮在方块上的正面套壳！）"""
    W, H = 136, 118
    CX, CY = 68, 88

    def draw_iso_paw(img: Image.Image, x0: int, y0: int, length: int, h: int = 5) -> None:
        for i in range(length):
            px = x0 + i
            py = y0 + int(round(i * 0.48))
            paw_h = h + (1 if i > length - 4 else 0)
            for dy in range(paw_h):
                for w in range(-2, 3):
                    if dy == paw_h - 1:
                        c = PAL["sand_p"] if w <= 0 else PAL["sand_h"]
                    elif w < 0:
                        c = PAL["sand_l"]
                    else:
                        c = PAL["sand_d"] if dy > 0 else PAL["shad"]
                    put(img, px + w, py - dy, c)

    def draw_3q_sphinx_head(img: Image.Image, hx: int, hy: int, scale: float = 1.0, pharaoh: bool = False) -> None:
        sh_w = int(round(9 * scale))
        for dy in range(int(round(6 * scale))):
            for dx in range(-sh_w, sh_w):
                c = PAL["sand_l"] if dx < 0 else PAL["sand_d"]
                put(img, hx + dx, hy + 2 - dy, c)
        rh = int(round(16 * scale))
        for dy in range(rh):
            t = dy / max(1, rh - 1)
            x_l = -int(round((11 - 4.5 * t) * scale))
            x_r = int(round((7 - 2.0 * t) * scale))
            stripe = (dy % 2 == 0)
            for dx in range(x_l, x_r + 1):
                if pharaoh and stripe:
                    c = PAL["water_m"] if dx < 0 else PAL["water_d"]
                elif pharaoh:
                    c = PAL["gold_h"] if dx < 0 else PAL["gold_m"]
                else:
                    c = PAL["sand_p"] if (dx < -2 and not stripe) else (PAL["sand_l"] if dx <= 1 else PAL["shad"])
                put(img, hx + dx, hy - dy, c)
        fy_bot = hy - int(round(2 * scale))
        fy_top = hy - int(round(11 * scale))
        for y in range(fy_top, fy_bot + 1):
            t = (y - fy_top) / max(1, fy_bot - fy_top)
            nose_bump = 2 if (0.38 <= t <= 0.62) else (1 if t < 0.38 else 0)
            for dx in range(-2, int(round(5 * scale)) + nose_bump):
                c = PAL["sand_p"] if dx < 2 else (PAL["sand_h"] if dx < 4 else PAL["sand_m"])
                put(img, hx + dx, y, c)
        ey = fy_top + int(round(3 * scale))
        put(img, hx, ey, PAL["shad_d"])
        put(img, hx + 1, ey, PAL["shad_d"])
        put(img, hx + 4, ey, PAL["shad_d"])
        put(img, hx + 2, fy_top - 1, PAL["gold_h"])
        put(img, hx + 2, fy_top - 2, PAL["gold_l"])
        for dy in range(1, int(round(4 * scale))):
            put(img, hx + 2, fy_bot + dy, PAL["water_d"] if pharaoh else PAL["shad"])

    def draw_sphinx_body(img: Image.Image, full: bool = True, pharaoh: bool = False) -> None:
        # 真正的猫科伏卧狮身形态：圆润饱满的猫屁股后腿、收束的弧形腰背、宽阔雄狮胸膛、双前爪伸展、优雅卷曲的长猫尾！
        draw_soft_root(img, CX, CY + 5, 36 if full else 24, 15 if full else 10, PAL["sand_m"], PAL["sand_l"])
        if full:
            # 1. 圆润后臀/猫屁股 + 蜷曲后大腿（彻底告别长方体方块！）
            draw_dome(img, CX - 22, CY + 2, 13, 13, (PAL["shad"], PAL["sand_d"], PAL["sand_l"], PAL["sand_p"]))
            draw_dome(img, CX - 16, CY + 6, 10, 7, (PAL["shad"], PAL["sand_d"], PAL["sand_m"], PAL["sand_h"]))
            # 2. 柔顺下凹的猫腰背（沿斜轴连贯到前胸）
            for s in range(-18, 6):
                t = (s + 18) / 24.0
                # 腰背弧线：后臀高 → 腰部微凹 → 雄狮肩背隆起
                spine_h = int(round(12 + math.sin(t * math.pi * 1.4) * 2.5 + t * 5))
                by_s = CY + int(round(s * 0.35)) + 3
                for dy in range(spine_h):
                    c = PAL["sand_p"] if dy >= spine_h - 2 else (PAL["sand_h"] if dy > spine_h * 0.55 else (PAL["sand_m"] if dy > 3 else PAL["sand_d"]))
                    put(img, CX + s, by_s - dy, c)
                    put(img, CX + s, by_s - dy + 1, PAL["sand_d"] if dy < 4 else c)
            # 3. 饱满挺拔的雄狮前胸
            draw_dome(img, CX + 3, CY + 5, 11, 15, (PAL["shad"], PAL["sand_d"], PAL["sand_h"], PAL["sand_p"]))
            # 4. 优雅卷曲绕过右臀的长狮尾（末端带毛簇）
            for i in range(20):
                u = i / 19.0
                tx = CX - 32 + int(round(math.sin(u * math.pi * 1.35) * 10 + u * 8))
                ty = CY + 2 - int(round(math.sin(u * math.pi) * 9)) + int(round(u * 4))
                put(img, tx, ty, PAL["sand_p"] if i > 14 else PAL["sand_h"])
                put(img, tx, ty + 1, PAL["sand_d"])
            draw_dome(img, CX - 22, CY + 6, 3, 2, (PAL["sand_d"], PAL["sand_m"], PAL["gold_m"], PAL["gold_h"]))
            # 5. 双条修长向前伸出的雄狮前臂与圆润大猫爪（手）
            draw_iso_paw(img, CX + 7, CY + 4, length=20, h=5)
            draw_iso_paw(img, CX - 2, CY + 10, length=20, h=5)
            # 爪尖清晰分趾高光
            for px, py in ((CX + 26, CY + 13), (CX + 17, CY + 19)):
                put(img, px, py, PAL["sand_p"])
                put(img, px + 1, py + 1, PAL["shad"])
            # 两爪间的黄金圣碑
            draw_iso_box(img, CX + 12, CY + 12, 3, 2, 8, GOLD_TOP, GOLD_L, GOLD_R, PAL["gold_d"], 86)
            # 6. 3/4 侧脸法老狮身人面头（无缝衔接胸颈）
            draw_3q_sphinx_head(img, CX + 3, CY - 13, scale=1.22, pharaoh=pharaoh)
        else:
            draw_dome(img, CX - 10, CY + 2, 11, 10, (PAL["shad"], PAL["sand_d"], PAL["sand_l"], PAL["sand_p"]))
            draw_dome(img, CX + 1, CY + 3, 9, 11, (PAL["shad"], PAL["sand_d"], PAL["sand_h"], PAL["sand_p"]))
            draw_iso_paw(img, CX + 4, CY + 4, length=14, h=4)
            draw_3q_sphinx_head(img, CX + 1, CY - 9, scale=1.0, pharaoh=False)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s1, CX, CY + 2, 14, 6, PAL["sand_m"], PAL["sand_l"])
    draw_3q_sphinx_head(s1, CX, CY, scale=0.9, pharaoh=False)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sphinx_body(s2, full=False, pharaoh=False)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sphinx_body(s3, full=True, pharaoh=False)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sphinx_body(s4, full=True, pharaoh=True)
    draw_brazier(s4, CX + 26, CY + 13, lit=True)
    draw_brazier(s4, CX + 15, CY + 20, lit=True)
    draw_palm(s4, CX - 36, CY + 2, -1, 14)

    base_url = "/assets/landmarks/desert/starlight-saltflat"
    return save_landmark(
        pub / "desert/starlight-saltflat",
        [s1, s2, s3, s4],
        {
            "id": "starlight-saltflat",
            "name": "黄金狮身人面像",
            "subtitle": "沙埋侧首 → 半出土卧狮 → 砂岩狮身人面像 → 蓝金法老圣像",
            "theme": "desert",
            "medium": "sand",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.28,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "沙埋侧首", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "半出土卧狮", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "狮身人面像", "minRichness": 0.58, "src": f"{base_url}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "蓝金法老像",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 26, "dy": 9, "color": "#efc247"}, {"dx": 15, "dy": 16, "color": "#efc247"}],
                    "animFx": [{"type": "drifting_clouds", "dx": 0, "dy": -42, "span": 44, "count": 2}],
                },
            ],
        },
    )


def craft_desert_aqueduct(pub: Path) -> dict:
    """12. 引水拱桥渡槽（用户明确好评，原样保留！）"""
    W, H = 112, 112
    CX, CY = 56, 84

    def draw_bridge_pier(img: Image.Image, px: int, py: int, h: int) -> None:
        draw_iso_box(img, px, py, 5, 3, h, SAND_TOP, SAND_L, SAND_R, PAL["shad"], px)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_bridge_pier(s1, CX - 10, CY + 4, 14)
    draw_bridge_pier(s1, CX + 10, CY - 4, 14)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_bridge_pier(s2, CX - 14, CY + 6, 18)
    draw_bridge_pier(s2, CX + 14, CY - 6, 18)
    for s in range(-16, 17):
        bx = CX + s
        by = CY - int(round(s * 0.42)) - 18
        for dy in range(5):
            put(s2, bx, by + dy, PAL["water_h"] if dy == 0 else (PAL["sand_h"] if dy < 3 else PAL["sand_d"]))

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for i in (-24, -8, 8, 24):
        draw_bridge_pier(s3, CX + i, CY - int(round(i * 0.42)), 24)
    for s in range(-30, 31):
        bx = CX + s
        by = CY - int(round(s * 0.42)) - 24
        for dy in range(6):
            if dy <= 1:
                c = PAL["water_p"] if (s + dy) % 4 == 0 else PAL["water_l"]
            elif dy == 2:
                c = PAL["sand_p"]
            elif dy < 5:
                c = PAL["sand_h"] if s % 3 != 0 else PAL["sand_l"]
            else:
                c = PAL["shad"]
            put(s3, bx, by + dy, c)

    s4 = s3.copy()
    draw_pool(s4, CX + 2, CY + 7, 18, 8, WATER4, PAL["leaf_l"], PAL["sand_m"])
    for dx in (-2, -1, 0, 1, 2):
        for dy in range(28):
            c = PAL["water_p"] if (dy + dx) % 4 == 0 else (PAL["water_h"] if dx <= 0 else PAL["water_l"])
            put(s4, CX + dx, CY - 22 + dy, c)
    draw_palm(s4, CX - 18, CY + 13, -1, 14)
    draw_palm(s4, CX + 22, CY + 9, 1, 13)
    draw_brazier(s4, CX - 24, CY - 15, lit=True)
    draw_brazier(s4, CX + 24, CY - 35, lit=True)

    base_url = "/assets/landmarks/desert/desert-aqueduct"
    return save_landmark(
        pub / "desert/desert-aqueduct",
        [s1, s2, s3, s4],
        {
            "id": "desert-aqueduct",
            "name": "引水拱桥渡槽",
            "subtitle": "干涸石墩 → 单孔渡槽 → 三连拱桥 → 飞瀑空中水渠",
            "theme": "desert",
            "medium": "sand",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.26,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "干涸石墩", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "单孔渡槽", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "三连拱桥", "minRichness": 0.58, "src": f"{base_url}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "飞瀑空中渠",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": -24, "dy": -18, "color": "#efc247"}, {"dx": 24, "dy": -38, "color": "#efc247"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": 2, "rx": 22, "ry": 10, "count": 7, "color": "#c2e8fa"}],
                },
            ],
        },
    )


def craft_windcatcher_farm(pub: Path) -> dict:
    """13. 沙原大风车谷仓（v3 放大精修：更大更壮观的巨翼风车塔 + 大谷仓 + 成排草垛与棕榈绿洲！）"""
    W, H = 152, 148
    CX, CY = 76, 114

    def draw_big_windmill(img: Image.Image, mx: int, my: int, h: int, blade_r: int, angle_offset: float = 0.0) -> None:
        # 宏伟锥形圆石塔身
        for dy in range(h):
            t = dy / max(1, h - 1)
            hw = max(6, int(round(13 * (1 - t * 0.35))))
            for dx in range(-hw, hw + 1):
                c = PAL["ivory_h"] if dx < -hw // 3 else (PAL["ivory_m"] if dx <= hw // 3 else PAL["ivory_d"])
                if dy % 4 == 0 and (dx + dy) % 3 == 0:
                    c = PAL["sand_l"]
                put(img, mx + dx, my - dy, c)
        for dy in range(8):
            for dx in (-3, -2, -1, 0, 1, 2, 3):
                put(img, mx + dx, my - dy, PAL["wood_d"])
        put(img, mx, my - h // 2, PAL["gold_h"])
        put(img, mx, my - h // 2 - 1, PAL["snow"])
        draw_dome(img, mx, my - h, 10, 9, (PAL["cloth_d"], PAL["cloth_m"], PAL["cloth_h"], PAL["ivory_h"]), rim=PAL["wood_d"], finial=PAL["gold_h"])
        # 超大清晰十字布帆风车翼（原生旋转角）
        hx, hy = mx - 1, my - h + 4
        for ang in (35, 125, 215, 305):
            rad = math.radians(ang + angle_offset)
            nx, ny = -math.sin(rad), math.cos(rad)
            for s in range(2, blade_r + 1):
                px = hx + math.cos(rad) * s
                py = hy + math.sin(rad) * s
                put(img, int(round(px)), int(round(py)), PAL["wood_d"])
                if s >= 5:
                    for w_i in range(1, 7):
                        c = PAL["ivory_h"] if (s % 4 != 0 and w_i < 6) else PAL["sand_l"]
                        put(img, int(round(px + nx * w_i)), int(round(py + ny * w_i)), c)
        put(img, hx, hy, PAL["gold_h"])

    def draw_haystack(img: Image.Image, hx: int, hy: int, r: int = 7) -> None:
        draw_dome(img, hx, hy, r, r, GOLD4, rim=PAL["gold_d"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX, CY, 16, 7, (PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"]), PAL["sand_h"], PAL["shad"])
    for gx, gy in ((-8, -1), (0, -2), (7, 0), (-3, 2), (4, -2)):
        put(s1, CX + gx, CY + gy - 1, PAL["leaf_p"])
        put(s1, CX + gx, CY + gy - 2, PAL["gold_h"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s2, CX - 6, CY - 2, 12, 6, 14, IVORY_TOP, IVORY_L, IVORY_R, PAL["sand_d"], 41)
    draw_dome(s2, CX - 6, CY - 16, 12, 8, (PAL["cloth_d"], PAL["cloth_m"], PAL["cloth_h"], PAL["ivory_h"]))
    draw_haystack(s2, CX + 16, CY + 5, 6)
    draw_haystack(s2, CX + 26, CY + 7, 5)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_big_windmill(s3, CX - 8, CY - 2, h=34, blade_r=24)
    draw_haystack(s3, CX + 20, CY + 5, 7)
    draw_haystack(s3, CX + 31, CY + 8, 6)
    draw_pool(s3, CX - 28, CY + 9, 10, 5, WATER4, PAL["wood_l"], PAL["wood_d"])

    def _build_windcatcher_s4(frame_idx: int) -> Image.Image:
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_big_windmill(im, CX - 10, CY - 2, h=40, blade_r=28, angle_offset=frame_idx * 22.5)
        draw_iso_box(im, CX + 24, CY - 6, 12, 6, 14, IVORY_TOP, IVORY_L, IVORY_R, PAL["sand_d"], 45)
        draw_gable_roof(im, CX + 24, CY - 20, 15, 7, 9, PAL["cloth_h"], PAL["cloth_m"], PAL["ivory_h"])
        put(im, CX + 22, CY - 12, PAL["gold_h"])
        put(im, CX + 26, CY - 12, PAL["gold_h"])
        draw_haystack(im, CX + 18, CY + 10, 8)
        draw_haystack(im, CX + 32, CY + 12, 7)
        draw_haystack(im, CX - 14, CY + 14, 7)
        draw_pool(im, CX - 32, CY + 9, 11, 5, WATER4, PAL["wood_l"], PAL["wood_d"])
        draw_palm(im, CX - 42, CY + 2, -1, 18)
        draw_palm(im, CX + 44, CY - 2, 1, 17)
        return im

    wc_frames = [_build_windcatcher_s4(i) for i in range(4)]
    s4 = wc_frames[0]

    base_url = "/assets/landmarks/desert/windcatcher-farm"
    return save_landmark(
        pub / "desert/windcatcher-farm",
        [s1, s2, s3, s4],
        {
            "id": "windcatcher-farm",
            "name": "沙原大风车谷仓",
            "subtitle": "绿苗石圃 → 圆石磨坊 → 巨翼大风车 → 丰收风车庄园",
            "theme": "desert",
            "medium": "sand",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.26,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "绿苗石圃", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "圆石磨坊", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "巨翼大风车", "minRichness": 0.58, "src": f"{base_url}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "丰收庄园",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "frames": [f"{base_url}/stage_4_f{i}.png" for i in range(4)],
                    "fps": 4,
                    "glows": [{"dx": 19, "dy": -12, "color": "#fff0a0"}, {"dx": -4, "dy": -15, "color": "#fff0a0"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 20, "dy": -24, "seed": 2},
                        {"type": "drifting_clouds", "dx": 0, "dy": -48, "span": 44, "count": 3},
                    ],
                },
            ],
        },
        extra_frames={f"stage_4_f{i}.png": wc_frames[i] for i in range(4)},
    )


def craft_desert_hotspring(pub: Path) -> dict:
    """14. 龙蝇沸腾岩浆池（v5 冷却玄武岩火山口岛礁有机融合，告别扁圆池壁硬贴地皮！）"""
    W, H = 160, 140
    CX, CY = 80, 94

    def draw_skull(img: Image.Image, sx: int, sy: int, r: int = 5) -> None:
        draw_dome(img, sx, sy, r, r, (PAL["ivory_d"], PAL["ivory_m"], PAL["ivory_h"], PAL["snow"]))
        put(img, sx - 2, sy - 2, PAL["obs_d"])
        put(img, sx + 2, sy - 2, PAL["obs_d"])
        put(img, sx, sy, PAL["obs_d"])

    def draw_dragonfly_boss(img: Image.Image, dx: int, dy: int, scale: float = 1.0, facing: int = 1) -> None:
        """《饥荒》龙蝇造型：胖墩暗红黑鳞甲身躯+炽橙熔岩腹纹+双大亮绿复眼+弯曲龙角+半透明火翼"""
        rw = max(5, int(round(8 * scale)))
        rh = max(4, int(round(6 * scale)))
        # 展开的双扇火红透明虫翼
        for side in (-1, 1):
            for i in range(1, int(round(9 * scale))):
                wx = dx + side * (2 + i)
                wy = dy - rh - int(round(i * 0.45))
                put(img, wx, wy, PAL["lava_h"] if i % 2 == 0 else PAL["gold_h"])
                put(img, wx, wy + 1, PAL["lava_l"])
                put(img, wx, wy + 2, PAL["cloth_h"])
        # 胖墩熔岩节肢躯干
        for y in range(-rh, rh // 2 + 1):
            for x in range(-rw, rw + 1):
                if (x / rw) ** 2 + (y / rh) ** 2 <= 1.0:
                    stripe = (x + y) % 3 == 0
                    c = PAL["lava_l"] if stripe else (PAL["obs_l"] if y < 0 else PAL["lava_d"])
                    put(img, dx + x, dy + y, c)
        # 头部 + 弯曲小龙角 + 标志性超大荧光绿复眼
        hx = dx + facing * (rw - 1)
        hy = dy - 1
        put(img, hx, hy - 2, PAL["obs_d"])
        put(img, hx - facing, hy - 3, PAL["lava_h"])  # 龙角
        put(img, hx + facing, hy - 1, PAL["leaf_h"])  # 亮绿复眼
        put(img, hx + facing * 2, hy - 1, PAL["leaf_p"])
        put(img, hx + facing, hy, PAL["leaf_m"])

    def draw_lava_bubble(img: Image.Image, bx: int, by: int, r: int = 3, popped: bool = False) -> None:
        if popped:
            for deg in range(0, 360, 24):
                rad = math.radians(deg)
                put(img, bx + int(round(math.cos(rad) * r)), by + int(round(math.sin(rad) * r * 0.55)), PAL["lava_h"])
            put(img, bx - 1, by - 4, PAL["lava_h"])
            put(img, bx + 2, by - 5, PAL["lava_l"])
        else:
            for dy in range(-r, 2):
                for dx in range(-r, r + 1):
                    d = math.hypot(dx / max(1, r), (dy + r * 0.25) / max(1, r * 0.85))
                    if d <= 1.0:
                        c = PAL["snow"] if d < 0.3 else (PAL["lava_h"] if d < 0.65 else PAL["lava_l"])
                        put(img, bx + dx, by + dy, c)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "lava", CX, CY + 4, rx=22, ry=10, thickness=3, seed=711, lava_fissures=True)
    draw_line(s1, CX - 9, CY - 2, CX + 8, CY + 2, PAL["lava_l"])
    draw_line(s1, CX - 5, CY + 3, CX + 6, CY - 3, PAL["lava_h"])
    add_biome_bottom_underglow(s1, "lava", strength=0.38)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "lava", CX, CY + 5, rx=30, ry=14, thickness=4, seed=712, lava_fissures=True)
    draw_pool(s2, CX, CY, 18, 8, LAVA4, PAL["obs_m"], PAL["obs_d"])
    draw_lava_bubble(s2, CX + 2, CY - 1, r=2, popped=False)
    draw_skull(s2, CX - 17, CY + 4, 4)
    add_biome_bottom_underglow(s2, "lava", strength=0.38)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "lava", CX, CY + 7, rx=40, ry=18, thickness=5, seed=713, lava_fissures=True)
    draw_pool(s3, CX, CY + 2, 26, 12, LAVA4, PAL["obs_m"], PAL["obs_d"])
    draw_crystal(s3, CX - 24, CY - 1, 12, 4, (PAL["obs_d"], PAL["obs_m"], PAL["obs_l"], PAL["lava_l"]))
    draw_crystal(s3, CX + 24, CY, 11, 4, (PAL["obs_d"], PAL["obs_m"], PAL["obs_l"], PAL["lava_l"]))
    draw_lava_bubble(s3, CX - 7, CY + 1, r=3, popped=False)
    draw_lava_bubble(s3, CX + 8, CY + 3, r=2, popped=True)
    draw_skull(s3, CX - 19, CY + 11, 5)
    draw_skull(s3, CX + 20, CY + 10, 4)
    add_biome_bottom_underglow(s3, "lava", strength=0.40)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s4, "lava", CX, CY + 9, rx=50, ry=23, thickness=5, seed=714, lava_fissures=True)
    draw_pool(s4, CX, CY + 3, 34, 15, LAVA4, PAL["obs_m"], PAL["obs_d"])
    for rx, ry in ((-26, -3), (26, -3), (-18, -11), (18, -11)):
        draw_line(s4, CX + rx, CY + 3 + ry, CX + int(rx * 1.2), CY + 3 + int(ry * 1.2), PAL["lava_h"])
    draw_crystal(s4, CX - 32, CY + 1, 14, 4, (PAL["obs_d"], PAL["obs_m"], PAL["obs_l"], PAL["lava_l"]))
    draw_crystal(s4, CX + 32, CY + 1, 13, 4, (PAL["obs_d"], PAL["obs_m"], PAL["obs_l"], PAL["lava_l"]))
    draw_crystal(s4, CX - 16, CY - 11, 11, 3, (PAL["obs_d"], PAL["obs_m"], PAL["lava_d"], PAL["lava_l"]))
    draw_crystal(s4, CX + 17, CY - 10, 10, 3, (PAL["obs_d"], PAL["obs_m"], PAL["lava_d"], PAL["lava_l"]))
    draw_lava_bubble(s4, CX - 11, CY + 2, r=4, popped=False)
    draw_lava_bubble(s4, CX + 5, CY - 1, r=3, popped=True)
    draw_lava_bubble(s4, CX + 14, CY + 5, r=3, popped=False)
    draw_lava_bubble(s4, CX - 2, CY + 8, r=2, popped=True)
    draw_skull(s4, CX - 24, CY + 14, 5)
    draw_skull(s4, CX + 24, CY + 13, 4)
    add_biome_bottom_underglow(s4, "lava", strength=0.40)

    base_url = "/assets/landmarks/desert/desert-hotspring"
    return save_landmark(
        pub / "desert/desert-hotspring",
        [s1, s2, s3, s4],
        {
            "id": "desert-hotspring",
            "name": "龙蝇沸腾岩浆池",
            "subtitle": "焦黑裂隙 → 岩浆白骨 → 幼蝇环池 → 龙蝇飞翔沸腾熔岩口",
            "theme": "lava",
            "medium": "lava",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.28,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "焦黑裂隙", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {
                    "stage": 2,
                    "label": "岩浆白骨",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "animFx": [{"type": "lava_bubbles", "dx": 0, "dy": 0, "rx": 12, "ry": 5, "count": 3}],
                },
                {
                    "stage": 3,
                    "label": "幼蝇环池",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [{"dx": 0, "dy": 2, "color": "#f6862c"}],
                    "animFx": [
                        {"type": "lava_bubbles", "dx": 0, "dy": 2, "rx": 18, "ry": 8, "count": 6},
                        {"type": "flying_dragonfly", "dx": 0, "dy": -30, "rx": 18, "ry": 6},
                    ],
                },
                {
                    "stage": 4,
                    "label": "龙蝇熔岩口",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": 2, "color": "#ffdc76"}],
                    "animFx": [
                        {"type": "lava_bubbles", "dx": 0, "dy": 3, "rx": 25, "ry": 11, "count": 9},
                        {"type": "flying_dragonfly", "dx": 0, "dy": -36, "rx": 26, "ry": 7},
                        {"type": "chimney_smoke", "dx": 0, "dy": -4, "seed": 1},
                    ],
                },
            ],
        },
    )


def craft_amber_leviathan(pub: Path) -> dict:
    """15. 远古巨兽骸骨墓场（v3 大尺度重做：168×124 广域铺开！3/4 侧倾巨兽头骨 + 绵延半埋巨型肋骨弓 + 散落白骨碎片与琥珀晶簇！）"""
    W, H = 168, 124
    CX, CY = 84, 92

    def draw_rib_arch(img: Image.Image, rx: int, ry: int, span: int, h: int) -> None:
        for deg in range(15, 166, 4):
            rad = math.radians(deg)
            x = rx + int(round(math.cos(rad) * span))
            y = ry - int(round(math.sin(rad) * h))
            c = PAL["snow"] if deg < 85 else (PAL["ivory_h"] if deg < 125 else PAL["ivory_d"])
            put(img, x, y, c)
            put(img, x, y + 1, PAL["ivory_m"])
            put(img, x + 1, y, PAL["ivory_d"])

    def draw_scattered_bone(img: Image.Image, bx: int, by: int, length: int = 8, slope: float = 0.35) -> None:
        for i in range(length):
            px = bx + i
            py = by + int(round(i * slope))
            put(img, px, py, PAL["ivory_h"])
            put(img, px, py + 1, PAL["ivory_d"])
        put(img, bx - 1, by - 1, PAL["snow"])
        put(img, bx - 1, by + 1, PAL["ivory_d"])
        put(img, bx + length, by + int(round(length * slope)) - 1, PAL["ivory_h"])
        put(img, bx + length, by + int(round(length * slope)) + 1, PAL["ivory_d"])

    def draw_giant_skull(img: Image.Image, sx: int, sy: int, scale: float = 1.0, glow_eyes: bool = False) -> None:
        rw = int(round(14 * scale))
        rh = int(round(12 * scale))
        draw_soft_root(img, sx, sy + 2, rw + 4, 6, PAL["sand_d"], PAL["sand_m"])
        draw_dome(img, sx, sy - int(round(4 * scale)), rw, rh, (PAL["ivory_d"], PAL["ivory_m"], PAL["ivory_h"], PAL["snow"]))
        jaw_w = int(round(8 * scale))
        for dy in range(int(round(7 * scale))):
            for dx in range(-jaw_w, jaw_w + 1):
                if dy == 0 and dx % 3 == 0:
                    continue
                put(img, sx + dx, sy + int(round(2 * scale)) - dy, PAL["ivory_h"] if dx <= 0 else PAL["ivory_m"])
        eye_r = max(2, int(round(3 * scale)))
        for ex in (sx - int(round(5 * scale)), sx + int(round(5 * scale))):
            ey = sy - int(round(8 * scale))
            for dy in range(-eye_r, eye_r + 1):
                for dx in range(-eye_r, eye_r + 1):
                    if dx * dx + dy * dy <= eye_r * eye_r:
                        c = PAL["gold_h"] if (glow_eyes and dx * dx + dy * dy <= 2) else (PAL["gold_m"] if glow_eyes else PAL["obs_d"])
                        put(img, ex + dx, ey + dy, c)
        put(img, sx - 1, sy - int(round(3 * scale)), PAL["obs_d"])
        put(img, sx + 1, sy - int(round(3 * scale)), PAL["obs_d"])
        horn_len = int(round(19 * scale))
        for side in (-1, 1):
            for i in range(horn_len):
                u = i / max(1, horn_len - 1)
                hx = sx + side * (rw - 2 + int(round(u * 14 * scale)))
                hy = sy - int(round(10 * scale)) - int(round((u * u) * 14 * scale))
                thick = max(1, int(round(3 * (1 - u * 0.65))))
                for t_i in range(thick):
                    put(img, hx, hy + t_i, PAL["ivory_h"] if t_i == 0 else PAL["sand_m"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for side in (-1, 1):
        for i in range(11):
            u = i / 10.0
            put(s1, CX + side * (6 + int(round(u * 8))), CY - int(round(u * u * 11)), PAL["ivory_h"])
            put(s1, CX + side * (6 + int(round(u * 8))), CY - int(round(u * u * 11)) + 1, PAL["ivory_d"])
    draw_scattered_bone(s1, CX - 24, CY + 6, 7, 0.3)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_rib_arch(s2, CX - 18, CY - 4, 10, 12)
    draw_giant_skull(s2, CX + 4, CY + 2, scale=0.92, glow_eyes=False)
    draw_scattered_bone(s2, CX - 32, CY + 10, 9, -0.25)
    draw_scattered_bone(s2, CX + 24, CY + 12, 8, 0.4)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_rib_arch(s3, CX - 42, CY - 14, 11, 15)
    draw_rib_arch(s3, CX - 28, CY - 9, 14, 20)
    draw_rib_arch(s3, CX - 12, CY - 4, 15, 22)
    draw_rib_arch(s3, CX + 26, CY - 12, 10, 13)
    draw_giant_skull(s3, CX + 12, CY + 6, scale=1.22, glow_eyes=False)
    for bx, by, ln, sl in ((-54, 4, 10, 0.35), (-38, 16, 9, -0.3), (-14, 18, 11, 0.25), (36, 14, 10, -0.35), (46, -2, 8, 0.4)):
        draw_scattered_bone(s3, CX + bx, CY + by, ln, sl)

    s4 = s3.copy()
    draw_giant_skull(s4, CX + 12, CY + 6, scale=1.25, glow_eyes=True)
    draw_crystal(s4, CX - 48, CY + 10, 12, 3, GOLD4)
    draw_crystal(s4, CX - 16, CY + 14, 14, 3, GOLD4)
    draw_crystal(s4, CX + 42, CY + 8, 13, 3, GOLD4)
    draw_crystal(s4, CX + 24, CY - 18, 11, 3, GOLD4)

    base_url = "/assets/landmarks/desert/amber-leviathan"
    return save_landmark(
        pub / "desert/amber-leviathan",
        [s1, s2, s3, s4],
        {
            "id": "amber-leviathan",
            "name": "巨兽骸骨墓场",
            "subtitle": "沙中双角 → 出土兽骨 → 绵延巨骨场 → 琥珀古兽墓场",
            "theme": "desert",
            "medium": "sand",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "沙中双角", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "出土头骨", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "绵延巨骨场", "minRichness": 0.58, "src": f"{base_url}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "琥珀古兽墓",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 12, "dy": -4, "color": "#ffdc76"}],
                },
            ],
        },
    )


def craft_glass_conservatory(pub: Path) -> dict:
    """16. 拱形玻璃温室大棚（v3 放大精修：宽大宏伟的维多利亚三连玻璃大棚 + 透亮钢架 + 饱满绿树花卉！）"""
    W, H = 152, 140
    CX, CY = 76, 108

    def draw_greenhouse(img: Image.Image, cx: int, cy: int, half_len: int, wall_h: int, arch_h: int, ribs: int = 5) -> None:
        # 立体 2.5D 等距砂岩矮砖地基（彻底扎根沙地，不再像平面贴图！）
        draw_iso_box(img, cx, cy + 4, half_len + 2, max(6, half_len // 2), 5, SAND_TOP, SAND_L, SAND_R, PAL["shad"], 65)
        draw_canopy(img, cx, cy - wall_h // 2 - 2, max(8, half_len - 4), max(6, arch_h // 2 + 3), LEAF5, 66)
        for dx in range(-half_len, half_len + 1):
            u = dx / max(1, half_len)
            arc_base = int(round(math.sqrt(max(0.0, 1 - u * u)) * (half_len * 0.25)))
            top_y = cy - wall_h - int(round(math.sqrt(max(0.0, 1 - u * u)) * arch_h))
            is_rib = abs(dx) == half_len or (abs(dx) % max(4, (half_len * 2) // max(2, ribs)) == 0)
            for y in range(top_y, cy + arc_base + 1):
                if y == top_y or y == cy - wall_h + arc_base or is_rib:
                    c = PAL["ivory_h"] if dx <= 0 else PAL["ivory_m"]
                elif y >= cy + arc_base - 3:
                    c = PAL["sand_h"] if dx <= 0 else PAL["sand_d"]
                else:
                    if (dx + y) % 4 == 0:
                        c = PAL["water_p"] if dx < 0 else PAL["water_h"]
                    elif (dx + y) % 4 == 1:
                        continue
                    else:
                        continue
                put(img, cx + dx, y, c)
        for dy in range(min(12, wall_h + 3)):
            for dx in (-4, -3, -2, -1, 0, 1, 2, 3, 4):
                if abs(dx) == 4 or dy == min(12, wall_h + 3) - 1:
                    put(img, cx + dx, cy + max(2, half_len // 4) - dy, PAL["ivory_h"])
                elif dy >= 2:
                    put(img, cx + dx, cy + max(2, half_len // 4) - dy, PAL["gold_h"] if abs(dx) <= 1 and dy == 5 else PAL["water_d"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_greenhouse(s1, CX, CY, half_len=12, wall_h=6, arch_h=9, ribs=3)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_greenhouse(s2, CX, CY, half_len=21, wall_h=10, arch_h=15, ribs=5)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_greenhouse(s3, CX - 26, CY + 3, half_len=14, wall_h=9, arch_h=11, ribs=3)
    draw_greenhouse(s3, CX + 26, CY + 3, half_len=14, wall_h=9, arch_h=11, ribs=3)
    draw_greenhouse(s3, CX, CY, half_len=26, wall_h=14, arch_h=21, ribs=6)

    s4 = s3.copy()
    draw_dome(s4, CX, CY - 34, 14, 12, GLASS4, rim=PAL["gold_h"], finial=PAL["gold_h"])
    draw_palm(s4, CX - 46, CY + 4, -1, 17)
    draw_palm(s4, CX + 46, CY + 4, 1, 17)
    for fx in (-16, -10, 10, 16):
        put(s4, CX + fx, CY + 7, PAL["sakura_h"])
        put(s4, CX + fx + 1, CY + 7, PAL["gold_h"])

    base_url = "/assets/landmarks/desert/glass-conservatory"
    return save_landmark(
        pub / "desert/glass-conservatory",
        [s1, s2, s3, s4],
        {
            "id": "glass-conservatory",
            "name": "拱形玻璃温室大棚",
            "subtitle": "迷你育苗罩 → 单拱玻璃大棚 → 三连拱大温室 → 发光生态星穹",
            "theme": "desert",
            "medium": "sand",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.26,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "迷你育苗罩", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "单拱玻璃棚", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "三连大温室", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -8, "color": "#fff0a0"}]},
                {
                    "stage": 4,
                    "label": "生态星穹棚",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -30, "color": "#dcfdff"}, {"dx": 0, "dy": -8, "color": "#fff0a0"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -14, "rx": 30, "ry": 14, "count": 9, "color": "#9ef4ff"}],
                },
            ],
        },
    )


def build_desert_rest(pub: Path) -> list[dict]:
    return [
        craft_dune_lighthouse(pub),
        craft_redrock_arch(pub),
        craft_caravan_bazaar(pub),
        craft_golden_sphinx(pub),
        craft_desert_aqueduct(pub),
        craft_windcatcher_farm(pub),
        craft_desert_hotspring(pub),
        craft_amber_leviathan(pub),
        craft_glass_conservatory(pub),
    ]
