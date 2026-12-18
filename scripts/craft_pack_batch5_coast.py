"""
灵屿 · 第五批精选扩充（滨海地貌 coast × 5 套高精雕奇观）
1. 圣托里尼蓝顶崖城（santorini-cliff-town）
2. 红树林高脚屋（mangrove-stilt-houses）
3. 冲浪小屋与巨浪（surf-shack-barrel-wave）
4. 海鹦悬崖（puffin-sea-cliff）
5. 摩艾石像海岸（moai-statue-coast）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    PAL,
    draw_brazier,
    draw_canopy,
    draw_dome,
    draw_gable_roof,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_sparkle,
    draw_thick_seg,
    draw_water_shadow_and_foam,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
SAND_SHAD = (132, 114, 82, 255)
LEAF5 = (PAL["pine_d"], PAL["pine_l"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"])


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _draw_palm(img: Image.Image, bx: int, by: int, h: int, lean: int = 1) -> None:
    for dz in range(h):
        ox = int(round(math.sin(dz / max(1, h) * 1.55) * 4 * lean))
        put(img, bx + ox, by - dz, PAL["wood_l"] if dz % 3 == 0 else PAL["wood_m"])
        put(img, bx + ox + 1, by - dz, PAL["wood_d"])
    tx = bx + int(round(math.sin(1.55) * 4 * lean))
    ty = by - h
    for dx_e, dy_e in ((-11, 3), (-8, -5), (0, -7), (9, -4), (11, 4)):
        for s in range(1, 10):
            u = s / 9.0
            px = tx + int(round(dx_e * u))
            py = ty + int(round(dy_e * u + u * u * 3.5))
            put(img, px, py, PAL["leaf_h"] if u < 0.6 else PAL["leaf_l"])
            put(img, px, py + 1, PAL["pine_l"])


# =============================================================================
# 1. COAST: 圣托里尼蓝顶崖城 (santorini-cliff-town)
# =============================================================================
def craft_santorini_cliff_town(pub: Path) -> dict:
    """滨海：圣托里尼蓝顶崖城：海岸白崖 → 崖畔白屋 → 蓝顶教堂 → 层叠蓝顶崖城（无风车）"""
    W, H = 164, 140
    CX, CY = 82, 98

    WHT_H = (252, 250, 246, 255)
    WHT_M = (234, 234, 238, 255)
    WHT_L = (200, 208, 222, 255)
    WHT_D = (158, 170, 192, 255)
    WHT_TOP = (WHT_H, WHT_M)
    WHT_LEFT = (WHT_M, WHT_L)
    WHT_RIGHT = (WHT_L, WHT_D)

    CLF_TOP = ((210, 194, 172, 255), (186, 168, 146, 255))
    CLF_L = ((176, 158, 138, 255), (148, 132, 114, 255))
    CLF_R = ((138, 120, 104, 255), (108, 94, 82, 255))

    COB_D = (20, 56, 146, 255)
    COB_M = (34, 94, 202, 255)
    COB_L = (64, 140, 236, 255)
    COB_H = (142, 202, 254, 255)
    COB_PAL4 = (COB_D, COB_M, COB_L, COB_H)

    BOUG_D = (152, 28, 90, 255)
    BOUG_M = (212, 48, 128, 255)
    BOUG_L = (248, 114, 180, 255)

    def draw_white_cottage(
        img: Image.Image,
        cx: int,
        by: int,
        rx: int,
        ry: int,
        h: int,
        seed: int = 1,
        door_side: str = "left",
        lantern: bool = False,
    ) -> None:
        draw_iso_box(img, cx, by, rx, ry, h, WHT_TOP, WHT_LEFT, WHT_RIGHT, WHT_D, seed)
        # 钴蓝门窗
        if door_side == "left":
            dx0 = cx - rx // 2
            dy0 = by + ry // 2 - 2
            for dz in range(min(7, h - 2)):
                for dx in (-2, -1, 0, 1):
                    put(img, dx0 + dx, dy0 - dz, COB_L if dx < 0 else COB_M)
            # 陶土花盆
            put(img, dx0 + 3, dy0, PAL["cloth_m"])
            put(img, dx0 + 3, dy0 - 1, PAL["leaf_l"])
            if lantern:
                put(img, dx0 - 3, dy0 - 5, PAL["gold_h"])
        else:
            dx0 = cx + rx // 2
            dy0 = by + ry // 2 - 2
            for dz in range(min(7, h - 2)):
                for dx in (-1, 0, 1, 2):
                    put(img, dx0 + dx, dy0 - dz, COB_M if dx < 1 else COB_D)
            if lantern:
                put(img, dx0 + 3, dy0 - 5, PAL["gold_h"])

    def draw_blue_dome_chapel(
        img: Image.Image,
        cx: int,
        by: int,
        rx: int,
        ry: int,
        h: int,
        bell_gable: bool = True,
        seed: int = 10,
    ) -> None:
        # 白色教堂主体
        draw_iso_box(img, cx, by, rx, ry, h, WHT_TOP, WHT_LEFT, WHT_RIGHT, WHT_D, seed)
        # 教堂门拱与暖光小窗
        for dz in range(6):
            for dx in (-2, -1, 0, 1):
                put(img, cx - rx // 2 + dx, by + ry // 2 - 1 - dz, PAL["gold_h"] if (dz in (2, 3) and abs(dx) <= 1) else COB_D)
        # 钴蓝圆顶向下压入主体 3px 咬合（零缝隙！）
        dome_rx = max(7, int(round(rx * 0.78)))
        dome_ry = max(7, int(round(rx * 0.68)))
        draw_dome(img, cx, by - h + 3, dome_rx, dome_ry, COB_PAL4, rim=WHT_H, finial=None)
        # 爱琴海白色十字架顶饰（紧连穹顶顶缘）
        top_y = by - h + 3 - dome_ry
        for dz in range(5):
            put(img, cx, top_y - dz, WHT_H)
        for dx in (-2, -1, 1, 2):
            put(img, cx + dx, top_y - 3, WHT_H)
        # 圣托里尼标志性三拱白钟墙（紧贴教堂右侧）
        if bell_gable:
            gx = cx + rx - 1
            gy = by - h + 4
            draw_iso_box(img, gx, gy + 4, 6, 3, 12, WHT_TOP, WHT_LEFT, WHT_RIGHT, WHT_D, seed + 5)
            # 拱洞与小铜钟
            for ox in (-2, 2):
                for dz in range(4):
                    put(img, gx + ox, gy - 2 - dz, COB_D)
                put(img, gx + ox, gy - 4, PAL["gold_l"])

    def draw_bougainvillea(img: Image.Image, cx: int, cy: int, rx: int, ry: int, seed: int) -> None:
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                if d + (hash2(dx, dy, seed) - 0.5) * 0.35 <= 0.95:
                    n = hash2(dx, dy, seed + 9)
                    if n > 0.72:
                        c = BOUG_L
                    elif n > 0.35:
                        c = BOUG_M
                    elif n > 0.18:
                        c = BOUG_D
                    else:
                        c = PAL["leaf_m"]
                    put(img, cx + dx, cy + dy, c)

    def draw_white_stairs(img: Image.Image, x0: int, y0: int, steps: int, dx_step: int = 2, dy_step: int = 2) -> None:
        for i in range(steps):
            sx = x0 + i * dx_step
            sy = y0 + i * dy_step
            draw_line(img, sx - 3, sy, sx + 3, sy, WHT_H)
            draw_line(img, sx - 3, sy + 1, sx + 3, sy + 1, WHT_L)

    # S1: 海岸白崖
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s1, CX, CY + 6, 32, 13, SAND_SHAD)
    draw_iso_box(s1, CX - 4, CY + 4, 24, 12, 12, CLF_TOP, CLF_L, CLF_R, CLF_R[1], 101)
    draw_iso_box(s1, CX - 8, CY - 6, 16, 8, 8, WHT_TOP, WHT_LEFT, WHT_RIGHT, WHT_D, 102)
    draw_white_stairs(s1, CX + 4, CY - 4, 6, 2, 2)

    # S2: 崖畔白屋
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s2, CX, CY + 8, 40, 16, SAND_SHAD)
    draw_iso_box(s2, CX, CY + 6, 32, 15, 13, CLF_TOP, CLF_L, CLF_R, CLF_R[1], 103)
    draw_white_cottage(s2, CX - 12, CY - 4, 13, 7, 13, 104, door_side="left", lantern=True)
    draw_white_cottage(s2, CX + 10, CY + 1, 11, 6, 11, 105, door_side="right", lantern=True)
    draw_white_stairs(s2, CX - 1, CY + 2, 7, 1, 2)
    draw_bougainvillea(s2, CX - 22, CY + 2, 5, 4, 106)

    # S3: 蓝顶教堂
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s3, CX, CY + 10, 48, 20, SAND_SHAD)
    draw_iso_box(s3, CX, CY + 8, 40, 19, 14, CLF_TOP, CLF_L, CLF_R, CLF_R[1], 107)
    draw_iso_box(s3, CX - 8, CY - 4, 26, 13, 12, WHT_TOP, WHT_LEFT, WHT_RIGHT, WHT_D, 108)
    draw_blue_dome_chapel(s3, CX - 10, CY - 14, 14, 8, 14, bell_gable=True, seed=109)
    draw_white_cottage(s3, CX + 18, CY + 2, 12, 6, 12, 110, door_side="right", lantern=True)
    draw_white_cottage(s3, CX - 22, CY + 8, 11, 6, 10, 111, door_side="left", lantern=True)
    draw_white_stairs(s3, CX + 2, CY + 2, 8, 1, 2)
    draw_bougainvillea(s3, CX - 12, CY + 6, 7, 5, 112)

    # S4: 层叠蓝顶崖城
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s4, CX, CY + 12, 58, 24, SAND_SHAD)
    # 底层海岸石灰岩悬崖基座
    draw_iso_box(s4, CX, CY + 10, 48, 22, 15, CLF_TOP, CLF_L, CLF_R, CLF_R[1], 113)
    # 中层错落白墙露台
    draw_iso_box(s4, CX - 10, CY - 2, 32, 15, 14, WHT_TOP, WHT_LEFT, WHT_RIGHT, WHT_D, 114)
    # 顶层主教堂（高耸钴蓝圆顶 + 三拱钟墙）
    draw_blue_dome_chapel(s4, CX - 14, CY - 14, 16, 9, 15, bell_gable=True, seed=115)
    # 右中层副蓝顶小教堂（双蓝顶错落层次！）
    draw_blue_dome_chapel(s4, CX + 22, CY - 2, 12, 7, 13, bell_gable=False, seed=116)
    # 前排三座层叠白屋（打破对称，暖灯点缀）
    draw_white_cottage(s4, CX - 30, CY + 8, 12, 6, 12, 117, door_side="left", lantern=True)
    draw_white_cottage(s4, CX - 4, CY + 14, 13, 7, 11, 118, door_side="left", lantern=True)
    draw_white_cottage(s4, CX + 24, CY + 12, 11, 6, 10, 119, door_side="right", lantern=True)
    # 蜿蜒白色拱门阶梯
    draw_white_stairs(s4, CX + 8, CY + 4, 8, 1, 2)
    draw_white_stairs(s4, CX - 18, CY + 10, 6, 2, 2)
    # 瀑布般垂落的玫红三角梅花瀑！
    draw_bougainvillea(s4, CX - 22, CY - 2, 8, 6, 120)
    draw_bougainvillea(s4, CX + 10, CY + 4, 7, 5, 121)
    draw_bougainvillea(s4, CX + 35, CY + 8, 6, 5, 122)
    draw_bougainvillea(s4, CX - 38, CY + 12, 6, 4, 123)
    # 日落暖灯星点
    for lx, ly in ((-28, -2), (-4, 8), (22, -6), (12, 12)):
        put(s4, CX + lx, CY + ly, PAL["gold_h"])
        put(s4, CX + lx, CY + ly - 1, PAL["snow"])

    base = "/assets/landmarks/coast/santorini-cliff-town"
    return save_landmark(
        pub / "coast/santorini-cliff-town",
        [s1, s2, s3, s4],
        {
            "id": "santorini-cliff-town",
            "name": "圣托里尼蓝顶崖城",
            "subtitle": "海岸白崖 → 崖畔白屋 → 蓝顶教堂 → 层叠蓝顶崖城",
            "theme": "coast",
            "medium": "coast",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "海岸白崖", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "崖畔白屋", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": -14, "dy": -6, "color": "#ffe28a"}]},
                {"stage": 3, "label": "蓝顶教堂", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -14, "dy": -16, "color": "#ffe28a"}]},
                {
                    "stage": 4,
                    "label": "层叠蓝顶崖城",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -14, "dy": -16, "color": "#ffe89a"},
                        {"dx": 22, "dy": -6, "color": "#ffe28a"},
                        {"dx": -4, "dy": 8, "color": "#ffdf88"},
                    ],
                    "animFx": [
                        {"type": "fireflies", "dx": 0, "dy": -18, "rx": 48, "ry": 24, "count": 12, "color": "#ffe28a"},
                        {"type": "drifting_clouds", "dx": 0, "dy": -46, "span": 64, "count": 3},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 2. COAST: 红树林高脚屋 (mangrove-stilt-houses)
# =============================================================================
def craft_mangrove_stilt_houses(pub: Path) -> dict:
    """滨海：红树林高脚屋：气根探水 → 翠绿林冠 → 水上高脚木屋 → 白鹭红树水乡（wantsShoreEdge）"""
    W, H = 172, 136
    CX, CY = 86, 92

    ROOT_PAL = ((62, 42, 30, 255), (92, 64, 44, 255), (126, 90, 62, 255), (162, 122, 84, 255))
    THATCH_L = (204, 162, 86, 255)
    THATCH_R = (154, 114, 54, 255)
    THATCH_H = (238, 204, 124, 255)

    def draw_mangrove_tree(img: Image.Image, bx: int, by: int, scale: float, seed: int, foliage: bool = True) -> None:
        # 真实海水水下阴影与吃水白浪圈（融入真实大海，不画假水洼！）
        draw_water_shadow_and_foam(img, bx, by + 2, 16 * scale, 6.5 * scale)
        trunk_h = int(round(18 * scale))
        waist_y = by - int(round(10 * scale))
        # 拱形探水气根（5~7 条立体弯曲支柱根扎入海面）
        root_offsets = [(-13, 3), (-8, 6), (-2, 7), (4, 6), (10, 4), (14, 1)]
        for rx_o, ry_o in root_offsets:
            ex = bx + int(round(rx_o * scale))
            ey = by + int(round(ry_o * scale))
            mx = bx + int(round(rx_o * 0.58 * scale))
            my = waist_y + int(round(3 * scale))
            draw_thick_seg(img, bx, waist_y, mx, my, 1.8 * scale, 1.3 * scale, ROOT_PAL)
            draw_thick_seg(img, mx, my, ex, ey, 1.3 * scale, 0.9 * scale, ROOT_PAL)
            # 气根入水处白色小浪花点
            put(img, ex - 1, ey + 1, PAL["water_p"])
            put(img, ex + 1, ey + 1, PAL["water_h"])
        # 主干向上分叉
        draw_thick_seg(img, bx, waist_y + 2, bx - 2 * scale, by - trunk_h, 2.8 * scale, 2.0 * scale, ROOT_PAL)
        if foliage:
            cy = by - trunk_h - int(round(5 * scale))
            draw_canopy(img, bx - int(round(8 * scale)), cy + 2, int(round(11 * scale)), int(round(7 * scale)), LEAF5, seed + 1)
            draw_canopy(img, bx + int(round(8 * scale)), cy + 3, int(round(10 * scale)), int(round(6 * scale)), LEAF5, seed + 2)
            draw_canopy(img, bx, cy - int(round(3 * scale)), int(round(13 * scale)), int(round(8 * scale)), LEAF5, seed + 3)

    def draw_stilt_hut(img: Image.Image, cx: int, by: int, scale: float = 1.0, lantern: bool = True) -> None:
        rx = int(round(14 * scale))
        ry = int(round(7 * scale))
        stilt_h = int(round(12 * scale))
        # 水下影与浪花
        draw_water_shadow_and_foam(img, cx, by + 3, rx + 2, ry + 2)
        # 四根深入海水的木高脚支柱
        for sx_o, sy_o in ((-rx + 3, 1), (rx - 3, 1), (0, ry - 1), (0, -ry + 2)):
            px = cx + sx_o
            py = by + sy_o
            for dz in range(stilt_h + 2):
                put(img, px, py - dz, PAL["wood_m"])
                put(img, px + 1, py - dz, PAL["wood_d"])
            put(img, px - 1, py + 1, PAL["water_p"])
            put(img, px + 2, py + 1, PAL["water_h"])
        # 架空木平台
        deck_y = by - stilt_h
        draw_iso_box(img, cx, deck_y, rx + 2, ry + 1, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 201)
        # 竹木小屋主体
        wall_h = int(round(11 * scale))
        draw_iso_box(img, cx, deck_y - 2, int(round(rx * 0.78)), int(round(ry * 0.78)), wall_h, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 202)
        # 暖光木窗
        put(img, cx - int(round(4 * scale)), deck_y - 7, PAL["gold_h"])
        put(img, cx - int(round(3 * scale)), deck_y - 7, PAL["snow"])
        put(img, cx + int(round(4 * scale)), deck_y - 7, PAL["gold_l"])
        # 茅草坡屋顶（向下压入屋墙 2px 零缝隙）
        draw_gable_roof(img, cx, deck_y - wall_h, int(round(rx * 0.96)), int(round(ry * 0.96)), int(round(10 * scale)), THATCH_L, THATCH_R, THATCH_H, upturn=True)
        # 屋檐暖光灯笼
        if lantern:
            lx = cx - rx + 2
            ly = deck_y - wall_h + 4
            put(img, lx, ly, PAL["wood_d"])
            put(img, lx, ly + 1, PAL["gold_h"])
            put(img, lx, ly + 2, PAL["snow"])

    def draw_egret(img: Image.Image, ex: int, ey: int, flying: bool = False, facing: int = 1) -> None:
        if flying:
            # 展翅白鹭（保持在树冠高度带内，不造成纵向透明断层）
            draw_line(img, ex - 4, ey - 2, ex, ey, PAL["snow"])
            draw_line(img, ex, ey, ex + 4, ey - 2, PAL["snow"])
            put(img, ex - 2, ey - 1, PAL["ivory_m"])
            put(img, ex + 2, ey - 1, PAL["ivory_m"])
            put(img, ex + facing * 2, ey + 1, PAL["gold_m"])
        else:
            # 优雅伫立的白鹭
            put(img, ex, ey, PAL["obs_m"])
            put(img, ex, ey - 1, PAL["obs_m"])
            put(img, ex - 1, ey - 2, PAL["ivory_m"])
            put(img, ex, ey - 2, PAL["snow"])
            put(img, ex + 1, ey - 2, PAL["snow"])
            put(img, ex + facing, ey - 3, PAL["snow"])
            put(img, ex + facing, ey - 4, PAL["snow"])
            put(img, ex + facing * 2, ey - 4, PAL["gold_m"])

    # S1: 气根探水
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_mangrove_tree(s1, CX - 4, CY + 6, 0.72, 211, foliage=True)
    draw_mangrove_tree(s1, CX + 14, CY + 10, 0.48, 212, foliage=False)

    # S2: 翠绿林冠
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_mangrove_tree(s2, CX - 20, CY + 2, 0.85, 213, foliage=True)
    draw_mangrove_tree(s2, CX + 16, CY + 4, 0.92, 214, foliage=True)
    draw_mangrove_tree(s2, CX - 2, CY + 10, 1.0, 215, foliage=True)

    # S3: 水上高脚木屋
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_mangrove_tree(s3, CX - 30, CY, 0.95, 216, foliage=True)
    draw_mangrove_tree(s3, CX + 30, CY + 2, 0.9, 217, foliage=True)
    draw_stilt_hut(s3, CX + 2, CY + 6, 1.0, lantern=True)
    # 木栈道与渔篓
    draw_iso_box(s3, CX - 16, CY + 4, 9, 4, 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 218)
    put(s3, CX - 18, CY + 1, PAL["sand_m"])
    put(s3, CX - 17, CY + 1, PAL["sand_h"])
    draw_egret(s3, CX - 26, CY - 16, flying=False, facing=1)

    # S4: 白鹭红树水乡
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 后排繁茂红树林群
    draw_mangrove_tree(s4, CX - 42, CY - 4, 0.95, 220, foliage=True)
    draw_mangrove_tree(s4, CX + 2, CY - 12, 1.05, 221, foliage=True)
    draw_mangrove_tree(s4, CX + 44, CY - 2, 0.92, 222, foliage=True)
    # 双子高脚木屋 + 连接木桥！
    draw_stilt_hut(s4, CX - 16, CY + 4, 1.06, lantern=True)
    # 连接双屋的高架木栈桥
    draw_iso_box(s4, CX + 6, CY - 4, 10, 4, 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 223)
    draw_stilt_hut(s4, CX + 24, CY + 10, 0.88, lantern=True)
    # 前排探水红树与伸向海面的木码头 + 小渔船
    draw_mangrove_tree(s4, CX - 38, CY + 14, 0.72, 224, foliage=True)
    draw_iso_box(s4, CX - 2, CY + 14, 10, 5, 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 225)
    # 停泊在码头边的木渔舟
    draw_water_shadow_and_foam(s4, CX + 8, CY + 24, 10, 4)
    _ellipse(s4, CX + 8, CY + 22, 8, 3, lambda x, y, nx, ny: PAL["wood_d"] if ny > 0.3 else (PAL["wood_h"] if nx < 0 else PAL["wood_m"]))
    # 4 只优雅白鹭（屋顶伫立 + 林冠间振翅飞翔，零断层！）
    draw_egret(s4, CX - 16, CY - 28, flying=False, facing=1)
    draw_egret(s4, CX + 42, CY - 18, flying=False, facing=-1)
    draw_egret(s4, CX + 6, CY - 24, flying=True, facing=1)
    draw_egret(s4, CX - 32, CY - 20, flying=True, facing=-1)

    base = "/assets/landmarks/coast/mangrove-stilt-houses"
    return save_landmark(
        pub / "coast/mangrove-stilt-houses",
        [s1, s2, s3, s4],
        {
            "id": "mangrove-stilt-houses",
            "name": "红树林高脚屋",
            "subtitle": "气根探水 → 翠绿林冠 → 水上高脚木屋 → 白鹭红树水乡",
            "theme": "coast",
            "medium": "coast",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "气根探水", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "翠绿林冠", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "水上高脚木屋", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -12, "dy": -12, "color": "#ffe28a"}]},
                {
                    "stage": 4,
                    "label": "白鹭红树水乡",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -28, "dy": -14, "color": "#ffe89a"},
                        {"dx": 14, "dy": -6, "color": "#ffe28a"},
                    ],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 48, "ry": 14, "count": 7, "color": "#96e8ff"},
                        {"type": "fireflies", "dx": 0, "dy": -12, "rx": 50, "ry": 22, "count": 12, "color": "#ffe89a"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. COAST: 冲浪小屋与巨浪 (surf-shack-barrel-wave)
# =============================================================================
def craft_surf_shack_barrel_wave(pub: Path) -> dict:
    """滨海：冲浪小屋与巨浪：沙滩木棚 → 冲浪板架 → 碧海浪头 → 巨浪浪管冲浪（wantsShoreEdge）"""
    W, H = 176, 136
    CX, CY = 88, 92

    TEAL_TOP = ((112, 214, 212, 255), (76, 184, 188, 255))
    TEAL_L = ((88, 196, 198, 255), (56, 152, 162, 255))
    TEAL_R = ((52, 140, 152, 255), (34, 102, 118, 255))
    THATCH_L = (218, 174, 92, 255)
    THATCH_R = (168, 124, 58, 255)
    THATCH_H = (246, 214, 134, 255)

    WAVE_XD = (24, 92, 128, 255)
    WAVE_D = (38, 134, 168, 255)
    WAVE_M = (64, 184, 208, 255)
    WAVE_L = (122, 226, 236, 255)
    WAVE_H = (218, 248, 254, 255)

    def draw_surfboard(img: Image.Image, bx: int, by: int, h: int, col_main: RGBA, col_stripe: RGBA) -> None:
        for dz in range(h):
            t = dz / max(1, h - 1)
            hw = 2 if (0.15 < t < 0.78) else 1
            for dx in range(-hw, hw + 1):
                c = col_stripe if dx == 0 else col_main
                put(img, bx + dx, by - dz, c)
        put(img, bx, by - h, col_stripe)

    def draw_beach_umbrella(img: Image.Image, cx: int, by: int) -> None:
        draw_ground_shadow(img, cx + 2, by + 2, 10, 4, SAND_SHAD)
        for dz in range(13):
            put(img, cx, by - dz, PAL["wood_h"])
        for dy in range(-5, 3):
            for dx in range(-10, 11):
                d = math.hypot(dx / 10.0, (dy + 1) / 5.5)
                if d <= 1.0 and dy <= 1:
                    stripe = ((dx + 12) // 4) % 2 == 0
                    c = PAL["cloth_h"] if (stripe and dy < 0) else (PAL["cloth_m"] if stripe else PAL["snow"])
                    put(img, cx + dx, by - 13 + dy, c)

    def draw_surf_shack(img: Image.Image, cx: int, by: int, expanded: bool = False, neon: bool = False) -> None:
        draw_ground_shadow(img, cx, by + 5, 26 if expanded else 18, 10 if expanded else 7, SAND_SHAD)
        # 木质海滩露台
        draw_iso_box(img, cx, by + 2, 18 if expanded else 13, 9 if expanded else 6, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 301)
        # 热带蓝绿彩绘木棚主体
        rx = 14 if expanded else 10
        ry = 7 if expanded else 5
        draw_iso_box(img, cx, by - 1, rx, ry, 12, TEAL_TOP, TEAL_L, TEAL_R, WAVE_XD, 302)
        # 营业窗口与暖光吧台
        for dz in range(5):
            for dx in range(-5, 2):
                put(img, cx - rx // 2 + dx + 2, by - 5 - dz, PAL["gold_h"] if dz < 3 else PAL["wood_d"])
        # 棕榈茅草斜顶（向下压入屋顶 2px 零缝隙）
        draw_gable_roof(img, cx, by - 12, rx + 3, ry + 2, 9, THATCH_L, THATCH_R, THATCH_H, upturn=True)
        # 发光海滩霓虹灯牌（紧贴屋檐）
        if neon:
            for dx in range(-6, 7):
                put(img, cx + dx, by - 14, PAL["tech_h"] if dx % 2 == 0 else PAL["sakura_h"])
                put(img, cx + dx, by - 13, PAL["tech_m"])

    def draw_barrel_wave(img: Image.Image, cx: int, by: int, scale: float, has_surfer: bool = False) -> None:
        """
        极具视觉张力的 3D 卷曲半透明碧绿巨浪浪管（Barrel Wave）+ 浪管内冲浪手！
        """
        # 底部与真实海面融合的浪花影
        draw_water_shadow_and_foam(img, cx + int(round(4 * scale)), by + 5, int(round(28 * scale)), int(round(10 * scale)))
        # 1. 卷曲浪墙主体（沿平滑连续 C 形弧线从海底卷起，无任何水平断层！）
        w_span = int(round(28 * scale))
        h_wave = int(round(32 * scale))
        for i in range(w_span + 1):
            u = i / max(1, w_span)  # 0=左前浪口, 1=右后浪尾
            x_base = cx - int(round(8 * scale)) + int(round(u * 28 * scale))
            y_base = by + int(round(5 * scale)) - int(round(u * 7 * scale))
            local_h = int(round(h_wave * (0.96 - u * 0.22)))
            for dz in range(local_h + 1):
                v = dz / max(1, local_h)  # 0=浪底, 1=卷顶
                # 连续平滑 C 形浪管弯曲（底部为 0，顶部自然前探翻卷）
                curl_x = -int(round((v ** 1.65) * 16 * scale))
                px = x_base + curl_x
                py = y_base - dz
                # 浪壁层次：浪管内侧深海蓝、中段半透明碧青、顶唇透光浅绿 + 浪尖白沫！
                if v > 0.86:
                    c = PAL["snow"] if (i + dz) % 2 == 0 else WAVE_H
                elif v > 0.64:
                    c = WAVE_L if u < 0.72 else WAVE_M
                elif u < 0.30 and 0.14 < v < 0.72:
                    c = WAVE_XD if v < 0.48 else WAVE_D
                elif v > 0.28:
                    c = WAVE_M if (px + py) % 4 != 0 else WAVE_L
                else:
                    c = WAVE_D
                for ox in (0, 1, 2):
                    put(img, px + ox, py, c)

        # 2. 浪唇向前甩出的洁白飞沫卷帘（平滑衔接浪顶前缘）
        lip_x = cx - int(round(24 * scale))
        lip_y = by - int(round(26 * scale))
        for k in range(int(round(14 * scale))):
            t = k / max(1, 14 * scale)
            fx = lip_x - int(round(t * 7 * scale))
            fy = lip_y + int(round(t * t * 14 * scale))
            put(img, fx, fy, PAL["snow"])
            put(img, fx + 1, fy, WAVE_H)
            put(img, fx + 2, fy + 1, PAL["snow"])

        # 3. 浪底翻涌的厚实白色碎浪花
        for dx in range(-int(round(24 * scale)), int(round(22 * scale))):
            fy = by + int(round(4 * scale + math.sin(dx * 0.35) * 2))
            put(img, cx + dx, fy, PAL["snow"] if dx % 2 == 0 else WAVE_H)
            put(img, cx + dx, fy + 1, WAVE_L)

        # 4. 浪管内部乘风破浪的迷你像素冲浪手！
        if has_surfer:
            sx = cx - int(round(11 * scale))
            sy = by - int(round(3 * scale))
            # 亮黄/珊瑚红冲浪板 + 白色尾迹水花
            draw_line(img, sx - 6, sy + 2, sx + 4, sy - 1, PAL["gold_h"])
            draw_line(img, sx - 5, sy + 3, sx + 3, sy, PAL["cloth_h"])
            put(img, sx + 5, sy - 1, PAL["snow"])
            put(img, sx + 7, sy - 2, WAVE_H)
            # 压低重心张开双臂保持平衡的冲浪手
            put(img, sx - 1, sy, (44, 42, 54, 255))
            put(img, sx + 1, sy - 1, (44, 42, 54, 255))
            put(img, sx, sy - 2, PAL["cloth_h"])
            put(img, sx, sy - 3, PAL["cloth_h"])
            put(img, sx - 2, sy - 3, PAL["sand_p"])
            put(img, sx + 2, sy - 4, PAL["sand_p"])
            put(img, sx, sy - 5, PAL["sand_p"])

    # S1: 沙滩木棚
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_surf_shack(s1, CX - 6, CY + 4, expanded=False, neon=False)

    # S2: 冲浪板架
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_surf_shack(s2, CX - 14, CY + 2, expanded=True, neon=False)
    # 冲浪板木架 + 4 块彩色条纹冲浪板
    draw_line(s2, CX + 6, CY + 4, CX + 28, CY + 4, PAL["wood_m"])
    draw_surfboard(s2, CX + 10, CY + 8, 15, PAL["cloth_h"], PAL["snow"])
    draw_surfboard(s2, CX + 15, CY + 9, 16, PAL["gold_l"], PAL["tech_m"])
    draw_surfboard(s2, CX + 20, CY + 8, 15, PAL["sakura_m"], PAL["snow"])
    draw_surfboard(s2, CX + 25, CY + 9, 14, PAL["tech_m"], PAL["gold_h"])
    draw_beach_umbrella(s2, CX - 36, CY + 12)
    # 提基火把
    draw_brazier(s2, CX + 2, CY + 14, lit=True)

    # S3: 碧海浪头
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_surf_shack(s3, CX - 26, CY, expanded=True, neon=False)
    draw_surfboard(s3, CX - 4, CY + 6, 15, PAL["cloth_h"], PAL["snow"])
    draw_surfboard(s3, CX + 1, CY + 7, 15, PAL["gold_l"], PAL["tech_m"])
    draw_surfboard(s3, CX + 6, CY + 6, 14, PAL["sakura_m"], PAL["snow"])
    draw_beach_umbrella(s3, CX - 46, CY + 10)
    draw_barrel_wave(s3, CX + 28, CY + 8, 0.72, has_surfer=False)

    # S4: 巨浪浪管冲浪
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_palm(s4, CX - 56, CY + 4, 24, -1)
    draw_surf_shack(s4, CX - 30, CY - 2, expanded=True, neon=True)
    # 5 块缤纷条纹冲浪板架
    draw_line(s4, CX - 12, CY + 3, CX + 8, CY + 3, PAL["wood_m"])
    draw_surfboard(s4, CX - 10, CY + 7, 15, PAL["cloth_h"], PAL["snow"])
    draw_surfboard(s4, CX - 5, CY + 8, 16, PAL["gold_l"], PAL["tech_m"])
    draw_surfboard(s4, CX, CY + 7, 15, PAL["sakura_m"], PAL["snow"])
    draw_surfboard(s4, CX + 5, CY + 8, 14, PAL["neon_g"], PAL["gold_h"])
    draw_beach_umbrella(s4, CX - 46, CY + 14)
    draw_brazier(s4, CX - 18, CY + 15, lit=True)
    # 绝对视觉奇观：海侧磅礴卷起的半透明巨浪浪管 + 冲浪手！
    draw_barrel_wave(s4, CX + 32, CY + 10, 1.12, has_surfer=True)
    draw_sparkle(s4, CX + 10, CY - 20, PAL["snow"], WAVE_H)

    base = "/assets/landmarks/coast/surf-shack-barrel-wave"
    return save_landmark(
        pub / "coast/surf-shack-barrel-wave",
        [s1, s2, s3, s4],
        {
            "id": "surf-shack-barrel-wave",
            "name": "冲浪小屋与巨浪",
            "subtitle": "沙滩木棚 → 冲浪板架 → 碧海浪头 → 巨浪浪管冲浪",
            "theme": "coast",
            "medium": "coast",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.37,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "沙滩木棚", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "冲浪板架", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 2, "dy": 10, "color": "#ffbc48"}]},
                {"stage": 3, "label": "碧海浪头", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -28, "dy": -6, "color": "#ffe28a"}]},
                {
                    "stage": 4,
                    "label": "巨浪浪管冲浪",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -30, "dy": -16, "color": "#9cf4ff"},
                        {"dx": -18, "dy": 11, "color": "#ffbc48"},
                    ],
                    "animFx": [
                        {"type": "waterfall_spray", "dx": 20, "dy": -14, "height": 26, "width": 10},
                        {"type": "swimming_fish", "dx": 24, "dy": 16, "rx": 34, "ry": 12, "count": 6, "color": "#a8f4ff"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 4. COAST: 海鹦悬崖 (puffin-sea-cliff)
# =============================================================================
def craft_puffin_sea_cliff(pub: Path) -> dict:
    """滨海：海鹦悬崖：海岸岩壁 → 绿茵崖顶 → 海鹦巢洞 → 海鹦满崖起飞"""
    W, H = 168, 140
    CX, CY = 84, 96

    RK_XD = (44, 46, 56, 255)
    RK_D = (68, 72, 86, 255)
    RK_M = (98, 104, 120, 255)
    RK_L = (134, 142, 158, 255)

    def draw_cliff_mass(
        img: Image.Image,
        cx: int,
        by: int,
        rx: int,
        ry: int,
        h: int,
        grassy: bool = True,
        seed: int = 1,
    ) -> None:
        """嶙峋锯齿棱角海岸玄武岩峭壁 + 底部浪花 + 可选翠绿野花崖顶（拒绝圆筒感！）"""
        draw_water_shadow_and_foam(img, cx, by + 3, rx + 5, ry + 3)

        def jag_profile(nx: float, t_z: float) -> float:
            # 用多频三角波制造峻峭折面与天然岩棱
            facet = 0.88 + 0.14 * math.cos(nx * 5.2 + seed) + 0.08 * math.sin(nx * 9.5 + t_z * 4.0)
            return max(0.65, facet)

        for dz in range(h):
            t = dz / max(1, h - 1)
            # 底部宽厚扎根海面，向上微收并带阶梯岩台
            taper = 1.06 - t * 0.22 + (0.04 if (dz // 7) % 2 == 0 else -0.02)
            crx = max(4, int(round(rx * taper)))
            cry = max(2, int(round(ry * taper)))
            for dx in range(-crx, crx + 1):
                nx = dx / max(1, crx)
                jp = jag_profile(nx, t)
                v_bot = int(round(math.sqrt(max(0.0, 1.0 - nx * nx)) * cry * jp))
                py = by + v_bot - dz
                # 岩层横向节理与垂直棱脊裂隙
                strata = (dz % 7 == 0)
                vert_crack = abs(dx + (seed * 3) % 7 - 3) % 9 == 0
                if dz <= 2:
                    c = PAL["snow"] if (dx + dz) % 3 == 0 else PAL["water_h"]
                elif vert_crack:
                    c = RK_XD
                elif dx < -crx * 0.2:
                    c = RK_M if strata else RK_L
                elif dx < crx * 0.3:
                    c = RK_D if strata else RK_M
                else:
                    c = RK_XD if strata else RK_D
                put(img, cx + dx, py, c)
        # 顶面：锯齿岩顶或繁茂翠绿野花草甸
        ty = by - h
        top_rx = max(4, int(round(rx * 0.86)))
        top_ry = max(2, int(round(ry * 0.86)))
        for dy in range(-top_ry, top_ry + 1):
            for dx in range(-top_rx, top_rx + 1):
                nx = dx / max(1, top_rx)
                ny = dy / max(1, top_ry)
                d = math.hypot(nx, ny)
                jp = jag_profile(nx, 1.0)
                if d <= jp:
                    n = hash2(dx, dy, seed)
                    if grassy:
                        if n > 0.91:
                            c = PAL["gold_h"] if (dx + dy) % 2 == 0 else PAL["snow"]
                        elif dx < 0 and dy < 0:
                            c = PAL["leaf_p"] if n > 0.4 else PAL["leaf_h"]
                        elif d > jp * 0.78:
                            c = PAL["pine_l"]
                        else:
                            c = PAL["leaf_l"] if n > 0.3 else PAL["leaf_m"]
                    else:
                        c = RK_L if (dx < 0 and n > 0.35) else RK_M
                    put(img, cx + dx, ty + dy, c)
        # 崖顶垂下的锯齿翠绿草唇（无缝包覆岩顶）
        if grassy:
            for dx in range(-top_rx, top_rx + 1):
                nx = dx / max(1, top_rx)
                jp = jag_profile(nx, 1.0)
                edge_y = ty + int(round(math.sqrt(max(0.0, 1.0 - nx * nx)) * top_ry * jp))
                hang = 2 + int(hash2(dx, seed, 9) * 3)
                for k in range(hang):
                    put(img, cx + dx, edge_y + k, PAL["leaf_m"] if k == 0 else PAL["pine_l"])

    def draw_burrow(img: Image.Image, bx: int, by: int) -> None:
        _ellipse(img, bx, by, 3.0, 2.0, lambda x, y, nx, ny: (22, 24, 32, 255) if (nx * nx + ny * ny) < 0.65 else PAL["wood_d"])

    def draw_puffin(img: Image.Image, px: int, py: int, facing: int = 1, flying: bool = False) -> None:
        """高辨识度黑白海鹦 + 标志性鲜艳橙红三角喙！"""
        BLK = (30, 32, 42, 255)
        BEAK = (248, 108, 34, 255)
        if flying:
            # 振翅起飞的海鹦
            draw_line(img, px - 4, py - 2, px, py, BLK)
            draw_line(img, px, py, px + 4, py - 2, BLK)
            put(img, px, py + 1, PAL["snow"])
            put(img, px + facing, py, PAL["snow"])
            put(img, px + facing * 2, py, BEAK)
        else:
            # 憨态可掬的立姿海鹦：小橙脚 + 洁白圆肚 + 乌黑背羽 + 白脸颊 + 鲜橙喙
            put(img, px - 1, py, BEAK)
            put(img, px + 1, py, BEAK)
            for dy in (-1, -2, -3):
                put(img, px, py + dy, PAL["snow"])
                put(img, px + facing, py + dy, PAL["snow"])
                put(img, px - facing, py + dy, BLK)
            # 头部与醒目橙喙
            put(img, px - facing, py - 4, BLK)
            put(img, px, py - 4, PAL["snow"])
            put(img, px + facing, py - 4, BLK)
            put(img, px, py - 5, BLK)
            put(img, px + facing * 2, py - 4, BEAK)
            put(img, px + facing * 2, py - 3, PAL["gold_h"])

    # S1: 海岸岩壁
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cliff_mass(s1, CX - 4, CY + 6, 26, 12, 24, grassy=False, seed=401)

    # S2: 绿茵崖顶
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cliff_mass(s2, CX - 8, CY + 6, 30, 14, 32, grassy=True, seed=402)
    draw_cliff_mass(s2, CX + 22, CY + 12, 13, 6, 14, grassy=True, seed=403)

    # S3: 海鹦巢洞
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cliff_mass(s3, CX - 10, CY + 6, 34, 15, 38, grassy=True, seed=404)
    draw_cliff_mass(s3, CX + 24, CY + 12, 16, 8, 20, grassy=True, seed=405)
    # 崖面巢洞
    for bx, by in ((-22, -22), (-6, -18), (8, -24)):
        draw_burrow(s3, CX + bx, CY + by)
    # 4 只可爱海鹦
    draw_puffin(s3, CX - 20, CY - 34, facing=1)
    draw_puffin(s3, CX - 4, CY - 36, facing=1)
    draw_puffin(s3, CX + 10, CY - 30, facing=-1)
    draw_puffin(s3, CX + 24, CY - 9, facing=-1)

    # S4: 海鹦满崖起飞
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 主悬崖高地（偏后左） + 独立海岸巨岩柱（前右）
    draw_cliff_mass(s4, CX - 16, CY + 4, 38, 17, 46, grassy=True, seed=406)
    draw_cliff_mass(s4, CX - 42, CY + 14, 18, 9, 22, grassy=True, seed=407)
    draw_cliff_mass(s4, CX + 34, CY + 10, 18, 9, 36, grassy=True, seed=408)
    # 崖壁巢洞群
    for bx, by in ((-30, -28), (-16, -24), (-2, -30), (30, -16)):
        draw_burrow(s4, CX + bx, CY + by)
    # 6 只立姿海鹦占领悬崖与岩柱
    draw_puffin(s4, CX - 30, CY - 44, facing=1)
    draw_puffin(s4, CX - 14, CY - 46, facing=1)
    draw_puffin(s4, CX - 2, CY - 42, facing=1)
    draw_puffin(s4, CX - 44, CY - 10, facing=1)
    draw_puffin(s4, CX + 30, CY - 28, facing=-1)
    draw_puffin(s4, CX + 39, CY - 26, facing=-1)
    # 4 只海鹦成群振翅掠过悬崖与海柱之间（全部位于悬崖高度带内，确保 0 纵向透明断层！）
    draw_puffin(s4, CX + 10, CY - 38, facing=1, flying=True)
    draw_puffin(s4, CX + 18, CY - 30, facing=1, flying=True)
    draw_puffin(s4, CX + 6, CY - 20, facing=1, flying=True)
    draw_puffin(s4, CX + 16, CY - 12, facing=-1, flying=True)

    base = "/assets/landmarks/coast/puffin-sea-cliff"
    return save_landmark(
        pub / "coast/puffin-sea-cliff",
        [s1, s2, s3, s4],
        {
            "id": "puffin-sea-cliff",
            "name": "海鹦悬崖",
            "subtitle": "海岸岩壁 → 绿茵崖顶 → 海鹦巢洞 → 海鹦满崖起飞",
            "theme": "coast",
            "medium": "coast",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "海岸岩壁", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "绿茵崖顶", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "海鹦巢洞", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "海鹦满崖起飞",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "animFx": [
                        {"type": "drifting_clouds", "dx": 0, "dy": -46, "span": 66, "count": 3},
                        {"type": "waterfall_spray", "dx": 18, "dy": 6, "height": 14, "width": 14},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 5. COAST: 摩艾石像海岸 (moai-statue-coast)
# =============================================================================
def craft_moai_statue_coast(pub: Path) -> dict:
    """滨海：摩艾石像海岸：倒伏巨石 → 孤立石像 → 海岸石像阵 → 红帽摩艾圣坛"""
    W, H = 174, 138
    CX, CY = 87, 94

    TUF_XD = (74, 72, 66, 255)
    TUF_D = (108, 104, 94, 255)
    TUF_M = (146, 140, 126, 255)
    TUF_L = (182, 176, 158, 255)
    TUF_H = (214, 208, 190, 255)
    AHU_TOP = (TUF_L, TUF_M)
    AHU_L = (TUF_M, TUF_D)
    AHU_R = (TUF_D, TUF_XD)

    PUK_D = (116, 40, 30, 255)
    PUK_M = (164, 58, 42, 255)
    PUK_L = (204, 84, 56, 255)
    PUK_H = (234, 122, 86, 255)

    def draw_grass_tuft(img: Image.Image, gx: int, gy: int) -> None:
        put(img, gx - 1, gy, PAL["leaf_m"])
        put(img, gx, gy - 1, PAL["leaf_l"])
        put(img, gx + 1, gy, PAL["leaf_h"])

    def draw_moai(
        img: Image.Image,
        cx: int,
        by: int,
        scale: float = 1.0,
        has_pukao: bool = False,
        coral_eyes: bool = False,
    ) -> None:
        """
        经典 3/4 等距复活节岛摩艾巨石像（朝向左前凝视）：
        - 宽阔倾斜石肩与半身躯干（稳稳座落于石台，零缝隙）
        - 修长方峻面容：高耸厚眉骨、深凹眼窝、笔直长鼻梁、紧抿薄唇、刚毅下颌、长耳垂
        - 可选红岩发髻石帽 (Pukao) 与发光白珊瑚眼！
        """
        w = max(5, int(round(8.5 * scale)))
        h_body = max(8, int(round(13 * scale)))
        h_head = max(14, int(round(24 * scale)))
        total_h = h_body + h_head

        # 1. 下半截石肩与躯干（微微前倾，上窄下宽）
        for dz in range(h_body):
            t = dz / max(1, h_body - 1)
            hw_l = int(round(w * (1.28 - t * 0.25)))
            hw_r = int(round(w * (1.15 - t * 0.22)))
            for dx in range(-hw_l, hw_r + 1):
                if dx < -hw_l * 0.35:
                    c = TUF_L
                elif dx < hw_r * 0.3:
                    c = TUF_M
                else:
                    c = TUF_D if dx < hw_r else TUF_XD
                put(img, cx + dx, by - dz, c)

        # 2. 修长雕塑摩艾头部（向左微倾，正面略偏左，右侧留出立体耳垂与暗面）
        head_base = by - h_body + 2
        for dz in range(h_head):
            t = dz / max(1, h_head - 1)  # 0=下巴, 1=头顶
            # 下巴略宽、额头微收
            hw_l = int(round(w * (0.92 - t * 0.22)))
            hw_r = int(round(w * (0.86 - t * 0.14)))
            ox = -int(round(t * 1.8 * scale))
            for dx in range(-hw_l, hw_r + 1):
                px = cx + ox + dx
                py = head_base - dz
                # 3/4 立体面光影：左前受光，右侧背光
                if dx < -hw_l * 0.25:
                    c = TUF_H if t > 0.85 else TUF_L
                elif dx < hw_r * 0.32:
                    c = TUF_M
                else:
                    c = TUF_D if dx < hw_r else TUF_XD
                put(img, px, py, c)

        # 3. 标志性面部五官雕刻（眉弓、眼窝、长鼻、嘴唇、长耳）
        brow_y = head_base - int(round(h_head * 0.78))
        eye_y = head_base - int(round(h_head * 0.68))
        nose_bot = head_base - int(round(h_head * 0.34))
        mouth_y = head_base - int(round(h_head * 0.18))
        face_x = cx - int(round(3.2 * scale))

        # 突出厚眉骨（受光高光 + 下方深阴影）
        for dx in range(-int(round(4.5 * scale)), int(round(3.5 * scale)) + 1):
            put(img, face_x + dx, brow_y, TUF_H)
            put(img, face_x + dx, brow_y + 1, TUF_XD)
            put(img, face_x + dx, brow_y + 2, TUF_XD)
        # 深凹眼窝与可选白珊瑚眼
        for ex_o in (-int(round(2.4 * scale)), int(round(1.4 * scale))):
            put(img, face_x + ex_o, eye_y, PAL["snow"] if coral_eyes else TUF_XD)
            put(img, face_x + ex_o + 1, eye_y, (36, 32, 38, 255) if coral_eyes else TUF_D)
        # 笔直突出的立体长鼻梁（左亮右暗）
        for py in range(brow_y + 1, nose_bot + 1):
            put(img, face_x - 1, py, TUF_H)
            put(img, face_x, py, TUF_L)
            put(img, face_x + 1, py, TUF_D)
        put(img, face_x - 2, nose_bot, TUF_M)
        put(img, face_x + 1, nose_bot + 1, TUF_XD)
        # 威严紧抿的薄唇与下巴暗线
        for dx in range(-int(round(2.5 * scale)), int(round(2.0 * scale)) + 1):
            put(img, face_x + dx, mouth_y, TUF_XD)
            put(img, face_x + dx, mouth_y - 1, TUF_H)
        # 右侧面垂长耳轮廓
        ear_x = cx + int(round(3.2 * scale))
        for py in range(eye_y, nose_bot + 2):
            put(img, ear_x, py, TUF_L)
            put(img, ear_x + 1, py, TUF_XD)

        # 4. 标志性红色火山渣发髻石帽 (Pukao)，向下压入头顶 2px 零缝隙！
        if has_pukao:
            top_y = head_base - h_head + 2
            prx = max(4, int(round(w * 0.85)))
            ph = max(5, int(round(7.5 * scale)))
            p_cx = cx - int(round(1.8 * scale))
            for dz in range(ph):
                for dx in range(-prx, prx + 1):
                    nx = dx / max(1, prx)
                    c = PUK_H if (nx < -0.35 and dz > ph // 2) else (PUK_L if nx < 0.05 else (PUK_M if nx < 0.55 else PUK_D))
                    put(img, p_cx + dx, top_y - dz, c)
            # 帽顶圆发髻
            _ellipse(img, p_cx, top_y - ph, max(2, prx * 0.55), max(1, ph * 0.35), lambda x, y, nx, ny: PUK_H if nx < 0 else PUK_M)

    # S1: 倒伏巨石
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s1, CX, CY + 6, 30, 12, SAND_SHAD)
    draw_iso_box(s1, CX + 4, CY + 6, 24, 11, 6, AHU_TOP, AHU_L, AHU_R, TUF_XD, 501)
    # 半埋倒伏的火山岩巨石胚
    draw_iso_box(s1, CX - 6, CY + 2, 14, 6, 6, AHU_TOP, AHU_L, AHU_R, TUF_XD, 502)
    draw_grass_tuft(s1, CX - 22, CY + 8)
    draw_grass_tuft(s1, CX + 22, CY + 10)

    # S2: 孤立石像
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s2, CX, CY + 8, 36, 14, SAND_SHAD)
    draw_iso_box(s2, CX, CY + 8, 30, 13, 8, AHU_TOP, AHU_L, AHU_R, TUF_XD, 503)
    draw_moai(s2, CX - 2, CY + 2, scale=1.08, has_pukao=False, coral_eyes=False)
    for gx, gy in ((-28, 10), (-18, 14), (24, 10), (30, 6)):
        draw_grass_tuft(s2, CX + gx, CY + gy)

    # S3: 海岸石像阵
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s3, CX, CY + 10, 48, 19, SAND_SHAD)
    draw_iso_box(s3, CX, CY + 10, 42, 18, 9, AHU_TOP, AHU_L, AHU_R, TUF_XD, 504)
    # 3 尊高低错落的石像沿阿胡石台列阵
    draw_moai(s3, CX - 22, CY - 2, scale=0.88, has_pukao=False, coral_eyes=False)
    draw_moai(s3, CX + 2, CY + 2, scale=1.12, has_pukao=False, coral_eyes=False)
    draw_moai(s3, CX + 24, CY + 8, scale=0.92, has_pukao=False, coral_eyes=False)
    _draw_palm(s3, CX - 42, CY + 8, 22, -1)
    for gx, gy in ((-32, 16), (-10, 18), (16, 18), (36, 12)):
        draw_grass_tuft(s3, CX + gx, CY + gy)

    # S4: 红帽摩艾圣坛
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s4, CX, CY + 12, 60, 24, SAND_SHAD)
    # 两侧摇曳海岸棕榈
    _draw_palm(s4, CX - 52, CY + 6, 25, -1)
    _draw_palm(s4, CX + 54, CY + 8, 22, 1)
    # 双层宏伟阿胡巨石祭坛平台
    draw_iso_box(s4, CX, CY + 12, 50, 21, 9, AHU_TOP, AHU_L, AHU_R, TUF_XD, 505)
    draw_iso_box(s4, CX + 2, CY + 4, 42, 16, 6, AHU_TOP, AHU_L, AHU_R, TUF_XD, 506)
    # 4 尊戴着标志性红岩发髻石帽 (Pukao) 与白珊瑚眼的摩艾巨像！
    draw_moai(s4, CX - 30, CY - 6, scale=0.90, has_pukao=True, coral_eyes=True)
    draw_moai(s4, CX - 10, CY - 2, scale=1.14, has_pukao=True, coral_eyes=True)
    draw_moai(s4, CX + 12, CY + 2, scale=1.22, has_pukao=True, coral_eyes=True)
    draw_moai(s4, CX + 34, CY + 8, scale=0.94, has_pukao=True, coral_eyes=True)
    # 坛前点燃的 3 座仪式火盆与祭祀供石
    draw_brazier(s4, CX - 34, CY + 14, lit=True)
    draw_brazier(s4, CX - 4, CY + 22, lit=True)
    draw_brazier(s4, CX + 28, CY + 22, lit=True)
    for gx, gy in ((-44, 14), (-22, 20), (12, 24), (44, 16)):
        draw_grass_tuft(s4, CX + gx, CY + gy)

    base = "/assets/landmarks/coast/moai-statue-coast"
    return save_landmark(
        pub / "coast/moai-statue-coast",
        [s1, s2, s3, s4],
        {
            "id": "moai-statue-coast",
            "name": "摩艾石像海岸",
            "subtitle": "倒伏巨石 → 孤立石像 → 海岸石像阵 → 红帽摩艾圣坛",
            "theme": "coast",
            "medium": "coast",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.37,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "倒伏巨石", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "孤立石像", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "海岸石像阵", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "红帽摩艾圣坛",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -34, "dy": 10, "color": "#ffbc48"},
                        {"dx": -4, "dy": 18, "color": "#ffbc48"},
                        {"dx": 28, "dy": 18, "color": "#ffbc48"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -34, "dy": 6, "seed": 509},
                        {"type": "fireflies", "dx": 0, "dy": -16, "rx": 52, "ry": 24, "count": 12, "color": "#ffe28a"},
                    ],
                },
            ],
        },
    )


def build_pack_batch5_coast(pub: Path) -> list[dict]:
    return [
        craft_santorini_cliff_town(pub),
        craft_mangrove_stilt_houses(pub),
        craft_surf_shack_barrel_wave(pub),
        craft_puffin_sea_cliff(pub),
        craft_moai_statue_coast(pub),
    ]
