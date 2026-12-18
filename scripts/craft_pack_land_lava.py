"""
灵屿 · 陆地（land × 3）与岩浆（lava × 3）6 套旗舰新奇观：
- Land:
  1. 丰收巨型南瓜王瓜田（giant-pumpkin-king-patch）
  2. 中式青瓦竹林锦鲤园（bamboo-koi-courtyard）
  3. 蜂巢黄金花海庄园（honeycomb-flower-estate）
- Lava:
  4. 熔岩凤凰涅槃火巢（magma-phoenix-pyre-nest）
  5. 地热黑曜齿轮锻造水车（geothermal-obsidian-gearworks）
  6. 炽晶黑曜巨石晶簇林（crimson-obsidian-geode-forest）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    PAL,
    draw_3d_tapered_tube,
    draw_crystal,
    draw_gable_roof,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_thick_seg,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
IVORY_TOP = (PAL["ivory_h"], PAL["ivory_m"])
IVORY_L = (PAL["ivory_m"], PAL["ivory_d"])
IVORY_R = (PAL["ivory_d"], PAL["stone_m"])
OBS_TOP = (PAL["obs_h"], PAL["obs_l"])
OBS_L = (PAL["obs_l"], PAL["obs_m"])
OBS_R = (PAL["obs_m"], PAL["obs_d"])


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


# =============================================================================
# LAND 1. 丰收巨型南瓜王瓜田
# =============================================================================
def craft_giant_pumpkin_king_patch(pub: Path) -> dict:
    """陆地 08：丰收巨型南瓜王瓜田：泥土嫩蔓 → 黄金小瓜 → 稻草南瓜田 → 巨型发光南瓜王瓜田"""
    W, H = 180, 140
    CX, CY = 90, 92

    def draw_pumpkin(img: Image.Image, cx: int, cy: int, rx: int, ry: int, carved: bool = False) -> None:
        """
        真实多瓣竖棱南瓜造型（顶部凹陷 + 5 瓣立体鼓起瓜瓣 + 弯曲粗绿瓜蒂与卷须，绝非圆饼！）：
        """
        draw_ground_shadow(img, cx + 2, cy + ry - 1, rx * 1.08, max(3, ry * 0.45), (54, 40, 26, 255), (78, 58, 36, 255))
        P_XD = (138, 44, 16, 255)
        P_D = (182, 68, 22, 255)
        P_M = (224, 108, 28, 255)
        P_L = (248, 154, 42, 255)
        P_H = (255, 208, 88, 255)
        # 5 瓣从外向内层叠绘制（外颊 2 瓣 → 次外 2 瓣 → 中央主瓣），每瓣自带高光与暗沟！
        lobes = [
            (-0.62, 0.48, 0.86, 0),
            (0.62, 0.48, 0.86, 1),
            (-0.32, 0.50, 0.96, 2),
            (0.32, 0.50, 0.96, 3),
            (0.0, 0.46, 1.00, 4),
        ]
        for off_x, wr, hr, li in lobes:
            lcx = cx + off_x * rx
            lrx = max(2.2, rx * wr)
            lry = max(2.2, ry * hr)
            # 顶部中心略微凹陷，外瓣肩部微微耸起，形成经典南瓜轮廓！
            lcy = cy - (0.08 * ry if abs(off_x) > 0.2 else -0.02 * ry)
            for y in range(int(math.floor(lcy - lry - 1)), int(math.ceil(lcy + lry + 1)) + 1):
                for x in range(int(math.floor(lcx - lrx - 1)), int(math.ceil(lcx + lrx + 1)) + 1):
                    nx = (x - lcx) / max(0.5, lrx)
                    ny = (y - lcy) / max(0.5, lry)
                    if nx * nx + ny * ny <= 1.0:
                        # 每瓣两侧边缘压暗形成深邃瓜棱沟！
                        edge_groove = abs(nx) > 0.80
                        light = -nx * 0.45 - ny * 0.55 - (off_x * 0.35)
                        if edge_groove:
                            c = P_XD if (nx > 0 or off_x > 0) else P_D
                        elif light > 0.48:
                            c = P_H
                        elif light > 0.12:
                            c = P_L
                        elif light > -0.25:
                            c = P_M
                        else:
                            c = P_D
                        put(img, x, y, c)
        # 顶部凹陷蒂窝暗影 + 粗壮弯曲绿瓜蒂与卷须
        _ellipse(img, cx, cy - ry + 2, max(2, rx * 0.28), max(1.5, ry * 0.16), lambda x, y, nx, ny: P_XD)
        stem_h = max(4, int(round(ry * 0.42)))
        draw_thick_seg(img, cx, cy - ry + 2, cx + 1, cy - ry - stem_h * 0.55, max(1.5, rx * 0.14), max(1.1, rx * 0.09), (PAL["pine_d"], PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_h"]))
        draw_thick_seg(img, cx + 1, cy - ry - stem_h * 0.55, cx + max(3, rx // 4), cy - ry - stem_h, max(1.1, rx * 0.09), 0.9, (PAL["pine_d"], PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_h"]))
        # 瓜蒂旁小绿叶与卷须
        if rx >= 8:
            draw_line(img, cx - 2, cy - ry + 1, cx - rx // 3, cy - ry - 2, PAL["leaf_h"])
            put(img, cx - rx // 3 - 1, cy - ry - 1, PAL["leaf_l"])
        if carved:
            # 温暖发光的三角南瓜灯眉眼与锯齿笑嘴（深褐框内发光暖金！）
            for s in (-1, 1):
                ex = cx + s * (rx // 3)
                ey = cy - ry // 5
                for dy in range(-3, 2):
                    hw = max(0, 2 - abs(dy + 1) // 2) if dy < 1 else 3
                    for dx in range(-hw, hw + 1):
                        put(img, ex + dx, ey + dy, PAL["gold_h"] if abs(dx) < hw else P_XD)
            # 锯齿温暖笑口
            for mx in range(-rx // 3, rx // 3 + 1):
                curve = int(round((mx / max(1, rx // 3)) ** 2 * 3))
                my = cy + ry // 3 - 2 - curve
                tooth = (abs(mx) % 4 == 1)
                put(img, cx + mx, my, P_XD if tooth else PAL["gold_h"])
                put(img, cx + mx, my + 1, PAL["gold_h"] if not tooth else PAL["gold_l"])
                put(img, cx + mx, my + 2, P_XD if (abs(mx) % 4 == 3) else PAL["gold_l"])

    def draw_scarecrow(img: Image.Image, cx: int, by: int) -> None:
        for dy in range(14):
            put(img, cx, by - dy, PAL["wood_d"])
        draw_line(img, cx - 6, by - 9, cx + 6, by - 9, PAL["wood_m"])
        _ellipse(img, cx, by - 13, 3, 3, lambda x, y, nx, ny: PAL["gold_l"])
        draw_line(img, cx - 4, by - 16, cx + 4, by - 16, PAL["cloth_m"])

    # S1：翻耕泥土 + 匍匐绿蔓与幼瓜花
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _ellipse(s1, CX, CY + 2, 18, 8, lambda x, y, nx, ny: PAL["wood_m"] if (x + y) % 3 == 0 else PAL["wood_d"])
    draw_line(s1, CX - 12, CY + 2, CX + 12, CY + 1, PAL["leaf_h"])
    put(s1, CX + 2, CY, PAL["gold_h"])
    put(s1, CX - 6, CY + 2, PAL["gold_l"])

    # S2：大小金瓜散落 + 蔓藤扩张
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _ellipse(s2, CX, CY + 4, 28, 12, lambda x, y, nx, ny: PAL["wood_m"] if (x + y) % 4 == 0 else PAL["leaf_d"])
    draw_pumpkin(s2, CX + 4, CY, 9, 7)
    draw_pumpkin(s2, CX - 14, CY + 6, 6, 5)
    draw_pumpkin(s2, CX + 20, CY + 6, 5, 4)

    # S3：满田金瓜 + 稻草人与木栅栏
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _ellipse(s3, CX, CY + 6, 40, 16, lambda x, y, nx, ny: PAL["leaf_m"] if (x + y) % 3 == 0 else PAL["wood_m"])
    draw_pumpkin(s3, CX + 6, CY - 4, 15, 12)
    draw_pumpkin(s3, CX - 24, CY + 6, 8, 6)
    draw_pumpkin(s3, CX + 28, CY + 8, 7, 5)
    draw_pumpkin(s3, CX - 6, CY + 14, 6, 5)
    draw_scarecrow(s3, CX - 34, CY + 2)

    # S4：房屋般巨大的发光雕刻南瓜王 + 丰收木货车 + 稻草人 + 满田金瓜群
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _ellipse(s4, CX, CY + 8, 56, 22, lambda x, y, nx, ny: PAL["leaf_m"] if (x + y) % 3 == 0 else PAL["wood_m"])
    draw_scarecrow(s4, CX - 44, CY + 2)
    draw_iso_box(s4, CX + 38, CY - 4, 12, 6, 9, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 11)
    draw_gable_roof(s4, CX + 38, CY - 13, 14, 7, 6, PAL["cloth_h"], PAL["cloth_m"], PAL["gold_h"])
    # 核心巨型发光南瓜王（偏后中）
    draw_pumpkin(s4, CX + 2, CY - 10, 26, 21, carved=True)
    # 四周错落散落的大小南瓜与瓜蔓
    for px, py, rx, ry in ((-34, 10, 10, 8), (-16, 18, 8, 6), (26, 16, 9, 7), (44, 12, 7, 5), (-48, 16, 6, 5), (6, 22, 7, 5)):
        draw_pumpkin(s4, CX + px, CY + py, rx, ry)

    base = "/assets/landmarks/land/giant-pumpkin-king-patch"
    return save_landmark(
        pub / "land/giant-pumpkin-king-patch",
        [s1, s2, s3, s4],
        {
            "id": "giant-pumpkin-king-patch",
            "name": "丰收巨型南瓜王瓜田",
            "subtitle": "泥土嫩蔓 → 黄金小瓜 → 稻草南瓜田 → 巨型发光南瓜王瓜田",
            "theme": "land",
            "medium": "land",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "泥土嫩蔓", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "黄金小瓜", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "稻草南瓜田", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "巨型南瓜王",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -6, "dy": -14, "color": "#fff0a0"}, {"dx": 10, "dy": -14, "color": "#fff0a0"}, {"dx": 2, "dy": -4, "color": "#ffbe48"}],
                    "animFx": [
                        {"type": "fireflies", "dx": 0, "dy": -10, "rx": 50, "ry": 20, "count": 12, "color": "#ffda70"},
                        {"type": "flying_dragonfly", "dx": -10, "dy": -24, "rx": 42, "ry": 14},
                    ],
                },
            ],
        },
    )


# =============================================================================
# LAND 2. 中式青瓦竹林锦鲤园
# =============================================================================
def craft_bamboo_koi_courtyard(pub: Path) -> dict:
    """陆地 09：中式青瓦竹林锦鲤园：竹笋水潭 → 青石曲桥 → 飞檐水榭 → 青瓦竹林锦鲤园林"""
    W, H = 182, 144
    CX, CY = 91, 92

    TILE_L = (78, 108, 124, 255)
    TILE_D = (48, 70, 84, 255)
    TILE_H = (128, 162, 178, 255)
    WATER4 = (PAL["water_d"], PAL["water_m"], PAL["water_l"], PAL["water_h"])

    def draw_bamboo(img: Image.Image, bx: int, by: int, h: int, seed: int) -> None:
        for dz in range(h):
            ox = int(round(math.sin(dz * 0.16 + seed) * 1.2))
            c = PAL["leaf_p"] if dz % 5 == 0 else (PAL["leaf_h"] if dz % 2 == 0 else PAL["leaf_m"])
            put(img, bx + ox, by - dz, c)
            put(img, bx + ox + 1, by - dz, PAL["leaf_d"])
            if dz > h * 0.45 and dz % 4 == 0:
                side = 1 if (dz + seed) % 2 == 0 else -1
                draw_line(img, bx + ox, by - dz, bx + ox + side * 5, by - dz - 2, PAL["leaf_h"])

    def draw_koi(img: Image.Image, cx: int, cy: int) -> None:
        put(img, cx - 2, cy, PAL["cloth_h"])
        put(img, cx - 1, cy, PAL["snow"])
        put(img, cx, cy, PAL["lava_l"])
        put(img, cx + 1, cy, PAL["snow"])

    # S1：翠竹笋与清澈小锦鲤潭
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX + 4, CY + 4, 18, 8, WATER4, PAL["stone_l"], PAL["stone_d"])
    draw_koi(s1, CX + 4, CY + 4)
    draw_bamboo(s1, CX - 16, CY + 2, 18, 1)
    draw_bamboo(s1, CX - 11, CY - 2, 15, 2)

    # S2：青石曲桥跨池 + 竹丛与锦鲤
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s2, CX, CY + 4, 30, 12, WATER4, PAL["stone_l"], PAL["stone_d"])
    draw_iso_box(s2, CX, CY + 4, 12, 4, 3, (PAL["stone_h"], PAL["stone_l"]), (PAL["stone_l"], PAL["stone_m"]), (PAL["stone_m"], PAL["stone_d"]), PAL["stone_d"], 21)
    draw_koi(s2, CX - 12, CY + 6)
    draw_koi(s2, CX + 14, CY + 2)
    for bx, by, bh, sd in ((-30, 0, 22, 1), (-24, -6, 26, 2), (28, -4, 21, 3)):
        draw_bamboo(s2, CX + bx, CY + by, bh, sd)

    # S3：白墙青瓦飞檐水榭 + 竹林曲桥
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s3, CX + 2, CY + 6, 42, 16, WATER4, PAL["stone_l"], PAL["stone_d"])
    for bx, by, bh, sd in ((-42, -2, 26, 1), (-34, -10, 30, 2), (38, -8, 25, 3), (44, 0, 22, 4)):
        draw_bamboo(s3, CX + bx, CY + by, bh, sd)
    draw_iso_box(s3, CX + 4, CY - 4, 14, 7, 11, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 22)
    draw_gable_roof(s3, CX + 4, CY - 15, 19, 10, 8, TILE_L, TILE_D, TILE_H, upturn=True)
    put(s3, CX + 4, CY - 9, PAL["gold_h"])
    draw_koi(s3, CX - 14, CY + 12)
    draw_koi(s3, CX + 18, CY + 10)

    # S4：错落江南青瓦水榭园林（双层飞檐主亭+白墙回廊+曲桥红灯笼+成群红白锦鲤+成片翠竹林）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s4, CX, CY + 6, 54, 21, WATER4, PAL["stone_l"], PAL["stone_d"])
    for bx, by, bh, sd in [(-54, 0, 28, 1), (-46, -10, 34, 2), (-36, -16, 26, 3), (42, -12, 30, 4), (52, -4, 26, 5), (56, 6, 22, 6)]:
        draw_bamboo(s4, CX + bx, CY + by, bh, sd)
    # 主双层青瓦飞檐水榭（偏后右）
    draw_iso_box(s4, CX + 10, CY - 6, 18, 9, 12, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 23)
    draw_gable_roof(s4, CX + 10, CY - 18, 23, 12, 8, TILE_L, TILE_D, TILE_H, upturn=True)
    draw_iso_box(s4, CX + 10, CY - 24, 11, 6, 9, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 24)
    draw_gable_roof(s4, CX + 10, CY - 33, 16, 8, 7, TILE_L, TILE_D, TILE_H, upturn=True)
    # 左侧临水小亭与九曲红栏桥
    draw_iso_box(s4, CX - 26, CY + 4, 10, 5, 8, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 25)
    draw_gable_roof(s4, CX - 26, CY - 4, 14, 7, 6, TILE_L, TILE_D, TILE_H, upturn=True)
    draw_line(s4, CX - 16, CY + 8, CX + 8, CY + 14, PAL["cloth_h"])
    draw_line(s4, CX - 16, CY + 9, CX + 8, CY + 15, PAL["wood_l"])
    for lx, ly in ((10, -28), (10, -12), (-26, 0), (-6, 10)):
        put(s4, CX + lx, CY + ly, PAL["gold_h"])
    for kx, ky in ((-14, 16), (4, 20), (24, 14), (36, 8)):
        draw_koi(s4, CX + kx, CY + ky)

    base = "/assets/landmarks/land/bamboo-koi-courtyard"
    return save_landmark(
        pub / "land/bamboo-koi-courtyard",
        [s1, s2, s3, s4],
        {
            "id": "bamboo-koi-courtyard",
            "name": "中式青瓦竹林锦鲤园",
            "subtitle": "竹笋水潭 → 青石曲桥 → 飞檐水榭 → 青瓦竹林锦鲤园林",
            "theme": "land",
            "medium": "land",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "竹笋水潭", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "青石曲桥", "minRichness": 0.28, "src": f"{base}/stage_2.png",
                 "animFx": [{"type": "swimming_fish", "dx": 0, "dy": 4, "rx": 24, "ry": 9, "count": 4, "color": "#ff8844"}]},
                {"stage": 3, "label": "飞檐水榭", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 4, "dy": -9, "color": "#ffe28a"}],
                 "animFx": [{"type": "swimming_fish", "dx": 2, "dy": 6, "rx": 36, "ry": 13, "count": 6, "color": "#ff8844"}]},
                {
                    "stage": 4,
                    "label": "竹林锦鲤园",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 10, "dy": -28, "color": "#fff0a0"}, {"dx": 10, "dy": -12, "color": "#ffe28a"}, {"dx": -26, "dy": 0, "color": "#ffe28a"}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 8, "rx": 46, "ry": 16, "count": 9, "color": "#ff7a38"},
                        {"type": "fireflies", "dx": 0, "dy": -12, "rx": 50, "ry": 22, "count": 10, "color": "#e2ff9c"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# LAND 3. 蜂巢黄金花海庄园
# =============================================================================
def craft_honeycomb_flower_estate(pub: Path) -> dict:
    """陆地 10：蜂巢黄金花海庄园：花丛蜂箱 → 琥珀蜂塔 → 紫金花海 → 黄金巨型蜂巢花海庄园"""
    W, H = 182, 142
    CX, CY = 91, 92

    HON_D = (158, 92, 18, 255)
    HON_M = (212, 142, 28, 255)
    HON_L = (246, 192, 58, 255)
    HON_H = (255, 236, 132, 255)

    def draw_hive_tower(img: Image.Image, cx: int, by: int, rx: int, h: int) -> None:
        draw_ground_shadow(img, cx + 2, by + 2, rx * 1.1, max(3, rx * 0.5), (56, 82, 42, 255))
        for dz in range(h):
            t = dz / max(1, h - 1)
            crx = max(2, int(round(rx * (1.0 - max(0.0, t - 0.55) * 1.4))))
            for dx in range(-crx, crx + 1):
                # 六边形蜂房纹理
                cell = ((dx // 3) + (dz // 3)) % 2 == 0 and (dx % 3 != 0 and dz % 3 != 0)
                if cell:
                    c = HON_H if dx < 0 else HON_L
                elif dz % 3 == 0:
                    c = HON_D
                else:
                    c = HON_L if dx < -crx // 3 else (HON_M if dx <= crx // 3 else HON_D)
                put(img, cx + dx, by - dz, c)
        # 缓缓滴落的琥珀蜂蜜流
        for dy in range(min(8, h // 2)):
            put(img, cx - rx // 3, by - h // 2 + dy, HON_H if dy % 2 == 0 else HON_L)
            put(img, cx + rx // 3, by - h // 3 + dy, HON_L)

    def draw_flower_bed(img: Image.Image, cx: int, cy: int, rx: int, ry: int, seed: int) -> None:
        cols = [PAL["gold_h"], PAL["gold_l"], PAL["shroom_h"], PAL["sakura_h"], PAL["leaf_h"]]
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                if (dx / max(1, rx)) ** 2 + (dy / max(1, ry)) ** 2 <= 1.0:
                    n = hash2(dx, dy, seed)
                    if n > 0.55:
                        put(img, cx + dx, cy + dy, cols[int(n * 20) % len(cols)])
                    elif n > 0.35:
                        put(img, cx + dx, cy + dy, PAL["leaf_m"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_flower_bed(s1, CX, CY + 4, 20, 9, 31)
    draw_hive_tower(s1, CX, CY + 2, 7, 10)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_flower_bed(s2, CX, CY + 4, 34, 14, 32)
    draw_hive_tower(s2, CX - 6, CY + 2, 10, 16)
    draw_hive_tower(s2, CX + 14, CY + 4, 7, 11)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_flower_bed(s3, CX, CY + 6, 46, 18, 33)
    draw_hive_tower(s3, CX + 4, CY + 2, 14, 24)
    draw_hive_tower(s3, CX - 22, CY + 6, 10, 16)
    draw_hive_tower(s3, CX + 28, CY + 8, 9, 14)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_flower_bed(s4, CX, CY + 8, 58, 23, 34)
    # 偏后右的主巨型六角蜂巢皇塔 + 错落副蜂塔与养蜂小屋
    draw_hive_tower(s4, CX + 6, CY, 18, 36)
    draw_hive_tower(s4, CX - 24, CY + 4, 13, 24)
    draw_hive_tower(s4, CX + 34, CY + 6, 12, 20)
    draw_hive_tower(s4, CX - 42, CY + 12, 8, 13)
    draw_iso_box(s4, CX - 8, CY + 16, 10, 5, 8, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 35)
    draw_gable_roof(s4, CX - 8, CY + 8, 12, 6, 6, HON_L, HON_D, HON_H)
    put(s4, CX - 8, CY + 12, HON_H)

    base = "/assets/landmarks/land/honeycomb-flower-estate"
    return save_landmark(
        pub / "land/honeycomb-flower-estate",
        [s1, s2, s3, s4],
        {
            "id": "honeycomb-flower-estate",
            "name": "蜂巢黄金花海庄园",
            "subtitle": "花丛蜂箱 → 琥珀蜂塔 → 紫金花海 → 黄金巨型蜂巢花海庄园",
            "theme": "land",
            "medium": "land",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "花丛蜂箱", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "琥珀蜂塔", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "紫金花海", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "fireflies", "dx": 0, "dy": -10, "rx": 42, "ry": 16, "count": 8, "color": "#ffe870"}]},
                {
                    "stage": 4,
                    "label": "黄金蜂巢庄园",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 6, "dy": -20, "color": "#ffe884"}, {"dx": -8, "dy": 12, "color": "#fff0a0"}],
                    "animFx": [
                        {"type": "flying_dragonfly", "dx": 4, "dy": -26, "rx": 44, "ry": 16},
                        {"type": "fireflies", "dx": 0, "dy": -10, "rx": 54, "ry": 22, "count": 14, "color": "#ffdf60"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# LAVA 1. 熔岩凤凰黄金雕塑祭坛（改为庄严黑曜石鎏金凤凰巨像雕塑祭坛！）
# =============================================================================
def craft_magma_phoenix_pyre_nest(pub: Path) -> dict:
    """岩浆 08：熔岩凤凰雕塑祭坛（v2 庄严巨像雕塑：黑曜石雕琢+鎏金羽纹+烈焰日轮光环+四座火盆阶梯祭坛！）"""
    W, H = 184, 148
    CX, CY = 92, 98

    ST_XD = (36, 30, 42, 255)
    ST_D = (58, 50, 68, 255)
    ST_M = (90, 80, 102, 255)
    ST_L = (132, 122, 146, 255)
    GLD_D = (176, 114, 22, 255)
    GLD_M = (232, 168, 40, 255)
    GLD_H = (255, 234, 124, 255)
    ST5 = (ST_XD, ST_D, ST_M, ST_L, GLD_H)

    def draw_fire_bowl(img: Image.Image, fx: int, fy: int) -> None:
        _ellipse(img, fx, fy, 4, 2, lambda x, y, nx, ny: GLD_D if ny > 0 else ST_M)
        for dy in range(5):
            hw = max(0, 2 - dy // 2)
            for dx in range(-hw, hw + 1):
                put(img, fx + dx, fy - 1 - dy, GLD_H if dy >= 3 else (PAL["lava_l"] if dy >= 1 else PAL["lava_m"]))

    def draw_phoenix_statue(img: Image.Image, cx: int, by: int, scale: float) -> None:
        """宏伟威严的涅槃凤凰雕塑：更宽展宏伟的多层大飞羽双翼 + 华丽七彩孔雀翎尾翼 + S形凤颈三冠 + 黄金日轮光环！"""
        hr = int(round(20 * scale))
        hy = by - int(round(30 * scale))
        for deg in range(0, 360, 5):
            rad = math.radians(deg)
            rx = cx + int(round(math.cos(rad) * hr))
            ry = hy + int(round(math.sin(rad) * hr))
            put(img, rx, ry, GLD_H if deg % 15 == 0 else GLD_M)
            if scale >= 0.9:
                put(img, rx, ry + 1, GLD_D)

        # 1. 华丽飘逸的七彩凤凰尾翼（5 股多彩孔雀翎长尾：绯红/烈橙/耀金/翡翠青/靛蓝，末端带发光金眼！）
        TAIL_COLS = [
            ((224, 52, 52, 255), (255, 168, 96, 255)),
            ((246, 134, 34, 255), (255, 232, 118, 255)),
            ((54, 198, 178, 255), (168, 252, 238, 255)),
            ((96, 128, 236, 255), (192, 214, 255, 255)),
            ((196, 76, 198, 255), (248, 178, 252, 255)),
        ]
        for ti, (ox_end, ln) in enumerate([(-18, 22), (-9, 27), (0, 31), (10, 27), (19, 22)]):
            c_m, c_h = TAIL_COLS[ti]
            steps_t = max(10, int(round(ln * scale)))
            lx, ly = cx, by - int(round(8 * scale))
            for s in range(steps_t):
                u = s / max(1, steps_t - 1)
                tx = cx + int(round((ox_end * u + math.sin(u * 3.8 + ti) * 3.2) * scale))
                ty = by - int(round(10 * scale)) + int(round(s * 0.85 * scale))
                lx, ly = tx, ty
                put(img, tx, ty, c_h if u > 0.72 else c_m)
                put(img, tx + 1, ty, GLD_M if u > 0.8 else ST_D)
            # 彩色尾翎末端发光羽毛眼
            _ellipse(img, lx, ly, max(1.5, 2.4 * scale), max(1.5, 2.4 * scale),
                     lambda x, y, nx, ny, cm=c_m, ch=c_h: GLD_H if (nx * nx + ny * ny) < 0.35 else ch)

        # 2. 更宏伟宽展的多层飞羽凤凰大翅膀（翼展扩大 35%，分层羽毛锯齿极其飘逸！）
        for side in (-1, 1):
            ww = int(round(46 * scale))
            for i in range(ww):
                u = i / max(1, ww - 1)
                wx = cx + side * int(round((3 + i * 0.98) * scale))
                arch = math.sin(u * math.pi * 0.82) * 28 * scale - (u ** 1.5) * 6 * scale
                wy = by - int(round(15 * scale + arch))
                feather_tip = (i % 4 == 0)
                thick = max(3, int(round((1.0 - u * 0.48) * 14 * scale))) + (3 if feather_tip else 0)
                for dy in range(thick):
                    frac = dy / max(1, thick - 1)
                    if dy <= 1:
                        c = GLD_H if u < 0.75 else PAL["lava_h"]
                    elif frac > 0.80:
                        c = GLD_H if (i % 4 == 0) else PAL["lava_m"]
                    elif frac > 0.56:
                        c = GLD_M if (i % 4 == 0) else ST_D
                    elif (i % 5 == 0) and frac < 0.65:
                        c = GLD_D
                    else:
                        c = ST_L if (side < 0 and frac < 0.42) else (ST_M if frac < 0.62 else ST_D)
                    put(img, wx, wy + dy, c)

        # 3. 优雅 S 形弯曲凤凰长颈与挺拔胸躯
        draw_3d_tapered_tube(
            img,
            [
                (cx, by - 5 * scale, 5.8 * scale),
                (cx, by - 15 * scale, 6.4 * scale),
                (cx - 1 * scale, by - 25 * scale, 3.6 * scale),
                (cx - 4 * scale, by - 34 * scale, 2.8 * scale),
                (cx - 6 * scale, by - 38 * scale, 3.4 * scale),
            ],
            ST5,
        )
        hx = int(round(cx - 6 * scale))
        hy_h = int(round(by - 38 * scale))
        # 锋利金钩凤喙 + 炽亮凤目 + 三道飘扬七彩金冠翎！
        draw_line(img, hx - 2, hy_h, hx - int(round(7 * scale)), hy_h + int(round(2 * scale)), GLD_H)
        draw_line(img, hx - 2, hy_h + 1, hx - int(round(5 * scale)), hy_h + int(round(2 * scale)), GLD_M)
        put(img, hx - 1, hy_h - 1, PAL["lava_h"])
        for ci, (dcx, dcy, cc) in enumerate(((10, -10, GLD_H), (14, -5, (54, 198, 178, 255)), (12, 0, (246, 134, 34, 255)))):
            draw_line(img, hx + 1, hy_h - 2, hx + int(round(dcx * scale)), hy_h + int(round(dcy * scale)), cc)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s1, CX, CY + 4, 18, 9, 8, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 41)
    draw_fire_bowl(s1, CX, CY - 4)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s2, CX, CY + 8, 28, 14, 8, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 42)
    draw_iso_box(s2, CX, CY, 16, 8, 7, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 43)
    draw_phoenix_statue(s2, CX, CY - 6, 0.56)
    draw_fire_bowl(s2, CX - 20, CY + 2)
    draw_fire_bowl(s2, CX + 20, CY + 2)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s3, CX, CY + 10, 38, 19, 8, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 44)
    draw_iso_box(s3, CX, CY + 2, 24, 12, 8, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 45)
    draw_phoenix_statue(s3, CX, CY - 5, 0.85)
    for bx, by in ((-30, 2), (30, 2), (-18, 14), (18, 14)):
        draw_fire_bowl(s3, CX + bx, CY + by)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s4, CX, CY + 12, 46, 23, 9, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 46)
    draw_line(s4, CX - 28, CY + 10, CX, CY + 24, PAL["lava_l"])
    draw_line(s4, CX + 28, CY + 10, CX, CY + 24, PAL["lava_l"])
    draw_iso_box(s4, CX, CY + 3, 28, 14, 10, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 47)
    draw_phoenix_statue(s4, CX, CY - 6, 1.18)
    for bx, by in ((-38, 0), (38, 0), (-24, 14), (24, 14)):
        draw_iso_box(s4, CX + bx, CY + by + 4, 6, 3, 8, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 50 + bx)
        draw_fire_bowl(s4, CX + bx, CY + by - 4)

    base = "/assets/landmarks/lava/magma-phoenix-pyre-nest"
    return save_landmark(
        pub / "lava/magma-phoenix-pyre-nest",
        [s1, s2, s3, s4],
        {
            "id": "magma-phoenix-pyre-nest",
            "name": "熔岩凤凰雕塑祭坛",
            "subtitle": "圣火石座 → 金羽石碑 → 凤凰石像坛 → 涅槃凤凰鎏金巨像圣殿",
            "theme": "lava",
            "medium": "lava",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "圣火石座", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 0, "dy": -6, "color": "#ff9e38"}]},
                {"stage": 2, "label": "金羽石碑", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 0, "dy": -18, "color": "#ffbb42"}]},
                {"stage": 3, "label": "凤凰石像坛", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "glows": [{"dx": 0, "dy": -28, "color": "#ffcf52"}],
                 "animFx": [{"type": "volcanic_ash_dust", "dx": 0, "dy": -14, "rx": 42, "ry": 20, "count": 8}]},
                {
                    "stage": 4,
                    "label": "凤凰鎏金圣殿",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -38, "color": "#ffe880"}, {"dx": -38, "dy": -6, "color": "#ff9838"}, {"dx": 38, "dy": -6, "color": "#ff9838"}],
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -20, "rx": 54, "ry": 26, "count": 12},
                        {"type": "fireflies", "dx": 0, "dy": -28, "rx": 50, "ry": 26, "count": 14, "color": "#ffbe48"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# LAVA 2. 地热黑曜齿轮锻造水车
# =============================================================================
def craft_geothermal_obsidian_gearworks(pub: Path) -> dict:
    """岩浆 09：地热黑曜齿轮锻造水车：铁砧基座 → 熔岩铁轮 → 双齿轮锻坊 → 地热黑曜齿轮锻造巨厂"""
    W, H = 180, 144
    CX, CY = 90, 92

    def draw_iron_gear(img: Image.Image, cx: int, cy: int, r: int, angle_offset: float = 0.0) -> None:
        for deg in range(0, 360, 6):
            rad = math.radians(deg)
            tooth = 2 if (((deg - angle_offset) % 45.0) < 18.0) else 0
            x = cx + int(round(math.cos(rad) * (r + tooth) * 0.78))
            y = cy + int(round(math.sin(rad) * (r + tooth)))
            put(img, x, y, PAL["stone_h"] if deg < 180 else PAL["obs_h"])
            put(img, x + 1, y, PAL["obs_m"])
        for ang in range(0, 180, 45):
            rad = math.radians(ang + angle_offset)
            dx = int(round(math.cos(rad) * r * 0.78))
            dy = int(round(math.sin(rad) * r))
            draw_line(img, cx - dx, cy - dy, cx + dx, cy + dy, PAL["obs_l"])
        _ellipse(img, cx, cy, max(2, r // 4), max(2, r // 4), lambda x, y, nx, ny: PAL["lava_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s1, CX, CY + 2, 14, 7, 7, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 51)
    put(s1, CX, CY - 7, PAL["lava_h"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s2, CX - 6, CY + 4, 18, 9, 12, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 52)
    draw_iron_gear(s2, CX + 14, CY - 2, 10)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s3, CX - 10, CY + 6, 26, 13, 18, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 53)
    draw_iso_box(s3, CX - 14, CY - 12, 12, 6, 14, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 54)
    draw_iron_gear(s3, CX + 16, CY - 6, 13)
    draw_iron_gear(s3, CX + 2, CY - 18, 8)
    for dy in range(18):
        put(s3, CX + 12, CY - 22 + dy, PAL["lava_h"] if dy % 2 == 0 else PAL["lava_l"])

    def _build_gearworks_s4(frame_idx: int) -> Image.Image:
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_iso_box(im, CX - 10, CY + 8, 34, 17, 20, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 55)
        draw_iso_box(im, CX - 16, CY - 12, 16, 8, 18, OBS_TOP, OBS_L, OBS_R, PAL["obs_d"], 56)
        for wx in (-22, -16, -10):
            put(im, CX + wx, CY - 20, PAL["lava_h"])
            put(im, CX + wx, CY - 19, PAL["lava_l"])
        draw_iso_box(im, CX - 22, CY - 30, 5, 3, 16, (PAL["stone_h"], PAL["stone_m"]), OBS_L, OBS_R, PAL["obs_d"], 57)
        # 三枚物理啮合反向旋转的巨型黑铁熔岩动力齿轮 + 流动熔岩驱动流
        ang = frame_idx * 11.25
        draw_iron_gear(im, CX + 20, CY - 2, 15, angle_offset=ang)
        draw_iron_gear(im, CX + 4, CY - 18, 11, angle_offset=-ang)
        draw_iron_gear(im, CX + 34, CY + 8, 9, angle_offset=-ang)
        for dy in range(24):
            put(im, CX + 14, CY - 26 + dy, PAL["lava_h"] if (dy + frame_idx) % 2 == 0 else PAL["lava_l"])
            put(im, CX + 15, CY - 26 + dy, PAL["lava_m"])
        return im

    gw_frames = [_build_gearworks_s4(i) for i in range(4)]
    s4 = gw_frames[0]

    base = "/assets/landmarks/lava/geothermal-obsidian-gearworks"
    return save_landmark(
        pub / "lava/geothermal-obsidian-gearworks",
        [s1, s2, s3, s4],
        {
            "id": "geothermal-obsidian-gearworks",
            "name": "地热黑曜齿轮锻造水车",
            "subtitle": "铁砧基座 → 熔岩铁轮 → 双齿轮锻坊 → 地热黑曜齿轮锻造巨厂",
            "theme": "lava",
            "medium": "lava",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "铁砧基座", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "熔岩铁轮", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "双齿轮锻坊", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "lava_cascade", "dx": 12, "dy": -20, "height": 18, "width": 3}]},
                {
                    "stage": 4,
                    "label": "黑曜齿轮巨厂",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "frames": [f"{base}/stage_4_f{i}.png" for i in range(4)],
                    "fps": 5,
                    "glows": [{"dx": -16, "dy": -20, "color": "#ffbe48"}, {"dx": 20, "dy": -2, "color": "#ff9e38"}],
                    "animFx": [
                        {"type": "lava_cascade", "dx": 14, "dy": -24, "height": 24, "width": 3},
                        {"type": "chimney_smoke", "dx": -22, "dy": -48, "seed": 58},
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -10, "rx": 50, "ry": 18, "count": 10},
                    ],
                },
            ],
        },
        extra_frames={f"stage_4_f{i}.png": gw_frames[i] for i in range(4)},
    )


# =============================================================================
# LAVA 3. 炽晶黑曜巨石晶簇林（彻底重做：玻璃光泽多棱黑曜石岩座 + 折射亮芯宝石切面晶簇，告别扁平贴片！）
# =============================================================================
def craft_crimson_obsidian_geode_forest(pub: Path) -> dict:
    """岩浆 10：炽晶黑曜巨石晶簇林：黑曜晶芽 → 琉璃双晶 → 黑曜晶洞林 → 炽金黑曜琉璃巨晶簇"""
    W, H = 186, 148
    CX, CY = 93, 96

    def draw_glossy_obsidian_base(img: Image.Image, cx: int, by: int, rx: int, h: int, seed: int) -> None:
        """带深紫黑玻璃光泽与锐利银紫反光棱线的立体黑曜石基座（非死灰石块！）"""
        draw_ground_shadow(img, cx + 2, by + 3, rx * 1.12, max(4, rx * 0.48), (20, 14, 24, 255))
        OBS_XD = (24, 18, 34, 255)
        OBS_D = (42, 30, 62, 255)
        OBS_M = (68, 48, 96, 255)
        OBS_GL = (124, 96, 168, 255)
        OBS_SPEC = (206, 188, 238, 255)
        for dz in range(h):
            t = dz / max(1, h - 1)
            crx = max(2, int(round(rx * (1.0 - t * 0.46))))
            ridge_x = int(round(math.sin(seed) * crx * 0.25))
            for dx in range(-crx, crx + 1):
                if dx == ridge_x and dz > 2:
                    c = OBS_SPEC if dz % 2 == 0 else OBS_GL
                elif dx < ridge_x:
                    c = OBS_GL if (dx == -crx or (dx + dz) % 5 == 0) else OBS_M
                elif dx <= ridge_x + crx // 2:
                    c = OBS_D
                else:
                    c = OBS_XD
                put(img, cx + dx, by - dz, c)

    def draw_faceted_gem_crystal(
        img: Image.Image,
        cx: int,
        by: int,
        h: int,
        w: int,
        kind: str = "amber",
        tilt: float = 0.0,
    ) -> None:
        """
        真正的多棱面宝石切面水晶柱（3 个独立折射面 + 内部发光亮芯 + 镜面纯白棱线高光！）：
        - kind='amber': 炽金琥珀火晶（暗红→烈橙→耀金→白金芯）
        - kind='obsidian_violet': 琉璃紫黑曜晶（深靛紫→皇家紫→亮粉紫→月白棱光）
        """
        if kind == "amber":
            c_dark, c_mid, c_lit, c_core, c_spec = (146, 36, 18, 255), (218, 86, 24, 255), (252, 164, 44, 255), (255, 232, 128, 255), (255, 252, 236, 255)
        elif kind == "ruby":
            c_dark, c_mid, c_lit, c_core, c_spec = (118, 18, 42, 255), (186, 36, 72, 255), (238, 78, 118, 255), (255, 168, 196, 255), (255, 240, 246, 255)
        elif kind == "teal":
            c_dark, c_mid, c_lit, c_core, c_spec = (24, 78, 92, 255), (42, 138, 152, 255), (86, 204, 214, 255), (182, 248, 252, 255), (242, 255, 255, 255)
        elif kind == "citrine":
            c_dark, c_mid, c_lit, c_core, c_spec = (138, 92, 16, 255), (198, 146, 28, 255), (246, 204, 62, 255), (255, 242, 152, 255), (255, 254, 234, 255)
        else:
            c_dark, c_mid, c_lit, c_core, c_spec = (48, 26, 78, 255), (94, 52, 152, 255), (158, 96, 218, 255), (218, 174, 252, 255), (246, 238, 255, 255)

        for dz in range(h):
            t = dz / max(1, h - 1)
            ox = int(round(tilt * dz))
            # 顶部 28% 收尖成多棱宝石金字塔尖
            hw = max(0, int(round(w * (1.0 if t < 0.72 else (1.0 - (t - 0.72) / 0.28)))))
            # 前棱脊线位置（偏左 1/3，形成清晰 3 面宝石切面！）
            ridge = -max(0, hw // 3)
            for dx in range(-hw, hw + 1):
                if hw >= 2 and dx == ridge:
                    c = c_spec if t > 0.35 else c_core
                elif dx < ridge:
                    c = c_core if (t > 0.45 and abs(dx - ridge) <= 2) else c_lit
                elif dx < hw // 2:
                    # 内部折射亮芯（宝石通透感的核心！）
                    c = c_core if (0.28 < t < 0.68 and abs(dx) <= max(1, hw // 3)) else c_mid
                else:
                    c = c_dark
                # 顶部斜切高光边
                if t >= 0.72 and dx == -hw:
                    c = c_spec
                put(img, cx + ox + dx, by - dz, c)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_glossy_obsidian_base(s1, CX, CY + 4, 15, 10, 1)
    draw_faceted_gem_crystal(s1, CX - 4, CY - 2, 16, 4, "amber", tilt=-0.12)
    draw_faceted_gem_crystal(s1, CX + 6, CY, 13, 3, "obsidian_violet", tilt=0.14)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_glossy_obsidian_base(s2, CX, CY + 6, 24, 13, 2)
    draw_faceted_gem_crystal(s2, CX + 2, CY - 2, 26, 6, "amber", tilt=0.05)
    draw_faceted_gem_crystal(s2, CX - 14, CY + 2, 18, 4, "obsidian_violet", tilt=-0.18)
    draw_faceted_gem_crystal(s2, CX + 18, CY + 2, 17, 4, "amber", tilt=0.18)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_glossy_obsidian_base(s3, CX - 22, CY + 6, 16, 12, 3)
    draw_glossy_obsidian_base(s3, CX + 8, CY + 4, 24, 15, 4)
    draw_glossy_obsidian_base(s3, CX + 32, CY + 8, 14, 10, 5)
    for cx_o, cy_o, ch, cw, kd, tl in [
        (-28, 0, 24, 5, "obsidian_violet", -0.18), (-8, -4, 32, 6, "amber", -0.08),
        (12, -4, 38, 8, "amber", 0.04), (32, 2, 22, 5, "obsidian_violet", 0.2),
        (-14, 12, 16, 4, "amber", -0.12), (20, 12, 18, 4, "obsidian_violet", 0.14),
    ]:
        draw_faceted_gem_crystal(s3, CX + cx_o, CY + cy_o, ch, cw, kd, tilt=tl)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 1. 先铺设后排与主黑曜石矿堆基座（接地暗影饱满，让所有巨晶深扎进岩石里，绝不悬浮！）
    for ox, oy, orx, oh, sd in [
        (-44, 8, 16, 12, 6), (-30, 0, 13, 10, 12), (6, 10, 30, 16, 7),
        (36, 12, 17, 12, 8), (50, 16, 10, 7, 11),
    ]:
        draw_glossy_obsidian_base(s4, CX + ox, CY + oy, orx, oh, sd)
    # 2. 中央最大几颗巨晶根部深深下插至 CY+6..CY+12（完全嵌入黑曜石矿床内部！）
    for cx_o, cy_o, ch, cw, kd, tl in [
        (-48, 8, 20, 4, "ruby", -0.30),
        (-36, 6, 30, 5, "obsidian_violet", -0.18),
        (-22, 4, 24, 4, "teal", -0.22),
        (-10, 8, 40, 6, "citrine", -0.10),
        (6, 10, 56, 9, "amber", 0.05),
        (20, 8, 32, 5, "ruby", 0.20),
        (34, 10, 34, 6, "obsidian_violet", 0.16),
        (46, 14, 18, 4, "teal", 0.30),
    ]:
        draw_faceted_gem_crystal(s4, CX + cx_o, CY + cy_o, ch, cw, kd, tilt=tl)
    # 3. 再在前排叠盖一层黑曜石碎矿块与根部咬合碎岩（从视觉上把中央巨晶牢牢压进地里！）
    for ox, oy, orx, oh, sd in [
        (-18, 18, 15, 9, 10), (4, 19, 18, 10, 13), (24, 19, 14, 8, 9),
    ]:
        draw_glossy_obsidian_base(s4, CX + ox, CY + oy, orx, oh, sd)
    for cx_o, cy_o, ch, cw, kd, tl in [
        (-38, 18, 15, 3, "citrine", -0.26),
        (-16, 20, 19, 4, "ruby", -0.14),
        (2, 20, 16, 4, "teal", 0.16),
        (24, 20, 21, 4, "amber", 0.24),
        (42, 19, 13, 3, "obsidian_violet", 0.28),
    ]:
        draw_faceted_gem_crystal(s4, CX + cx_o, CY + cy_o, ch, cw, kd, tilt=tl)
    # 4. 散落地面的碎矿石与多色微晶碴
    for sx, sy, sc in [
        (-52, 14, (238, 78, 118, 255)), (-38, 22, (86, 204, 214, 255)), (-22, 25, (246, 204, 62, 255)),
        (-4, 24, (158, 96, 218, 255)), (16, 25, (252, 164, 44, 255)), (38, 23, (86, 204, 214, 255)),
        (54, 14, (238, 78, 118, 255)), (-48, 4, (246, 204, 62, 255)), (44, 4, (158, 96, 218, 255)),
    ]:
        put(s4, CX + sx, CY + sy, sc)
        put(s4, CX + sx + 1, CY + sy, (42, 30, 62, 255))
        put(s4, CX + sx, CY + sy - 1, (255, 250, 240, 255))

    base = "/assets/landmarks/lava/crimson-obsidian-geode-forest"
    return save_landmark(
        pub / "lava/crimson-obsidian-geode-forest",
        [s1, s2, s3, s4],
        {
            "id": "crimson-obsidian-geode-forest",
            "name": "炽晶黑曜巨石晶簇林",
            "subtitle": "黑曜晶芽 → 琉璃双晶 → 黑曜晶洞林 → 炽金黑曜琉璃巨晶簇",
            "theme": "lava",
            "medium": "lava",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "黑曜晶芽", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": -4, "dy": -10, "color": "#ffaa38"}]},
                {"stage": 2, "label": "琉璃双晶", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 2, "dy": -18, "color": "#ffbe48"}]},
                {"stage": 3, "label": "黑曜晶洞林", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "glows": [{"dx": 12, "dy": -28, "color": "#ffd25a"}, {"dx": -28, "dy": -14, "color": "#d498f8"}]},
                {
                    "stage": 4,
                    "label": "炽金黑曜晶簇",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 10, "dy": -46, "color": "#ffe880"}, {"dx": -12, "dy": -36, "color": "#e0a8ff"}, {"dx": 34, "dy": -26, "color": "#e0a8ff"}],
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 0, "dy": -14, "rx": 54, "ry": 22, "count": 10},
                        {"type": "fireflies", "dx": 4, "dy": -22, "rx": 54, "ry": 26, "count": 14, "color": "#ffba48"},
                    ],
                },
            ],
        },
    )


def build_pack_land_lava(pub: Path) -> list[dict]:
    return [
        craft_giant_pumpkin_king_patch(pub),
        craft_bamboo_koi_courtyard(pub),
        craft_honeycomb_flower_estate(pub),
        craft_magma_phoenix_pyre_nest(pub),
        craft_geothermal_obsidian_gearworks(pub),
        craft_crimson_obsidian_geode_forest(pub),
    ]
