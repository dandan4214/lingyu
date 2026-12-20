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

from import_ai_landmark import add_biome_bottom_underglow, draw_biome_foundation_skirt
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

    def draw_rocky_cliff_skirt(img: Image.Image, cx: int, cy: int, rx: int, ry: int, seed: int) -> None:
        """自然扎根滨海地皮的石灰岩碎石基座与羽化沙土过渡（零圆形投影！）"""
        # 1. 外围羽化暖沙与碎岩粒（自然过渡到滨海沙滩/土地，无暗色椭圆阴影）
        for dy in range(-ry - 3, ry + 5):
            for dx in range(-rx - 5, rx + 6):
                # 按等距菱形距离分布，而不是圆形
                d_iso = abs(dx) / max(1, rx + 4) + abs(dy) / max(1, ry + 3)
                if 0.72 <= d_iso <= 1.08:
                    n = hash2(dx, dy, seed)
                    if d_iso > 0.94 and n < 0.62:
                        continue
                    if n > 0.78:
                        c = CLF_L[0] if dx < 0 else CLF_R[0]
                    elif n > 0.45:
                        c = PAL["sand_l"] if dx < 0 else PAL["sand_m"]
                    else:
                        c = PAL["sand_h"]
                    put(img, cx + dx, cy + dy, c)
        # 2. 沿前左/前右底缘错落排布的不规则石灰岩小岩台与礁石块
        boulders = [
            (-rx + 4, 2, 5, 3),
            (-rx // 2, ry // 2 + 2, 6, 3),
            (0, ry + 1, 7, 3),
            (rx // 2, ry // 2 + 2, 6, 3),
            (rx - 4, 2, 5, 3),
        ]
        for idx, (bx_o, by_o, brx, bry) in enumerate(boulders):
            if abs(bx_o) > rx + 2:
                continue
            _ellipse(
                img,
                cx + bx_o,
                cy + by_o,
                brx,
                bry,
                lambda x, y, nx, ny, s=seed + idx: (
                    CLF_TOP[0]
                    if ny < -0.2 and nx < 0.2
                    else (CLF_L[0] if nx < 0 else (CLF_R[0] if ny < 0.45 else CLF_R[1]))
                )
                if (nx * nx + ny * ny + (hash2(x, y, s) - 0.5) * 0.25) <= 1.0
                else None,
            )

    def draw_cliff_base(img: Image.Image, cx: int, cy: int, rx: int, ry: int, h: int, seed: int) -> None:
        """带不规则岩阶与羽化沙土裙边的圣托里尼海岸白崖基座"""
        draw_rocky_cliff_skirt(img, cx, cy + 2, rx, ry, seed + 50)
        draw_iso_box(img, cx, cy, rx, ry, h, CLF_TOP, CLF_L, CLF_R, CLF_R[1], seed)
        # 前缘叠加一圈小岩阶与暖沙碎石咬合，打破生硬直线底边
        for dx in range(-rx + 2, rx - 1, 3):
            v_bot = int(round(ry * (1.0 - abs(dx) / max(1, rx))))
            py = cy + v_bot
            n = hash2(dx, py, seed + 77)
            if n > 0.35:
                put(img, cx + dx, py + 1, CLF_L[1] if dx < 0 else CLF_R[0])
                put(img, cx + dx + 1, py + 1, PAL["sand_m"] if n > 0.65 else CLF_L[0])
                if n > 0.72:
                    put(img, cx + dx, py + 2, PAL["sand_l"])

    # S1: 海岸白崖
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cliff_base(s1, CX - 4, CY + 4, 24, 12, 12, 101)
    draw_iso_box(s1, CX - 8, CY - 6, 16, 8, 8, WHT_TOP, WHT_LEFT, WHT_RIGHT, WHT_D, 102)
    draw_white_stairs(s1, CX + 4, CY - 4, 6, 2, 2)

    # S2: 崖畔白屋
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cliff_base(s2, CX, CY + 6, 32, 15, 13, 103)
    draw_white_cottage(s2, CX - 12, CY - 4, 13, 7, 13, 104, door_side="left", lantern=True)
    draw_white_cottage(s2, CX + 10, CY + 1, 11, 6, 11, 105, door_side="right", lantern=True)
    draw_white_stairs(s2, CX - 1, CY + 2, 7, 1, 2)
    draw_bougainvillea(s2, CX - 22, CY + 2, 5, 4, 106)

    # S3: 蓝顶教堂
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cliff_base(s3, CX, CY + 8, 40, 19, 14, 107)
    draw_iso_box(s3, CX - 8, CY - 4, 26, 13, 12, WHT_TOP, WHT_LEFT, WHT_RIGHT, WHT_D, 108)
    draw_blue_dome_chapel(s3, CX - 10, CY - 14, 14, 8, 14, bell_gable=True, seed=109)
    draw_white_cottage(s3, CX + 18, CY + 2, 12, 6, 12, 110, door_side="right", lantern=True)
    draw_white_cottage(s3, CX - 22, CY + 8, 11, 6, 10, 111, door_side="left", lantern=True)
    draw_white_stairs(s3, CX + 2, CY + 2, 8, 1, 2)
    draw_bougainvillea(s3, CX - 12, CY + 6, 7, 5, 112)

    # S4: 层叠蓝顶崖城
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 底层海岸石灰岩悬崖基座（自然岩阶+羽化沙土扎根，零圆形投影！）
    draw_cliff_base(s4, CX, CY + 10, 48, 22, 15, 113)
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

    SEA_BASE = (77, 155, 184, 255)   # #4D9BB8 coast sea match
    SEA_LIT = (104, 184, 210, 255)   # #68B8D2 coast highlight match
    BARREL_XD = (18, 72, 108, 255)   # deep hollow barrel cavity
    BARREL_D = (30, 108, 146, 255)   # shadowed inner curve
    AQUA_M = (52, 168, 192, 255)     # rich translucent teal wall
    AQUA_L = (106, 222, 226, 255)    # sunlit aqua translucency
    AQUA_H = (176, 246, 246, 255)    # thin sunlit wave lip glow
    FOAM_W = (246, 252, 255, 255)    # crisp white sea foam

    def draw_surfboard(img: Image.Image, bx: int, by: int, h: int, col_main: RGBA, col_stripe: RGBA) -> None:
        # Subtle local sand contact shadow right under board base
        for dx in (-2, -1, 0, 1, 2):
            put(img, bx + dx, by + 1, SAND_SHAD if abs(dx) <= 1 else PAL["sand_m"])
        for dz in range(h):
            t = dz / max(1, h - 1)
            hw = 2 if (0.15 < t < 0.78) else 1
            for dx in range(-hw, hw + 1):
                c = col_stripe if dx == 0 else col_main
                put(img, bx + dx, by - dz, c)
        put(img, bx, by - h, col_stripe)

    def draw_beach_umbrella(img: Image.Image, cx: int, by: int) -> None:
        draw_ground_shadow(img, cx + 2, by + 2, 8, 3, SAND_SHAD, PAL["sand_m"])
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
        # Tight local sand grounding & feathered warm-sand skirt under wooden deck
        deck_rx = 18 if expanded else 13
        deck_ry = 9 if expanded else 6
        for dy in range(-deck_ry, deck_ry + 4):
            for dx in range(-deck_rx - 3, deck_rx + 4):
                d_iso = abs(dx) / max(1, deck_rx + 2) + abs(dy) / max(1, deck_ry + 2)
                if 0.82 <= d_iso <= 1.12 and dy >= -1:
                    n = hash2(dx, dy, 311)
                    if d_iso < 0.96:
                        put(img, cx + dx, by + 2 + dy, SAND_SHAD if n > 0.35 else PAL["sand_m"])
                    elif n > 0.55:
                        put(img, cx + dx, by + 2 + dy, PAL["sand_l"])
        # 木质海滩露台
        draw_iso_box(img, cx, by + 2, deck_rx, deck_ry, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 301)
        # 热带蓝绿彩绘木棚主体
        rx = 14 if expanded else 10
        ry = 7 if expanded else 5
        draw_iso_box(img, cx, by - 1, rx, ry, 12, TEAL_TOP, TEAL_L, TEAL_R, BARREL_XD, 302)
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
        从真实碧海海面自然隆起卷曲的 3D 半透明浪管（Barrel Wave）：
        - 宽阔羽化海槽无缝衔接滨海海水主色 (#4D9BB8 / #68B8D2)，彻底消除浮空纸片感
        - 左侧可见深邃中空浪管洞口，中上段透出阳光穿透的半透明翡翠碧青水光
        - 顶部翻卷白沫浪唇向海槽倾泻碎浪花，浪管内像素冲浪手乘风刻浪！
        """
        # 1. 宽阔羽化海面水槽基座（无缝融入滨海真实海水 #4D9BB8 / #68B8D2）
        tr_rx = int(round(36 * scale))
        tr_ry = int(round(14 * scale))
        for dy in range(-tr_ry, tr_ry + 1):
            for dx in range(-tr_rx, tr_rx + 1):
                nx = dx / max(1, tr_rx)
                ny = dy / max(1, tr_ry)
                d = math.hypot(nx, ny)
                n = hash2(dx, dy, 333)
                if d > 1.0:
                    continue
                # 外圈自然羽化散点融入真实海面，无硬边
                if d > 0.74 and n < (d - 0.74) / 0.26 * 0.92:
                    continue
                if d > 0.68:
                    c = SEA_BASE if n > 0.42 else SEA_LIT
                elif nx < -0.15 and ny > -0.1 and (abs(dy) % 3 == 0 or n > 0.72):
                    # 浪管前涌出的白沫水纹
                    c = FOAM_W if n > 0.58 else AQUA_H
                elif dy < 0:
                    c = BARREL_D if nx < 0.2 else SEA_BASE
                else:
                    c = SEA_LIT if (dx + dy * 2) % 5 != 0 else AQUA_M
                put(img, cx + dx, by + int(round(6 * scale)) + dy, c)

        # 2. 浪背后坡（让巨浪从后右侧海面平滑鼓起，而非垂直立着的纸板）
        back_len = int(round(32 * scale))
        max_h = int(round(30 * scale))
        for i in range(back_len, -1, -1):
            u = i / max(1, back_len)  # 0=前左浪管口, 1=后右渐消浪肩
            # 沿 2:1 等距轴向后右延伸
            bx_u = cx - int(round(2 * scale)) + int(round(u * 28 * scale))
            by_u = by + int(round(6 * scale)) - int(round(u * 10 * scale))
            # 浪高在 u=0.15~0.55 处最高，向后右自然平缓回落入海
            crest_env = math.sin(min(1.0, (1.0 - u * 0.82)) * math.pi * 0.62)
            local_h = max(4, int(round(max_h * crest_env)))
            # 向右后自然延展的海面坡面（连接真实海水）
            slope_w = int(round((10 + u * 8) * scale))
            for sx in range(1, slope_w + 1):
                st = sx / max(1, slope_w)
                sh = int(round(local_h * ((1.0 - st) ** 1.45)))
                for dz in range(sh + 1):
                    v = dz / max(1, max(1, local_h))
                    if st > 0.72 and hash2(bx_u + sx, by_u - dz, 341) < 0.35:
                        continue
                    if st > 0.62:
                        c = SEA_BASE if dz < 3 else SEA_LIT
                    elif v > 0.65:
                        c = AQUA_M if st < 0.3 else SEA_LIT
                    else:
                        c = SEA_LIT if (bx_u + sx + dz) % 4 != 0 else SEA_BASE
                    put(img, bx_u + sx, by_u - dz + int(round(st * 3 * scale)), c)

        # 3. 标志性中空 C 形卷曲浪管主体（从海槽凹面光滑卷起并向前上方扣盖！）
        tube_slices = int(round(34 * scale))
        for i in range(tube_slices, -1, -1):
            u = i / max(1, tube_slices)  # 0=前左浪管开口, 1=后右浪肩
            bx_u = cx - int(round(2 * scale)) + int(round(u * 27 * scale))
            by_u = by + int(round(6 * scale)) - int(round(u * 10 * scale))
            # 浪管半径随 u 渐变，后右渐小并融入海面
            r_x = (17.5 * (1.0 - u * 0.42)) * scale
            r_y = (16.5 * (1.0 - u * 0.36)) * scale
            # 前左开口处卷曲角度更大（形成完整 C 形隧道），后右逐渐平缓
            max_ang = math.radians(205 - u * 62)
            ang_steps = max(24, int(round(42 * scale)))

            # 先绘制浪管开口内部的深邃阴影水壁（u < 0.36），营造真正中空隧道感！
            if u < 0.38:
                cav_cx = bx_u - int(round(r_x * 0.35))
                cav_cy = by_u - int(round(r_y * 0.92))
                for cy_o in range(-int(r_y * 0.72), int(r_y * 0.75)):
                    for cx_o in range(-int(r_x * 0.55), int(r_x * 0.48)):
                        nx_c = cx_o / max(1.0, r_x * 0.6)
                        ny_c = cy_o / max(1.0, r_y * 0.75)
                        if nx_c * nx_c + ny_c * ny_c <= 1.0:
                            if ny_c > 0.35:
                                c_in = BARREL_D if (cx_o + cy_o) % 3 != 0 else AQUA_M
                            elif nx_c > -0.1:
                                c_in = BARREL_XD
                            else:
                                c_in = BARREL_D
                            put(img, cav_cx + cx_o, cav_cy + cy_o, c_in)

            # 沿 C 形剖面曲线绘制连续厚实浪壁
            for s in range(ang_steps + 1):
                t = s / ang_steps  # 0=海槽底面, 0.5=后立壁, 0.85=顶弧, 1.0=前卷浪唇
                # theta=0 在底部，逆时针经右后壁(-pi/2..0..pi/2)卷向前上方
                ang = -math.pi * 0.42 + t * max_ang
                px = bx_u + int(round(math.cos(ang) * r_x * 0.72 - r_x * 0.32))
                py = by_u - int(round((math.sin(ang) + 0.96) * r_y * 0.95))

                # 分层通透水色：底部衔接海面 -> 中壁深碧 -> 上弯弧阳光穿透浅青 -> 浪唇洁白浪花
                if t > 0.88:
                    c = FOAM_W if (i + s) % 2 == 0 else AQUA_H
                elif t > 0.70:
                    c = AQUA_H if (u < 0.65 and t > 0.79) else AQUA_L
                elif t > 0.42:
                    c = AQUA_L if (u < 0.55 and (px + py) % 3 == 0) else AQUA_M
                elif t > 0.18:
                    c = BARREL_D if u < 0.35 else AQUA_M
                else:
                    c = SEA_LIT if (px + py) % 2 == 0 else SEA_BASE

                # 给浪壁 3px 厚度保证 100% 实心无空隙
                for ox in (0, 1, 2):
                    for oy in (0, 1):
                        put(img, px + ox, py + oy, c)

                # 浪壁内侧水纹高光线（沿浪管弧向拉伸的丝状水光）
                if 0.25 < t < 0.78 and (i % 5 == 0) and (s % 4 == 0):
                    put(img, px, py, AQUA_H if t > 0.58 else AQUA_L)

        # 4. 浪唇倾泻而下的翻涌白浪卷帘 + 飞溅水珠（连接海槽，制造动感！）
        lip_steps = int(round(20 * scale))
        for i in range(lip_steps):
            u = i / max(1, lip_steps - 1)
            lx = cx - int(round((14 - u * 18) * scale))
            ly = by - int(round((22 - u * 8) * scale))
            # 沿浪唇边缘翻滚的蓬松白沫团
            r_f = 2.6 * scale * (1.0 - u * 0.42)
            _ellipse(
                img,
                lx,
                ly,
                r_f,
                r_f * 0.75,
                lambda x, y, nx, ny, uu=u: FOAM_W if (ny < 0.2 or hash2(x, y, 355) > 0.45) else AQUA_H,
            )
            # 前段浪唇向下泼洒入海槽的白色水幕
            if u < 0.55:
                drop_h = int(round((16 - u * 18) * scale))
                for d in range(drop_h):
                    dt = d / max(1, drop_h)
                    dx_c = -int(round(dt * 4.5 * scale))
                    if d > drop_h * 0.55 and hash2(lx + dx_c, ly + d, 367) < 0.28:
                        continue
                    put(img, lx + dx_c, ly + d, FOAM_W if (d + i) % 2 == 0 else AQUA_H)
                    put(img, lx + dx_c + 1, ly + d, AQUA_H if dt < 0.6 else AQUA_L)

        # 5. 浪底翻涌的厚实白色碎浪堆（自然过渡进左前海槽）
        for k in range(int(round(26 * scale))):
            t = k / max(1, 26 * scale - 1)
            fx = cx - int(round(24 * scale)) + int(round(t * 28 * scale))
            fy = by + int(round((7 - t * 3 + math.sin(t * 10.0) * 1.5) * scale))
            put(img, fx, fy, FOAM_W)
            put(img, fx, fy + 1, AQUA_H if k % 2 == 0 else FOAM_W)
            if k % 3 == 0:
                put(img, fx - 1, fy + 2, AQUA_L)

        # 6. 浪管内部乘风破浪的清晰像素冲浪手！
        if has_surfer:
            sx = cx - int(round(8 * scale))
            sy = by - int(round(2 * scale))
            # 亮黄+珊瑚红冲浪板 + 锐利白色刻浪水花尾迹
            draw_line(img, sx - 6, sy + 3, sx + 5, sy - 1, PAL["gold_h"])
            draw_line(img, sx - 5, sy + 4, sx + 4, sy, PAL["cloth_h"])
            # 尾迹飞溅白浪
            for wx, wy in ((6, -1), (8, -2), (7, 0), (10, -2), (9, -3)):
                put(img, sx + wx, sy + wy, FOAM_W if wx % 2 == 0 else AQUA_H)
            # 压低重心冲浪手（黑冲浪短裤 + 珊瑚红背心 + 暖肤色四肢与头）
            put(img, sx - 2, sy + 1, (38, 36, 48, 255))
            put(img, sx + 1, sy, (38, 36, 48, 255))
            put(img, sx - 1, sy - 1, PAL["cloth_h"])
            put(img, sx, sy - 1, PAL["cloth_m"])
            put(img, sx - 1, sy - 2, PAL["cloth_h"])
            put(img, sx, sy - 2, PAL["cloth_h"])
            # 张开双臂保持平衡
            put(img, sx - 3, sy - 2, PAL["sand_p"])
            put(img, sx - 4, sy - 3, PAL["sand_p"])
            put(img, sx + 2, sy - 3, PAL["sand_p"])
            put(img, sx + 3, sy - 4, PAL["sand_p"])
            # 头部与金色头发
            put(img, sx, sy - 4, PAL["sand_p"])
            put(img, sx - 1, sy - 4, PAL["sand_p"])
            put(img, sx, sy - 5, PAL["gold_l"])
            put(img, sx - 1, sy - 5, PAL["gold_h"])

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
    # 绝对视觉奇观：从真实碧海自然卷起的半透明巨浪浪管 + 冲浪手！
    draw_barrel_wave(s4, CX + 30, CY + 9, 1.08, has_surfer=True)
    draw_sparkle(s4, CX + 12, CY - 18, PAL["snow"], AQUA_H)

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
                        {"type": "swimming_fish", "dx": 24, "dy": 16, "rx": 34, "ry": 12, "count": 6, "color": "#a8f4ff"},
                        {"type": "fireflies", "dx": 22, "dy": -8, "rx": 34, "ry": 18, "count": 12, "color": "#e2f8ff"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 4. COAST: 海鹦悬崖 (puffin-sea-cliff)
# =============================================================================
def craft_puffin_sea_cliff(pub: Path) -> dict:
    """滨海：海鹦悬崖：海礁初露 → 翠顶筑巢 → 海拱栖崖 → 海鹦悬崖圣地"""
    W, H = 168, 140
    CX, CY = 84, 96

    RK_XD = (42, 44, 54, 255)
    RK_D = (66, 72, 86, 255)
    RK_M = (98, 106, 122, 255)
    RK_L = (138, 146, 162, 255)
    RK_H = (172, 180, 194, 255)
    SEA_BASE = (77, 155, 184, 255)
    SEA_LIT = (104, 184, 210, 255)

    def draw_surf_apron(img: Image.Image, cx: int, cy: int, rx: int, ry: int, seed: int) -> None:
        """围绕海礁与悬崖底部的动态白色浪花与羽化碧波（零暗色圆影！）"""
        for dy in range(-ry - 3, ry + 4):
            for dx in range(-rx - 4, rx + 5):
                nx = dx / max(1, rx + 3)
                ny = dy / max(1, ry + 2)
                d = math.hypot(nx, ny)
                wave = (hash2(dx // 2, dy // 2, seed) - 0.5) * 0.24
                if 0.62 <= d + wave <= 1.04:
                    n = hash2(dx, dy, seed + 13)
                    if d + wave > 0.92 and n < 0.55:
                        continue
                    if d + wave < 0.80:
                        c = PAL["snow"] if n > 0.35 else PAL["water_p"]
                    elif d + wave < 0.90:
                        c = PAL["water_h"] if n > 0.4 else SEA_LIT
                    else:
                        c = SEA_LIT if n > 0.5 else SEA_BASE
                    put(img, cx + dx, cy + dy, c)

    def draw_cliff_mass(
        img: Image.Image,
        cx: int,
        by: int,
        rx: int,
        ry: int,
        h: int,
        grassy: bool = True,
        flowers: bool = False,
        seed: int = 1,
    ) -> None:
        """嶙峋锯齿棱角海岸玄武岩峭壁 + 底部浪花 + 可选翠绿野花崖顶"""
        draw_surf_apron(img, cx, by + 2, rx + 4, ry + 3, seed + 90)

        def jag_profile(nx: float, t_z: float) -> float:
            facet = 0.88 + 0.14 * math.cos(nx * 5.2 + seed) + 0.08 * math.sin(nx * 9.5 + t_z * 4.0)
            return max(0.65, facet)

        for dz in range(h):
            t = dz / max(1, h - 1)
            taper = 1.06 - t * 0.20 + (0.04 if (dz // 7) % 2 == 0 else -0.02)
            crx = max(4, int(round(rx * taper)))
            cry = max(2, int(round(ry * taper)))
            for dx in range(-crx, crx + 1):
                nx = dx / max(1, crx)
                jp = jag_profile(nx, t)
                v_bot = int(round(math.sqrt(max(0.0, 1.0 - nx * nx)) * cry * jp))
                py = by + v_bot - dz
                strata = (dz % 7 == 0)
                vert_crack = abs(dx + (seed * 3) % 7 - 3) % 9 == 0
                if dz <= 2:
                    c = PAL["snow"] if (dx + dz) % 3 == 0 else PAL["water_h"]
                elif dz <= 4:
                    # 湿润浪蚀玄武岩暗带
                    c = RK_XD if (dx + dz) % 2 == 0 else RK_D
                elif vert_crack:
                    c = RK_XD
                elif dx < -crx * 0.25:
                    c = RK_M if strata else RK_L
                elif dx < crx * 0.28:
                    c = RK_D if strata else RK_M
                else:
                    c = RK_XD if strata else RK_D
                put(img, cx + dx, py, c)

        # 顶面：锯齿岩顶或繁茂翠绿野花草甸
        ty = by - h
        top_rx = max(4, int(round(rx * 0.88)))
        top_ry = max(2, int(round(ry * 0.88)))
        for dy in range(-top_ry, top_ry + 1):
            for dx in range(-top_rx, top_rx + 1):
                nx = dx / max(1, top_rx)
                ny = dy / max(1, top_ry)
                d = math.hypot(nx, ny)
                jp = jag_profile(nx, 1.0)
                if d <= jp:
                    n = hash2(dx, dy, seed)
                    if grassy:
                        if flowers and n > 0.86:
                            c = PAL["gold_h"] if (dx + dy) % 2 == 0 else PAL["snow"]
                        elif n > 0.93:
                            c = PAL["snow"]
                        elif dx < 0 and dy < 0:
                            c = PAL["leaf_p"] if n > 0.4 else PAL["leaf_h"]
                        elif d > jp * 0.78:
                            c = PAL["pine_l"]
                        else:
                            c = PAL["leaf_l"] if n > 0.3 else PAL["leaf_m"]
                    else:
                        c = RK_H if (dx < -top_rx * 0.2 and dy < 0 and n > 0.65) else (RK_L if (dx < 0 and n > 0.35) else RK_M)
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

    def draw_sea_arch_bridge(
        img: Image.Image,
        x0: int,
        y0: int,
        x1: int,
        y1: int,
        arch_lift: int = 12,
        thickness: int = 7,
        flowers: bool = False,
        seed: int = 450,
    ) -> None:
        """连接主悬崖与外海岩柱的自然海蚀石拱桥（桥洞下方可见碧海白浪穿行！）"""
        span = max(8, x1 - x0)
        # 桥洞下方穿行的碧海白浪
        mid_x = (x0 + x1) // 2
        mid_y = max(y0, y1) + 12
        for dx in range(-span // 2 + 2, span // 2 - 1):
            for dy in range(-2, 4):
                n = hash2(dx, dy, seed + 5)
                if abs(dy) <= 1 and (dx + dy) % 2 == 0:
                    put(img, mid_x + dx, mid_y + dy, PAL["snow"] if n > 0.45 else PAL["water_h"])
                elif n > 0.55:
                    put(img, mid_x + dx, mid_y + dy, SEA_LIT)
        # 拱桥岩体（两端嵌入主悬崖与岩柱内部，零缝隙）
        for i in range(-3, span + 4):
            u = max(0.0, min(1.0, i / span))
            px = x0 + i
            arch_curve = math.sin(u * math.pi)
            top_y = int(round(y0 * (1 - u) + y1 * u - arch_curve * 4))
            bot_y = int(round(top_y + thickness + (1.0 - arch_curve) * arch_lift))
            for py in range(top_y, bot_y + 1):
                rel = (py - top_y) / max(1, bot_y - top_y)
                if rel < 0.25:
                    n = hash2(px, py, seed)
                    if flowers and n > 0.85:
                        c = PAL["gold_h"] if px % 2 == 0 else PAL["snow"]
                    else:
                        c = PAL["leaf_h"] if rel < 0.12 else PAL["leaf_m"]
                elif rel < 0.38:
                    c = PAL["pine_l"]
                elif rel > 0.78:
                    # 拱腹背光深暗面
                    c = RK_XD
                elif i < span * 0.45:
                    c = RK_L if (py % 4 != 0) else RK_M
                else:
                    c = RK_M if (py % 4 != 0) else RK_D
                put(img, px, py, c)

    def draw_burrow(img: Image.Image, bx: int, by: int, peeking: bool = False) -> None:
        """草缘下的海鹦嵌套洞口（可选探出小海鹦脑袋！）"""
        _ellipse(img, bx, by, 3.2, 2.2, lambda x, y, nx, ny: (20, 22, 30, 255) if (nx * nx + ny * ny) < 0.65 else PAL["wood_d"])
        if peeking:
            # 洞口探出的小海鹦白脸与鲜橙小喙
            put(img, bx, by, PAL["snow"])
            put(img, bx - 1, by - 1, (30, 32, 42, 255))
            put(img, bx + 1, by, (248, 108, 34, 255))

    def draw_puffin(img: Image.Image, px: int, py: int, facing: int = 1, flying: bool = False) -> None:
        """高辨识度黑白海鹦 + 标志性鲜艳橙红三角喙！"""
        BLK = (28, 30, 42, 255)
        BEAK_O = (250, 106, 32, 255)
        BEAK_Y = (255, 206, 68, 255)
        if flying:
            # 振翅掠过崖面的海鹦（清晰黑翼+白腹+橙喙）
            draw_line(img, px - 5, py - 2, px - 1, py, BLK)
            draw_line(img, px + 1, py, px + 5, py - 2, BLK)
            put(img, px - 3, py - 1, BLK)
            put(img, px + 3, py - 1, BLK)
            put(img, px, py, BLK)
            put(img, px, py + 1, PAL["snow"])
            put(img, px + facing, py, PAL["snow"])
            put(img, px + facing * 2, py, BEAK_O)
            put(img, px + facing * 2, py + 1, BEAK_Y)
        else:
            # 憨态可掬的立姿海鹦：小橙脚 + 洁白圆肚 + 乌黑背羽 + 白脸颊 + 鲜橙黄三角喙
            put(img, px - 1, py, BEAK_O)
            put(img, px + 1, py, BEAK_O)
            for dy in (-1, -2, -3):
                put(img, px, py + dy, PAL["snow"])
                put(img, px + facing, py + dy, PAL["snow"])
                put(img, px - facing, py + dy, BLK)
            # 头部与醒目橙黄大喙
            put(img, px - facing, py - 4, BLK)
            put(img, px, py - 4, PAL["snow"])
            put(img, px + facing, py - 4, BLK)
            put(img, px, py - 5, BLK)
            put(img, px + facing * 2, py - 4, BEAK_O)
            put(img, px + facing * 3, py - 4, BEAK_O)
            put(img, px + facing * 2, py - 3, BEAK_Y)

    # S1: 海礁初露（低矮浪蚀玄武岩礁台 + 翻涌白浪 + 1 只伶俐小海鹦）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cliff_mass(s1, CX - 2, CY + 10, 26, 11, 11, grassy=False, seed=401)
    draw_cliff_mass(s1, CX + 14, CY + 14, 13, 6, 6, grassy=False, seed=402)
    draw_puffin(s1, CX - 6, CY - 2, facing=1)

    # S2: 翠顶筑巢（隆起的翠绿草顶海崖 + 野雏菊 + 2 处海鹦巢洞 + 探头与伫立海鹦）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cliff_mass(s2, CX - 4, CY + 8, 30, 14, 26, grassy=True, flowers=True, seed=403)
    draw_cliff_mass(s2, CX + 22, CY + 14, 12, 6, 9, grassy=False, seed=404)
    draw_burrow(s2, CX - 14, CY - 10, peeking=True)
    draw_burrow(s2, CX + 6, CY - 12, peeking=True)
    draw_puffin(s2, CX - 10, CY - 20, facing=1)
    draw_puffin(s2, CX + 4, CY - 22, facing=-1)
    draw_puffin(s2, CX + 22, CY + 3, facing=-1)

    # S3: 海拱栖崖（高耸海岸岬角 + 天然海蚀石拱桥连通外海岩柱 + 5 只海鹦）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_cliff_mass(s3, CX - 18, CY + 6, 30, 14, 36, grassy=True, flowers=True, seed=405)
    draw_cliff_mass(s3, CX + 30, CY + 10, 15, 8, 22, grassy=True, flowers=True, seed=406)
    draw_sea_arch_bridge(s3, CX + 4, CY - 22, CX + 24, CY - 12, arch_lift=10, thickness=6, flowers=True, seed=407)
    draw_burrow(s3, CX - 26, CY - 20, peeking=True)
    draw_burrow(s3, CX - 10, CY - 18, peeking=False)
    draw_burrow(s3, CX + 28, CY - 6, peeking=True)
    # 5 只橙喙海鹦错落栖息在岬角、石拱顶与海柱上
    draw_puffin(s3, CX - 28, CY - 32, facing=1)
    draw_puffin(s3, CX - 14, CY - 34, facing=1)
    draw_puffin(s3, CX - 2, CY - 28, facing=1)
    draw_puffin(s3, CX + 14, CY - 21, facing=1)
    draw_puffin(s3, CX + 30, CY - 14, facing=-1)

    # S4: 海鹦悬崖圣地（全景梯级翠顶岬角 + 宏伟天然海拱桥 + 高耸外海岩柱 + 繁花巢群 + 11 只栖息与翱翔海鹦！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 后左主悬崖高地（最高层翠绿野花草甸）
    draw_cliff_mass(s4, CX - 20, CY + 4, 36, 16, 46, grassy=True, flowers=True, seed=410)
    # 中左次级错落绿茵台地
    draw_cliff_mass(s4, CX - 44, CY + 14, 18, 9, 24, grassy=True, flowers=True, seed=411)
    # 右侧高耸外海巨岩柱
    draw_cliff_mass(s4, CX + 38, CY + 10, 18, 9, 34, grassy=True, flowers=True, seed=412)
    # 连接主崖与外海岩柱的宏伟天然海蚀石拱桥！
    draw_sea_arch_bridge(s4, CX + 6, CY - 26, CX + 30, CY - 18, arch_lift=12, thickness=7, flowers=True, seed=413)
    # 前景浪蚀低礁与翻涌碎浪
    draw_cliff_mass(s4, CX - 10, CY + 20, 14, 6, 8, grassy=False, seed=414)
    # 5 处崖面嵌套巢洞（含探头雏鸟/海鹦）
    draw_burrow(s4, CX - 34, CY - 28, peeking=True)
    draw_burrow(s4, CX - 18, CY - 24, peeking=False)
    draw_burrow(s4, CX - 4, CY - 30, peeking=True)
    draw_burrow(s4, CX - 44, CY - 2, peeking=True)
    draw_burrow(s4, CX + 36, CY - 14, peeking=False)
    # 7 只立姿海鹦占领主崖顶、次级草台、石拱桥顶、外海岩柱与前景海礁
    draw_puffin(s4, CX - 36, CY - 44, facing=1)
    draw_puffin(s4, CX - 22, CY - 46, facing=1)
    draw_puffin(s4, CX - 8, CY - 42, facing=1)
    draw_puffin(s4, CX - 46, CY - 12, facing=1)
    draw_puffin(s4, CX + 18, CY - 26, facing=1)
    draw_puffin(s4, CX + 34, CY - 26, facing=-1)
    draw_puffin(s4, CX + 44, CY - 24, facing=-1)
    # 4 只海鹦成群振翅掠过悬崖与海拱之间（全部位于悬崖高度带内，确保 0 纵向透明断层！）
    draw_puffin(s4, CX + 8, CY - 38, facing=1, flying=True)
    draw_puffin(s4, CX + 22, CY - 34, facing=1, flying=True)
    draw_puffin(s4, CX - 2, CY - 16, facing=1, flying=True)
    draw_puffin(s4, CX + 14, CY - 8, facing=-1, flying=True)

    base = "/assets/landmarks/coast/puffin-sea-cliff"
    return save_landmark(
        pub / "coast/puffin-sea-cliff",
        [s1, s2, s3, s4],
        {
            "id": "puffin-sea-cliff",
            "name": "海鹦悬崖",
            "subtitle": "海礁初露 → 翠顶筑巢 → 海拱栖崖 → 海鹦悬崖圣地",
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
                {"stage": 1, "label": "海礁初露", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "翠顶筑巢", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "海拱栖崖", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "海鹦悬崖圣地",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "animFx": [
                        {"type": "drifting_clouds", "dx": 0, "dy": -46, "span": 66, "count": 3},
                        {"type": "swimming_fish", "dx": 14, "dy": 16, "rx": 42, "ry": 12, "count": 6, "color": "#a8f4ff"},
                        {"type": "fireflies", "dx": 12, "dy": -6, "rx": 44, "ry": 20, "count": 10, "color": "#e8faff"},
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

    TUF_DEEP = (46, 44, 40, 255)
    TUF_XD = (72, 70, 64, 255)
    TUF_D = (108, 104, 94, 255)
    TUF_M = (146, 140, 126, 255)
    TUF_L = (184, 178, 160, 255)
    TUF_H = (218, 212, 194, 255)
    AHU_TOP = (TUF_L, TUF_M)
    AHU_L = (TUF_M, TUF_D)
    AHU_R = (TUF_D, TUF_XD)

    PUK_D = (118, 38, 28, 255)
    PUK_M = (168, 56, 38, 255)
    PUK_L = (210, 84, 54, 255)
    PUK_H = (240, 126, 86, 255)

    def draw_grass_tuft(img: Image.Image, gx: int, gy: int) -> None:
        put(img, gx - 1, gy, PAL["leaf_m"])
        put(img, gx, gy - 1, PAL["leaf_l"])
        put(img, gx + 1, gy, PAL["leaf_h"])

    def draw_ahu_platform(img: Image.Image, cx: int, cy: int, rx: int, ry: int, h: int, seed: int) -> None:
        """自然嵌入滨海草地与沙土的阿胡石台（不规则苔草/碎石/沙土羽化裙边，零圆形阴影！）"""
        # 1. 不规则羽化沙土与青苔碎石裙边（严格沿等距 V 形底缘自然过渡）
        for dy in range(-ry - 2, ry + 5):
            for dx in range(-rx - 5, rx + 6):
                d_iso = abs(dx) / max(1, rx + 4) + abs(dy) / max(1, ry + 3)
                if 0.76 <= d_iso <= 1.10:
                    n = hash2(dx, dy, seed + 30)
                    if d_iso > 0.96 and n < 0.60:
                        continue
                    if n > 0.72:
                        c = PAL["leaf_m"] if dx < 4 else PAL["pine_l"]
                    elif n > 0.45:
                        c = PAL["sand_m"] if dy > 0 else PAL["sand_l"]
                    else:
                        c = TUF_D if d_iso < 0.90 else PAL["sand_h"]
                    put(img, cx + dx, cy + dy + 1, c)
        # 2. 石台主体
        draw_iso_box(img, cx, cy, rx, ry, h, AHU_TOP, AHU_L, AHU_R, TUF_XD, seed)
        # 3. 底缘咬合：散布石块、苔藓与细草打破笔直几何底边
        for dx in range(-rx + 1, rx, 3):
            v_bot = int(round(ry * (1.0 - abs(dx) / max(1, rx))))
            py = cy + v_bot
            n = hash2(dx, py, seed + 61)
            if n > 0.62:
                put(img, cx + dx, py, PAL["leaf_l"] if dx < 0 else PAL["leaf_m"])
                put(img, cx + dx, py + 1, PAL["pine_l"])
                put(img, cx + dx + 1, py + 1, PAL["sand_m"])
            elif n > 0.30:
                put(img, cx + dx, py + 1, TUF_D if dx < 0 else TUF_XD)
                put(img, cx + dx + 1, py + 1, PAL["sand_l"])

    def draw_moai(
        img: Image.Image,
        cx: int,
        by: int,
        scale: float = 1.0,
        has_pukao: bool = False,
        coral_eyes: bool = False,
    ) -> None:
        """
        经典 3/4 等距复活节岛摩艾巨石像（朝向左前凝视，面部棱角锐利、眉弓深影极高辨识度！）：
        - 宽阔倾斜石肩与半身躯干（稳稳座落于石台，零缝隙）
        - 修长方峻面容：高耸突出厚眉骨 + 2px 深凹眉影 + 笔直立体长鼻梁 + 紧抿薄唇 + 刚毅方下颌 + 长耳垂
        - 可选红岩发髻石帽 (Pukao) 与发光白珊瑚眼！
        """
        w = max(5, int(round(8.5 * scale)))
        h_body = max(8, int(round(13 * scale)))
        h_head = max(14, int(round(25 * scale)))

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

        # 2. 修长雕塑摩艾头部（向左前微倾，左侧受光面与右侧背光暗面分明）
        head_base = by - h_body + 2
        for dz in range(h_head):
            t = dz / max(1, h_head - 1)  # 0=下巴, 1=头顶
            hw_l = int(round(w * (0.94 - t * 0.20)))
            hw_r = int(round(w * (0.86 - t * 0.14)))
            ox = -int(round(t * 2.0 * scale))
            for dx in range(-hw_l, hw_r + 1):
                px = cx + ox + dx
                py = head_base - dz
                if dx < -hw_l * 0.20:
                    c = TUF_H if t > 0.82 else TUF_L
                elif dx < hw_r * 0.28:
                    c = TUF_M
                else:
                    c = TUF_D if dx < hw_r else TUF_XD
                put(img, px, py, c)

        # 3. 锐利雕刻面部五官（强对比眉弓阴影 + 立体鼻梁 + 刚毅薄唇 + 雕刻长耳）
        brow_y = head_base - int(round(h_head * 0.79))
        eye_y = head_base - int(round(h_head * 0.67))
        nose_bot = head_base - int(round(h_head * 0.33))
        mouth_y = head_base - int(round(h_head * 0.17))
        face_x = cx - int(round(3.4 * scale))

        # 突出厚眉骨（顶部强高光 + 下方 2px 深邃凹陷阴影）
        for dx in range(-int(round(4.8 * scale)), int(round(3.6 * scale)) + 1):
            put(img, face_x + dx, brow_y - 1, TUF_H)
            put(img, face_x + dx, brow_y, TUF_H)
            put(img, face_x + dx, brow_y + 1, TUF_DEEP)
            put(img, face_x + dx, brow_y + 2, TUF_DEEP)
        # 深凹眼窝与可选白珊瑚眼
        for ex_o in (-int(round(2.5 * scale)), int(round(1.5 * scale))):
            put(img, face_x + ex_o, eye_y, PAL["snow"] if coral_eyes else TUF_DEEP)
            put(img, face_x + ex_o + 1, eye_y, (34, 30, 36, 255) if coral_eyes else TUF_XD)
        # 笔直突出的立体长鼻梁（左亮棱 + 右侧投射暗影 + 鼻翼底影）
        for py in range(brow_y + 1, nose_bot + 1):
            put(img, face_x - 1, py, TUF_H)
            put(img, face_x, py, TUF_L)
            put(img, face_x + 1, py, TUF_XD)
            put(img, face_x + 2, py, TUF_D)
        put(img, face_x - 2, nose_bot, TUF_L)
        put(img, face_x - 1, nose_bot + 1, TUF_DEEP)
        put(img, face_x, nose_bot + 1, TUF_DEEP)
        put(img, face_x + 1, nose_bot + 1, TUF_XD)
        # 威严紧抿薄唇与方峻下巴暗线
        for dx in range(-int(round(2.6 * scale)), int(round(2.2 * scale)) + 1):
            put(img, face_x + dx, mouth_y - 1, TUF_H)
            put(img, face_x + dx, mouth_y, TUF_DEEP)
            put(img, face_x + dx, mouth_y + 1, TUF_M)
        # 下颌底缘重阴影
        for dx in range(-int(round(3.5 * scale)), int(round(2.5 * scale)) + 1):
            put(img, face_x + dx, head_base, TUF_XD)
        # 右侧面垂长耳轮廓
        ear_x = cx + int(round(3.2 * scale))
        for py in range(eye_y, nose_bot + 3):
            put(img, ear_x, py, TUF_L)
            put(img, ear_x + 1, py, TUF_DEEP)

        # 4. 标志性红色火山渣发髻石帽 (Pukao)，向下压入头顶 2px 零缝隙！
        if has_pukao:
            top_y = head_base - h_head + 2
            prx = max(4, int(round(w * 0.90)))
            ph = max(5, int(round(8.0 * scale)))
            p_cx = cx - int(round(2.0 * scale))
            for dz in range(ph):
                for dx in range(-prx, prx + 1):
                    nx = dx / max(1, prx)
                    if dz == 0:
                        c = PUK_D
                    elif nx < -0.35 and dz > ph // 2:
                        c = PUK_H
                    elif nx < 0.05:
                        c = PUK_L
                    elif nx < 0.55:
                        c = PUK_M
                    else:
                        c = PUK_D
                    put(img, p_cx + dx, top_y - dz, c)
            # 帽顶圆发髻
            _ellipse(
                img,
                p_cx,
                top_y - ph,
                max(2, prx * 0.58),
                max(1.5, ph * 0.36),
                lambda x, y, nx, ny: PUK_H if (nx < 0 and ny < 0.2) else (PUK_L if nx < 0.2 else PUK_M),
            )

    # S1: 倒伏巨石
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "coast", CX + 4, CY + 9, rx=31, ry=14, thickness=4, seed=501, lava_fissures=False)
    draw_ahu_platform(s1, CX + 4, CY + 6, 24, 11, 6, 501)
    # 半埋倒伏的火山岩巨石胚
    draw_iso_box(s1, CX - 6, CY + 2, 14, 6, 6, AHU_TOP, AHU_L, AHU_R, TUF_XD, 502)
    draw_grass_tuft(s1, CX - 22, CY + 8)
    draw_grass_tuft(s1, CX + 22, CY + 10)
    add_biome_bottom_underglow(s1, "coast", strength=0.30)

    # S2: 孤立石像
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "coast", CX, CY + 11, rx=38, ry=17, thickness=4, seed=503, lava_fissures=False)
    draw_ahu_platform(s2, CX, CY + 8, 30, 13, 8, 503)
    draw_moai(s2, CX - 2, CY + 2, scale=1.08, has_pukao=False, coral_eyes=False)
    for gx, gy in ((-28, 10), (-18, 14), (24, 10), (30, 6)):
        draw_grass_tuft(s2, CX + gx, CY + gy)
    add_biome_bottom_underglow(s2, "coast", strength=0.30)

    # S3: 海岸石像阵
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "coast", CX, CY + 13, rx=52, ry=23, thickness=5, seed=504, lava_fissures=False)
    draw_ahu_platform(s3, CX, CY + 10, 42, 18, 9, 504)
    # 3 尊高低错落的石像沿阿胡石台列阵
    draw_moai(s3, CX - 22, CY - 2, scale=0.88, has_pukao=False, coral_eyes=False)
    draw_moai(s3, CX + 2, CY + 2, scale=1.12, has_pukao=False, coral_eyes=False)
    draw_moai(s3, CX + 24, CY + 8, scale=0.92, has_pukao=False, coral_eyes=False)
    _draw_palm(s3, CX - 42, CY + 8, 22, -1)
    for gx, gy in ((-32, 16), (-10, 18), (16, 18), (36, 12)):
        draw_grass_tuft(s3, CX + gx, CY + gy)
    add_biome_bottom_underglow(s3, "coast", strength=0.32)

    # S4: 红帽摩艾圣坛（补齐海岸礁岩与草坡裙边，彻底打破整块灰石阶直压海滩的生硬感！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s4, "coast", CX, CY + 15, rx=61, ry=26, thickness=5, seed=505, lava_fissures=False)
    # 两侧摇曳海岸棕榈
    _draw_palm(s4, CX - 52, CY + 6, 25, -1)
    _draw_palm(s4, CX + 54, CY + 8, 22, 1)
    # 双层宏伟阿胡巨石祭坛平台（扎根在海岸礁石草丘上！）
    draw_ahu_platform(s4, CX, CY + 12, 50, 21, 9, 505)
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
    add_biome_bottom_underglow(s4, "coast", strength=0.32)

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
