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

from import_ai_landmark import (
    add_biome_bottom_underglow,
    draw_biome_foundation_skirt,
    process_voxel_subject,
)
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
    draw_biome_foundation_skirt(s1, "land", CX, CY + 6, rx=24, ry=11, thickness=3, seed=311, lava_fissures=False)
    draw_flower_bed(s1, CX, CY + 4, 20, 9, 31)
    draw_hive_tower(s1, CX, CY + 2, 7, 10)
    add_biome_bottom_underglow(s1, "land", strength=0.30)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "land", CX, CY + 7, rx=38, ry=16, thickness=4, seed=312, lava_fissures=False)
    draw_flower_bed(s2, CX, CY + 4, 34, 14, 32)
    draw_hive_tower(s2, CX - 6, CY + 2, 10, 16)
    draw_hive_tower(s2, CX + 14, CY + 4, 7, 11)
    add_biome_bottom_underglow(s2, "land", strength=0.30)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "land", CX, CY + 9, rx=50, ry=20, thickness=4, seed=313, lava_fissures=False)
    draw_flower_bed(s3, CX, CY + 6, 46, 18, 33)
    draw_hive_tower(s3, CX + 4, CY + 2, 14, 24)
    draw_hive_tower(s3, CX - 22, CY + 6, 10, 16)
    draw_hive_tower(s3, CX + 28, CY + 8, 9, 14)
    add_biome_bottom_underglow(s3, "land", strength=0.30)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s4, "land", CX, CY + 11, rx=62, ry=25, thickness=4, seed=314, lava_fissures=False)
    draw_flower_bed(s4, CX, CY + 8, 58, 23, 34)
    # 偏后右的主巨型六角蜂巢皇塔 + 错落副蜂塔与养蜂小屋
    draw_hive_tower(s4, CX + 6, CY, 18, 36)
    draw_hive_tower(s4, CX - 24, CY + 4, 13, 24)
    draw_hive_tower(s4, CX + 34, CY + 6, 12, 20)
    draw_hive_tower(s4, CX - 42, CY + 12, 8, 13)
    draw_iso_box(s4, CX - 8, CY + 16, 10, 5, 8, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 35)
    draw_gable_roof(s4, CX - 8, CY + 8, 12, 6, 6, HON_L, HON_D, HON_H)
    put(s4, CX - 8, CY + 12, HON_H)
    add_biome_bottom_underglow(s4, "land", strength=0.30)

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
# LAVA 1. 熔岩凤凰黄金雕塑祭坛（v3 混合 2.5D 体素 + 冷却玄武岩火山岛礁有机融合！）
# =============================================================================
def craft_magma_phoenix_pyre_nest(pub: Path) -> dict:
    """
    岩浆 08：熔岩凤凰雕塑祭坛（v3 标杆混合作业流示范）：
    - 底座：冷却玄武岩有机岛礁裙边（锯齿碎岩 + 岩缝熔岩裂隙 + 底缘熔岩暖光反光）+ 严格 2:1 无描边黑曜石阶梯祭坛；
    - 主体：S1 圣火石座 → S2 金羽黑曜石碑 → S3 沉睡收翼黑曜石体素凤凰像 → S4 展翅涅槃体素火凤巨像；
    - 景深：后排火盆柱 → 火山岛礁与阶梯祭坛 → 台面落脚接触阴影 → 锁 26 色无描边体素凤凰 → 前排火盆柱真实遮挡。
    """
    W, H = 184, 148
    CX, CY = 92, 98

    # 严格对齐岩浆地皮原生玄武岩色温的无描边三面色阶（无死黑描边）
    ALT_TOP = ((78, 68, 88, 255), (62, 54, 72, 255))
    ALT_L = ((54, 46, 64, 255), (42, 36, 50, 255))
    ALT_R = ((36, 30, 44, 255), (26, 22, 32, 255))
    ALT_EDGE = (44, 37, 52, 255)

    ST_M = (82, 72, 94, 255)
    GLD_D = (176, 114, 22, 255)
    GLD_M = (232, 168, 40, 255)
    GLD_H = (255, 234, 124, 255)

    voxel_dir = Path(__file__).resolve().parent / "assets/voxel_subjects"
    s3_voxel_path = voxel_dir / "magma_phoenix_s3.png"
    s4_voxel_path = voxel_dir / "magma_phoenix_s4.png"

    def draw_fire_bowl(img: Image.Image, fx: int, fy: int) -> None:
        _ellipse(img, fx, fy, 4, 2, lambda x, y, nx, ny: GLD_D if ny > 0 else ST_M)
        for dy in range(5):
            hw = max(0, 2 - dy // 2)
            for dx in range(-hw, hw + 1):
                put(img, fx + dx, fy - 1 - dy, GLD_H if dy >= 3 else (PAL["lava_l"] if dy >= 1 else PAL["lava_m"]))

    def draw_stele_s2(img: Image.Image, cx: int, by: int) -> None:
        """S2 镌刻熔岩金羽符文的无描边黑曜石圣火方碑"""
        draw_iso_box(img, cx, by, 8, 4, 24, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 421)
        # 顶部尖棱金焰冠
        draw_iso_box(img, cx, by - 24, 5, 3, 6, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 422)
        for dy in range(4):
            put(img, cx, by - 31 - dy, GLD_H if dy >= 2 else PAL["lava_l"])
        # 左右立面发光金羽纹
        for sy in range(4, 20, 4):
            put(img, cx - 3, by - sy, PAL["lava_l"])
            put(img, cx - 4, by - sy - 1, GLD_H)
            put(img, cx + 3, by - sy, PAL["lava_m"])
            put(img, cx + 4, by - sy - 1, GLD_M)
        # 中心炽金圣火核心
        for dy in range(-2, 3):
            for dx in range(-1, 2):
                if abs(dx) + abs(dy) <= 2:
                    put(img, cx + dx, by - 13 + dy, GLD_H if (dx == 0 and dy == 0) else PAL["lava_l"])

    # ---- Stage 1：圣火石座（初凝火山岩礁 + 迷你黑曜石火坛） ----
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "lava", CX, CY + 8, rx=28, ry=14, thickness=4, seed=101, lava_fissures=True)
    draw_iso_box(s1, CX, CY + 4, 17, 9, 7, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 41)
    draw_line(s1, CX - 8, CY - 3, CX, CY + 1, PAL["lava_m"])
    draw_line(s1, CX + 8, CY - 3, CX, CY + 1, PAL["lava_m"])
    add_biome_bottom_underglow(s1, "lava", strength=0.38)
    draw_fire_bowl(s1, CX, CY - 4)

    # ---- Stage 2：金羽石碑（扩展玄武岩岛礁 + 双层阶梯坛 + 两侧火盆 + 圣火金羽碑） ----
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "lava", CX, CY + 11, rx=40, ry=20, thickness=5, seed=102, lava_fissures=True)
    draw_iso_box(s2, CX, CY + 8, 28, 14, 7, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 42)
    draw_iso_box(s2, CX, CY + 1, 16, 8, 7, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 43)
    add_biome_bottom_underglow(s2, "lava", strength=0.38)
    draw_stele_s2(s2, CX, CY - 6)
    draw_fire_bowl(s2, CX - 20, CY + 1)
    draw_fire_bowl(s2, CX + 20, CY + 1)

    # ---- Stage 3：凤凰石像坛（宽展火山岩岛 + 双层 2:1 祭坛 + 沉睡收翼黑曜石体素凤凰像） ----
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "lava", CX, CY + 13, rx=50, ry=25, thickness=5, seed=103, lava_fissures=True)
    draw_iso_box(s3, CX, CY + 9, 36, 18, 8, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 44)
    draw_line(s3, CX - 22, CY + 7, CX, CY + 18, PAL["lava_m"])
    draw_line(s3, CX + 22, CY + 7, CX, CY + 18, PAL["lava_m"])
    draw_iso_box(s3, CX, CY + 1, 22, 11, 8, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 45)
    add_biome_bottom_underglow(s3, "lava", strength=0.40)
    # 顶台落脚接触阴影
    _ellipse(
        s3,
        CX - 1,
        CY - 6,
        12,
        6,
        lambda x, y, nx, ny: (22, 18, 24, 255) if (nx * nx + ny * ny) < 0.65 else (34, 28, 38, 255),
    )
    phx_s3 = process_voxel_subject(s3_voxel_path, medium="lava", target_h=78, chroma="green")
    # S3 沉睡凤凰双爪位于约 86% 高度处，稳踏顶台面 (CX, CY-6)
    ox3 = CX - phx_s3.width // 2
    oy3 = max(4, (CY - 5) - int(round(phx_s3.height * 0.86)))
    s3.alpha_composite(phx_s3, (ox3, oy3))
    for bx, by in ((-28, 1), (28, 1), (-17, 13), (17, 13)):
        draw_fire_bowl(s3, CX + bx, CY + by)

    # ---- Stage 4：涅槃凤凰鎏金圣殿（完整锯齿火山岩礁 + 后中前 2.5D 分层 + 展翅涅槃体素巨像） ----
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 1. 最底层：宏伟锯齿冷却玄武岩火山岛礁（带外围伴生碎岩与渗入岩缝的发光熔岩裂隙！）
    draw_biome_foundation_skirt(s4, "lava", CX, CY + 15, rx=58, ry=29, thickness=6, seed=104, lava_fissures=True)
    # 2. 后排两座火盆柱（被凤凰双翼遮挡）
    for bx, by in ((-36, -2), (36, -2)):
        draw_iso_box(s4, CX + bx, CY + by + 5, 6, 3, 9, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 50 + bx)
        draw_fire_bowl(s4, CX + bx, CY + by - 4)
    # 3. 严格 2:1 双层无描边黑曜石祭坛（边线与 2.5D 地块 100% 平行）
    draw_iso_box(s4, CX, CY + 11, 44, 22, 8, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 46)
    for dx0, dy0, dx1, dy1, col in (
        (-26, 8, 0, 21, PAL["lava_l"]),
        (26, 8, 0, 21, PAL["lava_l"]),
        (-26, 9, 0, 22, PAL["lava_m"]),
        (26, 9, 0, 22, PAL["lava_m"]),
    ):
        draw_line(s4, CX + dx0, CY + dy0, CX + dx1, CY + dy1, col)
    draw_iso_box(s4, CX, CY + 2, 26, 13, 9, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 47)
    draw_line(s4, CX - 13, CY - 4, CX, CY + 2, PAL["lava_m"])
    draw_line(s4, CX + 13, CY - 4, CX, CY + 2, PAL["lava_m"])
    # 4. 底座外缘岩浆环境暖橙底光耦合
    add_biome_bottom_underglow(s4, "lava", strength=0.42)
    # 5. 上层祭坛顶面凤凰落脚接触阴影
    _ellipse(
        s4,
        CX - 3,
        CY - 6,
        15,
        7,
        lambda x, y, nx, ny: (22, 18, 24, 255) if (nx * nx + ny * ny) < 0.65 else (34, 28, 38, 255),
    )
    # 6. 锁 26 色无描边 MagicaVoxel 体素涅槃凤凰本体（爪踏顶台、金焰长尾自然垂挂过前阶）
    phx_s4 = process_voxel_subject(s4_voxel_path, medium="lava", target_h=108, chroma="green")
    ox4 = CX - phx_s4.width // 2 + 2
    oy4 = max(2, (CY - 6) - int(round(phx_s4.height * 0.74)))
    s4.alpha_composite(phx_s4, (ox4, oy4))
    # 7. 前排两座火盆柱（画在最前景，真实景深遮挡前阶）
    for bx, by in ((-25, 12), (25, 12)):
        draw_iso_box(s4, CX + bx, CY + by + 4, 6, 3, 8, ALT_TOP, ALT_L, ALT_R, ALT_EDGE, 60 + bx)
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
