"""
灵屿 · 第五批精选扩充（Part A：陆地 Land × 6 套高精雕奇观）
1. 霍比特圆门山丘洞屋（hobbit-hill-burrows）
2. 兵马俑考古坑（terracotta-excavation-pit）
3. 烽火长城段（great-wall-beacon-tower）
4. 红谷仓羊群牧场（red-barn-sheep-pasture）
5. 巨型蒲公英草原（giant-dandelion-meadow）
6. 护城河吊桥古堡（moated-drawbridge-castle）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    PAL,
    IsoGrid21,
    draw_3d_tapered_tube,
    draw_banner,
    draw_brazier,
    draw_canopy,
    draw_dome,
    draw_gable_roof,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_sparkle,
    draw_thick_seg,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

# 陆地专用柔和无描边扩展色板
GRASS_SHAD = (74, 114, 52, 255)
GRASS_SHAD_OUT = (86, 132, 60, 255)
GRASS_5 = (PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"], PAL["leaf_p"])

STONE_TOP = (PAL["stone_h"], PAL["stone_l"])
STONE_L = (PAL["stone_l"], PAL["stone_m"])
STONE_R = (PAL["stone_m"], PAL["stone_d"])

WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])

BRICK_TOP = ((208, 122, 92, 255), (186, 98, 72, 255))
BRICK_L = ((188, 92, 68, 255), (156, 70, 50, 255))
BRICK_R = ((144, 62, 46, 255), (112, 44, 34, 255))

RED_BARN_TOP = ((214, 82, 64, 255), (186, 62, 48, 255))
RED_BARN_L = ((196, 66, 50, 255), (164, 48, 38, 255))
RED_BARN_R = ((148, 44, 36, 255), (114, 32, 26, 255))

LOESS_TOP = ((208, 168, 110, 255), (184, 142, 86, 255))
LOESS_L = ((176, 134, 80, 255), (146, 108, 62, 255))
LOESS_R = ((136, 98, 56, 255), (108, 76, 42, 255))


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _draw_hill_mound(img: Image.Image, cx: int, cy: int, rx: int, ry: int, h: int, seed: int = 1) -> None:
    """绘制自然翠绿微起伏等距草丘（无硬底边，自带柔和接地暗影）"""
    draw_ground_shadow(img, cx + 2, cy + 3, rx * 0.96, ry * 0.9, GRASS_SHAD, GRASS_SHAD_OUT)
    for dy in range(-h, ry + 1):
        for dx in range(-rx, rx + 1):
            if dy <= 0:
                d = math.hypot(dx / max(1, rx), dy / max(1, h))
            else:
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
            if d > 1.0:
                continue
            n = (hash2(dx, dy, seed) - 0.5) * 0.16
            light = (-dx / max(1, rx)) * 0.42 + (-dy / max(1, h)) * 0.58 + n
            if light > 0.50:
                c = PAL["leaf_p"]
            elif light > 0.20:
                c = PAL["leaf_h"]
            elif light > -0.10:
                c = PAL["leaf_l"]
            elif light > -0.42:
                c = PAL["leaf_m"]
            else:
                c = PAL["leaf_d"]
            put(img, cx + dx, cy + dy, c)


def _draw_flower_tuft(img: Image.Image, cx: int, cy: int, col: RGBA) -> None:
    put(img, cx, cy, col)
    put(img, cx - 1, cy + 1, PAL["leaf_m"])
    put(img, cx + 1, cy + 1, PAL["leaf_h"])


# =============================================================================
# 1. LAND: 霍比特圆门山丘洞屋
# =============================================================================
def craft_hobbit_hill_burrows(pub: Path) -> dict:
    """陆地：霍比特圆门山丘洞屋：翠绿草丘 → 圆木洞门 → 烟囱菜园 → 多户山丘村落"""
    W, H = 176, 138
    CX, CY = 88, 92

    DOOR_EMERALD = ((30, 96, 56, 255), (48, 138, 76, 255), (76, 178, 102, 255), (124, 212, 138, 255))
    DOOR_AMBER = ((138, 74, 22, 255), (186, 112, 34, 255), (228, 156, 54, 255), (252, 206, 108, 255))
    DOOR_TEAL = ((28, 92, 108, 255), (46, 136, 152, 255), (78, 178, 192, 255), (138, 218, 228, 255))

    def draw_round_door(
        img: Image.Image,
        dx_c: int,
        dy_c: int,
        r: int,
        door_pal: tuple[RGBA, RGBA, RGBA, RGBA],
        with_window: bool = True,
    ) -> None:
        # 嵌入式白墙砖石门脸 + 厚木门框 + 标志性鲜艳圆形木门与正中黄铜拉手！
        _ellipse(
            img,
            dx_c,
            dy_c + 1,
            r + 4,
            r + 2,
            lambda x, y, nx, ny: PAL["ivory_h"] if nx < 0 else PAL["ivory_m"],
        )
        # 木框
        _ellipse(
            img,
            dx_c,
            dy_c,
            r + 1.5,
            r + 1.5,
            lambda x, y, nx, ny: PAL["wood_h"] if (nx + ny) < 0 else PAL["wood_d"],
        )
        # 圆形彩色木门板（带竖木条纹理）
        def door_fn(x: int, y: int, nx: float, ny: float) -> RGBA:
            plank = ((x - dx_c) % 3 == 0)
            light = -nx * 0.4 - ny * 0.5
            if plank:
                return door_pal[0]
            return door_pal[3] if light > 0.35 else (door_pal[2] if light > -0.05 else door_pal[1])

        _ellipse(img, dx_c, dy_c, r, r, door_fn)
        # 标志性中心黄铜圆拉手
        put(img, dx_c, dy_c, PAL["gold_h"])
        put(img, dx_c + 1, dy_c, PAL["gold_m"])
        # 门前石阶
        _ellipse(img, dx_c, dy_c + r + 2, r + 2, 2, lambda x, y, nx, ny: PAL["stone_l"] if nx < 0 else PAL["stone_m"])
        # 旁侧温暖圆窗
        if with_window:
            wx = dx_c + r + 8
            wy = dy_c - 1
            _ellipse(img, wx, wy, 4.2, 4.2, lambda x, y, nx, ny: PAL["wood_m"])
            _ellipse(img, wx, wy, 3.0, 3.0, lambda x, y, nx, ny: PAL["gold_h"] if (nx * nx + ny * ny) < 0.55 else PAL["gold_m"])
            draw_line(img, wx - 2, wy, wx + 2, wy, PAL["wood_d"])
            draw_line(img, wx, wy - 2, wx, wy + 2, PAL["wood_d"])

    def draw_brick_chimney(img: Image.Image, cx: int, by: int, h: int) -> None:
        draw_iso_box(img, cx, by, 4, 2, h, BRICK_TOP, BRICK_L, BRICK_R, PAL["wood_d"], cx + h)
        # 烟囱顶缘砖冠
        draw_iso_box(img, cx, by - h, 5, 3, 2, BRICK_TOP, BRICK_L, BRICK_R, PAL["wood_d"], cx + 9)

    def draw_picket_fence(img: Image.Image, x0: int, y0: int, x1: int, y1: int, posts: int = 6) -> None:
        draw_line(img, x0, y0 - 2, x1, y1 - 2, PAL["wood_l"])
        draw_line(img, x0, y0 - 4, x1, y1 - 4, PAL["wood_h"])
        for i in range(posts + 1):
            u = i / max(1, posts)
            px = int(round(x0 + (x1 - x0) * u))
            py = int(round(y0 + (y1 - y0) * u))
            for dz in range(6):
                put(img, px, py - dz, PAL["wood_h"] if dz > 3 else PAL["wood_m"])

    def draw_oak_tree(img: Image.Image, tx: int, ty: int, scale: float = 1.0) -> None:
        th = max(8, int(round(14 * scale)))
        draw_thick_seg(img, tx, ty, tx - 1, ty - th, 3.0 * scale, 2.0 * scale, (PAL["wood_d"], PAL["wood_m"], PAL["wood_l"], PAL["wood_h"]))
        draw_canopy(img, tx - int(round(6 * scale)), ty - th - int(round(4 * scale)), int(round(10 * scale)), int(round(7 * scale)), GRASS_5, 19)
        draw_canopy(img, tx + int(round(6 * scale)), ty - th - int(round(3 * scale)), int(round(9 * scale)), int(round(7 * scale)), GRASS_5, 23)
        draw_canopy(img, tx, ty - th - int(round(10 * scale)), int(round(12 * scale)), int(round(8 * scale)), GRASS_5, 29)

    # S1: 翠绿草丘 + 野花 + 弯弯踏脚石小径
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_hill_mound(s1, CX, CY + 2, 32, 15, 20, seed=11)
    for sx, sy in ((-6, 13), (-1, 16), (6, 19), (13, 21)):
        _ellipse(s1, CX + sx, CY + sy, 3.2, 1.8, lambda x, y, nx, ny: PAL["stone_h"] if nx < 0 else PAL["stone_m"])
    for fx, fy, fc in ((-16, 4, PAL["gold_h"]), (-8, -8, PAL["sakura_h"]), (14, -4, PAL["snow"]), (18, 8, PAL["gold_h"])):
        _draw_flower_tuft(s1, CX + fx, CY + fy, fc)

    # S2: 圆木洞门（翡翠绿标志性大圆门嵌入草丘 + 暖光圆窗）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_hill_mound(s2, CX, CY + 2, 40, 18, 28, seed=12)
    draw_round_door(s2, CX - 6, CY + 2, 8, DOOR_EMERALD, with_window=True)
    for sx, sy in ((-6, 14), (-2, 18), (4, 21), (11, 24)):
        _ellipse(s2, CX + sx, CY + sy, 3.6, 2.0, lambda x, y, nx, ny: PAL["stone_h"] if nx < 0 else PAL["stone_m"])
    for fx, fy, fc in ((-22, 6, PAL["sakura_h"]), (-18, -10, PAL["gold_h"]), (16, -12, PAL["snow"]), (24, 6, PAL["sakura_h"])):
        _draw_flower_tuft(s2, CX + fx, CY + fy, fc)

    # S3: 烟囱菜园（红砖烟囱升起 + 木栅栏菜园 + 南瓜花箱）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_hill_mound(s3, CX - 4, CY, 46, 20, 34, seed=13)
    draw_brick_chimney(s3, CX + 10, CY - 24, 14)
    draw_round_door(s3, CX - 10, CY + 2, 9, DOOR_EMERALD, with_window=True)
    # 前右侧木栅栏菜园（翻土垄 + 白菜/胡萝卜/小南瓜）
    draw_iso_box(s3, CX + 28, CY + 14, 18, 9, 2, ((124, 84, 52, 255), (104, 68, 42, 255)), WOOD_L, WOOD_R, PAL["wood_d"], 17)
    for gx, gy in ((22, 10), (28, 12), (34, 14), (26, 15)):
        _ellipse(s3, CX + gx, CY + gy, 2.5, 2.0, lambda x, y, nx, ny: PAL["leaf_p"] if ny < 0 else PAL["leaf_m"])
    _ellipse(s3, CX + 35, CY + 10, 3.0, 2.4, lambda x, y, nx, ny: PAL["lava_l"] if nx < 0 else PAL["gold_d"])
    draw_picket_fence(s3, CX + 10, CY + 17, CX + 28, CY + 25, posts=5)
    draw_picket_fence(s3, CX + 28, CY + 25, CX + 48, CY + 16, posts=5)
    # 门前石板路与花丛
    for sx, sy in ((-10, 15), (-5, 19), (2, 22)):
        _ellipse(s3, CX + sx, CY + sy, 3.8, 2.0, lambda x, y, nx, ny: PAL["stone_h"] if nx < 0 else PAL["stone_m"])

    # S4: 多户山丘村落（夏尔风错落三户彩色圆门：翡翠绿主屋 + 琥珀金高坡屋 + 碧青侧屋 + 顶部大橡树 + 小溪石桥 + 花园暖灯！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 后层高坡大丘 + 左右错落副丘
    _draw_hill_mound(s4, CX - 8, CY - 12, 46, 18, 34, seed=14)
    _draw_hill_mound(s4, CX - 34, CY + 8, 30, 14, 22, seed=15)
    _draw_hill_mound(s4, CX + 30, CY + 4, 34, 16, 24, seed=16)
    _draw_hill_mound(s4, CX, CY + 8, 36, 16, 24, seed=17)
    # 顶部高大苍翠橡树与双红砖烟囱
    draw_oak_tree(s4, CX - 24, CY - 34, scale=1.15)
    draw_brick_chimney(s4, CX + 8, CY - 34, 16)
    draw_brick_chimney(s4, CX + 36, CY - 14, 12)
    # 三户错落彩色圆门！
    draw_round_door(s4, CX - 6, CY - 18, 7, DOOR_AMBER, with_window=True)     # 上层琥珀金圆门
    draw_round_door(s4, CX - 32, CY + 8, 7, DOOR_TEAL, with_window=False)    # 左侧碧青圆门
    draw_round_door(s4, CX + 24, CY + 6, 8, DOOR_EMERALD, with_window=True)  # 右前翡翠绿大圆门
    # 门前蜿蜒浅溪与精致小石拱桥！
    draw_pool(s4, CX - 10, CY + 24, 28, 8, (PAL["water_d"], PAL["water_m"], PAL["water_l"], PAL["water_h"]))
    # 小石桥跨越浅溪
    for dx in range(-10, 11):
        arch = int(round(math.cos(dx / 10.0 * math.pi * 0.5) * 4))
        for dy in range(-3, 3):
            c = PAL["stone_h"] if (dy == -3 or dx < 0) else PAL["stone_m"]
            put(s4, CX - 8 + dx, CY + 22 - arch + dy, c)
    # 前右木栅栏菜园与暖光花园路灯
    draw_picket_fence(s4, CX + 14, CY + 22, CX + 42, CY + 28, posts=6)
    draw_picket_fence(s4, CX + 42, CY + 28, CX + 58, CY + 18, posts=5)
    for lx, ly in ((-44, 16), (6, 18), (48, 16)):
        draw_line(s4, CX + lx, CY + ly, CX + lx, CY + ly - 9, PAL["wood_d"])
        put(s4, CX + lx, CY + ly - 10, PAL["gold_h"])
        put(s4, CX + lx, CY + ly - 11, PAL["snow"])
    for fx, fy, fc in ((-48, 8, PAL["sakura_h"]), (-16, -24, PAL["gold_h"]), (16, -22, PAL["snow"]), (46, 6, PAL["sakura_h"]), (30, 22, PAL["gold_h"])):
        _draw_flower_tuft(s4, CX + fx, CY + fy, fc)

    base = "/assets/landmarks/land/hobbit-hill-burrows"
    return save_landmark(
        pub / "land/hobbit-hill-burrows",
        [s1, s2, s3, s4],
        {
            "id": "hobbit-hill-burrows",
            "name": "霍比特圆门山丘洞屋",
            "subtitle": "翠绿草丘 → 圆木洞门 → 烟囱菜园 → 多户山丘村落",
            "theme": "land",
            "medium": "land",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "翠绿草丘", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "圆木洞门", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 10, "dy": 1, "color": "#ffe28a"}]},
                {"stage": 3, "label": "烟囱菜园", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 8, "dy": 1, "color": "#ffe28a"}]},
                {
                    "stage": 4,
                    "label": "多户山丘村落",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 10, "dy": -19, "color": "#ffe28a"},
                        {"dx": 40, "dy": 5, "color": "#ffe28a"},
                        {"dx": 6, "dy": 8, "color": "#fff0a0"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 8, "dy": -52, "seed": 501},
                        {"type": "chimney_smoke", "dx": 36, "dy": -28, "seed": 502},
                        {"type": "fireflies", "dx": 0, "dy": -4, "rx": 52, "ry": 24, "count": 14, "color": "#ffe89a"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 2. LAND: 兵马俑考古坑
# =============================================================================
def craft_terracotta_excavation_pit(pub: Path) -> dict:
    """陆地：兵马俑考古坑：黄土探方 → 初露陶俑 → 持戟军阵坑 → 战车战马考古大棚"""
    W, H = 184, 142
    CX, CY = 92, 90

    CLAY_H = (224, 166, 122, 255)
    CLAY_M = (186, 126, 84, 255)
    CLAY_D = (138, 88, 56, 255)
    ARMOR_H = (116, 86, 68, 255)
    ARMOR_M = (86, 62, 50, 255)
    ARMOR_D = (58, 42, 36, 255)
    PIT_FLOOR = (114, 82, 52, 255)
    PIT_FLOOR_D = (96, 68, 42, 255)
    PIT_WALL_L = (168, 126, 78, 255)
    PIT_WALL_LD = (146, 108, 66, 255)
    PIT_WALL_R = (136, 98, 60, 255)
    PIT_WALL_RD = (114, 80, 48, 255)
    BRONZE_H = (136, 206, 178, 255)
    BRONZE_M = (88, 152, 128, 255)
    BRONZE_D = (52, 102, 86, 255)

    def draw_pit_trench(img: Image.Image, cx: int, cy: int, rx: int, ry: int, depth: int) -> None:
        """清晰阶梯下凹等距黄土探方坑：外围夯土沿 + 分层黄土坑壁 + 青砖铺地坑底"""
        # 外围柔和黄土围沿（零饼干厚壁，锯齿自然贴合草地）
        for dy in range(-ry - 4, ry + 5):
            span = int(round((rx + 6) * (1 - abs(dy) / max(1, ry + 5))))
            for dx in range(-span, span + 1):
                d_edge = abs(dx) / max(1, rx + 5) + abs(dy) / max(1, ry + 4)
                if d_edge < 0.92 or hash2(dx, dy, rx + ry) > 0.36:
                    c = LOESS_TOP[0] if (dx < 0 and dy < 0) else (LOESS_TOP[1] if hash2(dx, dy, 7) > 0.35 else LOESS_L[0])
                    put(img, cx + dx, cy + dy, c)
        # 内凹阶梯坑壁（后左壁暖光夯土层理 + 后右壁背光夯土层理）与青灰陶砖坑底
        for dy in range(-ry, ry + 1):
            span = int(round(rx * (1 - abs(dy) / max(1, ry))))
            for dx in range(-span, span + 1):
                top_edge = -int(round(ry * (1 - abs(dx) / max(1, rx))))
                rel_d = dy - top_edge
                if rel_d < depth:
                    strata = (rel_d % 3 == 0)
                    if dx < 0:
                        c = PIT_WALL_LD if strata else PIT_WALL_L
                    else:
                        c = PIT_WALL_RD if strata else PIT_WALL_R
                else:
                    # 一号坑经典青砖铺地隐约纹理
                    tile = ((dx + dy * 2) % 7 == 0) or ((dx - dy * 2) % 7 == 0)
                    c = PIT_FLOOR_D if tile else (PIT_FLOOR if hash2(dx, dy, 21) > 0.3 else PIT_FLOOR_D)
                put(img, cx + dx, cy + dy, c)

    def draw_rammed_partition(img: Image.Image, x0: int, y0: int, length: int, h: int = 6) -> None:
        """兵马俑一号坑标志性阶梯状黄土过洞隔墙（沿 2:1 等距方向斜切坑体）"""
        for i in range(length + 1):
            px = x0 + i
            py = y0 + i // 2
            for dz in range(h):
                c_l = LOESS_TOP[0] if dz == h - 1 else (LOESS_L[0] if dz % 2 == 0 else LOESS_L[1])
                c_r = LOESS_TOP[1] if dz == h - 1 else LOESS_R[0]
                put(img, px, py - dz, c_l)
                put(img, px + 1, py - dz, c_l)
                put(img, px + 2, py - dz, c_r)

    def draw_warrior(img: Image.Image, wx: int, wy: int, emerged: float = 1.0, has_spear: bool = True) -> None:
        """高辨识度微缩兵马俑（清晰大尺度：暗陶发髻/兜鍪 + 暖陶面容 + 宽肩札甲甲片 + 暖赭陶战袍 + 笔直青铜长戈/长矛！）"""
        body_h = max(5, int(round(11 * emerged)))
        # 1. 底座/双足与暖赭战袍下摆
        if emerged > 0.75:
            for dx in (-2, -1, 0, 1, 2):
                put(img, wx + dx, wy, ARMOR_D if abs(dx) == 2 else CLAY_D)
            for dz in range(1, 5):
                for dx in (-2, -1, 0, 1, 2):
                    c = CLAY_H if dx < 0 else (CLAY_M if dx <= 1 else CLAY_D)
                    put(img, wx + dx, wy - dz, c)
        # 2. 宽肩铠甲胸甲（深褐陶甲片 + 亮边肩甲，一眼区别于小泥柱！）
        armor_bot = 4 if emerged > 0.75 else 0
        armor_top = body_h
        for dz in range(armor_bot, armor_top):
            hw = 3 if dz >= armor_top - 3 else 2
            for dx in range(-hw, hw + 1):
                is_plate = (dz % 2 == 0)
                if dx == -hw:
                    c = CLAY_H if dz < armor_top - 1 else ARMOR_H
                elif dx == hw:
                    c = CLAY_D if dz < armor_top - 1 else ARMOR_D
                else:
                    c = ARMOR_H if (dx < 0 and not is_plate) else (ARMOR_M if dx <= 0 else ARMOR_D)
                put(img, wx + dx, wy - dz, c)
        # 3. 陶俑脖颈、立体陶头与标志性偏顶发髻（秦俑高髻！）
        hy = wy - armor_top
        put(img, wx, hy, CLAY_D)
        for dy_h in (-3, -2, -1):
            for dx_h in (-1, 0, 1):
                c = CLAY_H if dx_h < 0 else (CLAY_M if dx_h == 0 else CLAY_D)
                if dy_h == -2 and dx_h == 0:
                    c = CLAY_H
                put(img, wx + dx_h, hy + dy_h, c)
        # 标志性深陶偏右顶发髻（topknot）
        put(img, wx, hy - 4, ARMOR_D)
        put(img, wx + 1, hy - 4, ARMOR_M)
        put(img, wx + 1, hy - 5, ARMOR_D)
        # 4. 手持竖立青铜长戈/长矛（军阵灵魂辨识点！）
        if has_spear and emerged >= 0.85:
            sx = wx + 3
            for dz in range(0, 18):
                put(img, sx, wy - dz, PAL["wood_h"] if dz % 3 == 0 else PAL["wood_d"])
            # 青铜戈头（亮铜绿锋刃+横勾）
            put(img, sx, wy - 18, BRONZE_H)
            put(img, sx, wy - 19, PAL["snow"])
            put(img, sx - 1, wy - 17, BRONZE_H)
            put(img, sx - 2, wy - 17, BRONZE_M)

    def draw_war_chariot(img: Image.Image, cx: int, cy: int) -> None:
        """高精雕青铜战车与双拉车陶战马（S4 镇坑之宝！）"""
        # 1. 右后方青铜战车车厢 + 双大辐轮 + 驭手陶俑 + 青铜华盖
        # 后轮
        _ellipse(img, cx + 15, cy + 1, 5.2, 5.2, lambda x, y, nx, ny: BRONZE_D if (nx * nx + ny * ny) > 0.54 else (PAL["gold_m"] if (nx * nx + ny * ny) < 0.18 else None))
        # 战车青铜车舆（带金饰边）
        draw_iso_box(img, cx + 10, cy + 2, 9, 5, 8, (BRONZE_H, BRONZE_M), (BRONZE_M, BRONZE_D), (BRONZE_D, PAL["obs_d"]), PAL["obs_d"], 25)
        for dx_r in range(-7, 8, 3):
            put(img, cx + 10 + dx_r, cy - 6, PAL["gold_h"])
        # 车内站立驭手秦俑
        draw_warrior(img, cx + 10, cy - 4, emerged=0.85, has_spear=False)
        # 华盖伞杆与青铜伞顶
        draw_line(img, cx + 12, cy - 5, cx + 12, cy - 17, PAL["gold_m"])
        draw_dome(img, cx + 12, cy - 16, 10, 4, (BRONZE_D, BRONZE_M, BRONZE_H, PAL["ivory_h"]), rim=PAL["gold_h"])
        # 前轮（清晰铜绿辐条大车轮）
        _ellipse(img, cx + 3, cy + 6, 5.5, 5.5, lambda x, y, nx, ny: BRONZE_H if (nx * nx + ny * ny) > 0.56 else (PAL["gold_h"] if (nx * nx + ny * ny) < 0.22 else None))
        draw_line(img, cx + 3, cy + 1, cx + 3, cy + 11, BRONZE_M)
        draw_line(img, cx - 2, cy + 6, cx + 8, cy + 6, BRONZE_M)
        put(img, cx + 3, cy + 6, PAL["gold_h"])

        # 2. 双青铜辕杆连向前左方两匹健硕陶战马
        draw_line(img, cx + 2, cy + 1, cx - 14, cy - 5, BRONZE_H)
        draw_line(img, cx + 1, cy + 4, cx - 18, cy + 1, BRONZE_M)
        for mx, my in ((cx - 11, cy - 4), (cx - 19, cy + 2)):
            # 陶战马四腿（带马蹄）
            for lx in (-4, -2, 2, 4):
                for dz in range(1, 6):
                    put(img, mx + lx, my + dz, CLAY_D if dz > 3 else CLAY_M)
            # 健硕马躯干与马臀
            for dy_b in (-3, -2, -1, 0):
                for dx_b in range(-5, 6):
                    if abs(dx_b) == 5 and dy_b in (-3, 0):
                        continue
                    c = CLAY_H if (dy_b < -1 or dx_b < -1) else (CLAY_M if dy_b < 0 else CLAY_D)
                    put(img, mx + dx_b, my + dy_b, c)
            # 马尾
            draw_line(img, mx + 5, my - 2, mx + 7, my + 2, ARMOR_D)
            # 昂扬马颈与雕塑感马头 + 青铜笼头
            draw_thick_seg(img, mx - 4, my - 2, mx - 7, my - 8, 1.8, 1.3, (CLAY_D, CLAY_M, CLAY_H, CLAY_H))
            draw_thick_seg(img, mx - 7, my - 8, mx - 11, my - 6, 1.4, 0.9, (CLAY_D, CLAY_M, CLAY_H, CLAY_H))
            put(img, mx - 7, my - 10, CLAY_H)  # 马耳
            put(img, mx - 9, my - 7, BRONZE_H)  # 青铜马勒

    def draw_corner_canopy(img: Image.Image) -> None:
        """后左角敞开式木构考古保护顶棚：利落框定坑角并挂暖光考古灯，绝不遮挡坑内军阵与战车！"""
        # 4 根木立柱落在后左坑沿外侧与后顶角
        posts = [(-62, 2), (-38, -10), (-16, -22), (-42, -24)]
        for px, py in posts:
            draw_thick_seg(img, CX + px, CY + py, CX + px, CY + py - 24, 1.8, 1.6, (PAL["wood_d"], PAL["wood_m"], PAL["wood_l"], PAL["wood_h"]))
        # 沿后左斜边伸展的利落单坡瓦楞考古保护棚顶（x: -66..-12, y: 后左上角）
        for u_i in range(54):
            u = u_i / 53.0
            rx_base = int(round((CX - 66) + u * 54))
            ry_base = int(round((CY - 22) - u * 26))
            for w_i in range(-12, 13):
                px = rx_base + w_i
                py = ry_base + w_i // 2 - (4 if w_i < 0 else 0)
                rib = (u_i % 5 == 0)
                if w_i == -12 or w_i == 12 or u_i in (0, 53):
                    c = PAL["wood_h"]
                elif rib:
                    c = PAL["stone_h"]
                else:
                    c = PAL["stone_l"] if w_i < 0 else PAL["stone_m"]
                put(img, px, py, c)
        # 棚檐下垂挂 2 盏暖黄考古照明灯
        for lx, ly in ((-50, -18), (-28, -29)):
            draw_line(img, CX + lx, CY + ly, CX + lx, CY + ly + 5, PAL["wood_d"])
            put(img, CX + lx, CY + ly + 6, PAL["gold_h"])
            put(img, CX + lx - 1, CY + ly + 6, PAL["gold_m"])
            put(img, CX + lx + 1, CY + ly + 6, PAL["gold_m"])
            put(img, CX + lx, CY + ly + 7, PAL["snow"])

    # S1: 黄土探方（清晰凹陷黄土探方坑 + 四角测绘木桩拉线 + 筛土架与陶片）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pit_trench(s1, CX, CY + 6, 34, 17, depth=6)
    for sx, sy in ((-32, 6), (32, 6), (0, -10), (0, 22)):
        for dz in range(7):
            put(s1, CX + sx, CY + sy - dz, PAL["wood_h"] if dz > 4 else PAL["wood_m"])
        put(s1, CX + sx, CY + sy - 7, PAL["cloth_h"])
    draw_line(s1, CX - 32, CY, CX, CY - 16, PAL["ivory_h"])
    draw_line(s1, CX, CY - 16, CX + 32, CY, PAL["ivory_h"])
    draw_iso_box(s1, CX + 28, CY + 18, 7, 4, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 22)
    # 坑底初现陶俑碎片
    for fx, fy in ((-6, 8), (4, 11), (10, 6)):
        put(s1, CX + fx, CY + fy, CLAY_H)
        put(s1, CX + fx + 1, CY + fy, CLAY_M)

    # S2: 初露陶俑（探方加深 + 夯土隔墙 + 半身破土而出的兵马俑头肩甲！）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pit_trench(s2, CX, CY + 6, 44, 22, depth=9)
    draw_rammed_partition(s2, CX - 18, CY - 2, 34, h=5)
    for wx, wy in ((-18, 8), (-8, 12), (4, 16), (-4, -1), (8, 3), (18, 7)):
        draw_warrior(s2, CX + wx, CY + wy, emerged=0.62, has_spear=False)
    draw_iso_box(s2, CX - 40, CY + 14, 7, 4, 4, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 23)

    # S3: 持戟军阵坑（宽阔阶梯深坑 + 双条夯土过洞隔墙 + 12 尊持青铜长戈兵马俑整齐方阵！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pit_trench(s3, CX, CY + 8, 58, 29, depth=11)
    # 后排走廊兵马俑
    for wx, wy in ((-22, -6), (-10, -2), (2, 2), (14, 6)):
        draw_warrior(s3, CX + wx, CY + wy, emerged=1.0, has_spear=True)
    # 中央夯土隔墙
    draw_rammed_partition(s3, CX - 30, CY - 4, 52, h=6)
    # 中排走廊兵马俑
    for wx, wy in ((-30, 8), (-18, 12), (-6, 16), (6, 20), (18, 24)):
        draw_warrior(s3, CX + wx, CY + wy, emerged=1.0, has_spear=True)
    # 前排夯土隔墙与先锋陶俑
    draw_rammed_partition(s3, CX - 38, CY + 10, 46, h=5)
    for wx, wy in ((-24, 24), (-12, 28), (0, 32)):
        draw_warrior(s3, CX + wx, CY + wy, emerged=1.0, has_spear=True)

    # S4: 战车考古大棚（宏伟全坑 3 过洞 + 16 尊持戈兵马俑军阵 + 中央青铜战车双陶战马 + 后左角敞开式考古保护大棚与暖灯！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pit_trench(s4, CX + 4, CY + 10, 68, 34, depth=12)
    # 第 1 过洞（后排持戈兵马俑方阵）
    for wx, wy in ((-16, -10), (-4, -6), (8, -2), (20, 2), (32, 6)):
        draw_warrior(s4, CX + wx, CY + wy, emerged=1.0, has_spear=True)
    # 第 1 道夯土隔墙
    draw_rammed_partition(s4, CX - 28, CY - 8, 62, h=6)
    # 第 2 过洞（宽阔主过洞：左侧步兵方阵 + 右中镇坑之宝青铜战车与双拉车陶战马！）
    for wx, wy in ((-38, 4), (-26, 8)):
        draw_warrior(s4, CX + wx, CY + wy, emerged=1.0, has_spear=True)
    draw_war_chariot(s4, CX + 18, CY + 14)
    # 第 2 道夯土隔墙
    draw_rammed_partition(s4, CX - 42, CY + 10, 56, h=6)
    # 第 3 过洞（前排威武先锋持戈兵马俑方阵！）
    for wx, wy in ((-36, 22), (-24, 26), (-12, 30), (0, 34), (12, 30), (24, 26), (36, 22)):
        draw_warrior(s4, CX + wx, CY + wy, emerged=1.0, has_spear=True)
    # 坑前右侧参观木栏杆与介绍木牌
    draw_line(s4, CX + 22, CY + 36, CX + 58, CY + 18, PAL["wood_h"])
    for rx_p in (24, 36, 48, 58):
        ry_p = 36 - (rx_p - 22) // 2
        draw_line(s4, CX + rx_p, CY + ry_p, CX + rx_p, CY + ry_p + 5, PAL["wood_d"])
    # 后左角利落敞开式木构考古保护大棚（框住后左角，100% 露出坑内军阵与青铜战车！）
    draw_corner_canopy(s4)

    base = "/assets/landmarks/land/terracotta-excavation-pit"
    return save_landmark(
        pub / "land/terracotta-excavation-pit",
        [s1, s2, s3, s4],
        {
            "id": "terracotta-excavation-pit",
            "name": "兵马俑考古坑",
            "subtitle": "黄土探方 → 初露陶俑 → 持戟军阵坑 → 战车战马考古大棚",
            "theme": "land",
            "medium": "land",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.40,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "黄土探方", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "初露陶俑", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "持戟军阵坑", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "战车考古大棚",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -50, "dy": -12, "color": "#ffe89a"},
                        {"dx": -28, "dy": -23, "color": "#fff4b8"},
                    ],
                    "animFx": [
                        {"type": "volcanic_ash_dust", "dx": 4, "dy": 6, "rx": 54, "ry": 24, "count": 14},
                        {"type": "fireflies", "dx": -18, "dy": -14, "rx": 44, "ry": 18, "count": 10, "color": "#ffe89a"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. LAND: 烽火长城段
# =============================================================================
def craft_great_wall_beacon_tower(pub: Path) -> dict:
    """陆地：烽火长城段：夯土烽墩 → 连绵砖墙 → 敌楼长城 → 烽火狼烟万里长城"""
    W, H = 180, 144
    CX, CY = 90, 98

    def draw_wall_segment(img: Image.Image, x0: int, y0: int, x1: int, y1: int, height: int = 14, half_w: int = 5) -> None:
        """沿山脊连续绘制带清晰立体厚度与垛口（crenellations）的青砖长城墙体（两端深入敌楼中心无缝咬合！）"""
        steps = max(12, int(math.hypot(x1 - x0, y1 - y0) * 1.8))
        for i in range(steps + 1):
            u = i / steps
            px = int(round(x0 + (x1 - x0) * u))
            py = int(round(y0 + (y1 - y0) * u))
            # 沿垂直墙面方向画立体墙身 + 顶面宽阔青砖步道
            for w_i in range(-half_w, half_w + 1):
                wy_off = abs(w_i) // 3
                for dz in range(height):
                    brick = (dz % 3 == 0) or ((i // 2 + (dz // 3) * 2) % 5 == 0)
                    if w_i < 0:
                        c = PAL["stone_m"] if brick else PAL["stone_l"]
                    elif w_i == 0:
                        c = PAL["stone_l"] if dz % 2 == 0 else PAL["stone_m"]
                    else:
                        c = PAL["stone_d"] if brick else PAL["stone_m"]
                    put(img, px + w_i, py + wy_off - dz, c)
                # 城墙顶面步道（亮青砖）
                put(img, px + w_i, py + wy_off - height, PAL["stone_h"] if w_i <= 0 else PAL["stone_l"])
                put(img, px + w_i, py + wy_off - height - 1, PAL["stone_h"] if w_i < 0 else PAL["stone_m"])
            # 标志性内外双侧矩形城垛口
            if (i // 4) % 2 == 0:
                for dz in (1, 2, 3, 4):
                    put(img, px - half_w, py + half_w // 3 - height - dz, PAL["stone_h"])
                    put(img, px - half_w + 1, py + half_w // 3 - height - dz, PAL["stone_l"])
                    put(img, px + half_w, py + half_w // 3 - height - dz, PAL["stone_m"])

    def draw_watchtower(img: Image.Image, tx: int, ty: int, rx: int, ry: int, h: int, two_tier: bool = True, lit_beacon: bool = False) -> None:
        """雄伟青砖长城敌楼（与城墙砌体无缝咬合，带拱形箭窗、女墙垛口、二层箭楼与冲天烽火！）"""
        draw_iso_box(img, tx, ty, rx, ry, h, STONE_TOP, STONE_L, STONE_R, PAL["obs_d"], tx + h)
        # 左右两面拱形箭窗与城墙入口券门
        for side in (-1, 1):
            for k in (-1, 1):
                wx = tx + side * (rx // 2) + k * 3
                wy = ty - h // 2 + (rx // 4) - 1
                for dz in range(5):
                    if dz == 4 and k == 1:
                        continue
                    put(img, wx, wy - dz, PAL["obs_d"])
                    put(img, wx + side, wy - dz, PAL["obs_m"])
        # 顶层一圈城垛口
        top_y = ty - h
        for dx in range(-rx, rx + 1, 4):
            vy = int(round(ry * (1 - abs(dx) / max(1, rx))))
            for dz in range(3):
                put(img, tx + dx, top_y + vy - dz, PAL["stone_h"] if dx <= 0 else PAL["stone_l"])
                put(img, tx + dx, top_y - vy - dz, PAL["stone_l"])
        if two_tier:
            draw_iso_box(img, tx, top_y + 2, max(7, rx - 5), max(4, ry - 3), max(9, h // 2), STONE_TOP, STONE_L, STONE_R, PAL["obs_d"], tx + 7)
            t2_y = top_y + 2 - max(9, h // 2)
            if not lit_beacon:
                draw_gable_roof(img, tx, t2_y + 1, max(9, rx - 3), max(5, ry - 2), 8, PAL["stone_m"], PAL["stone_d"], PAL["stone_h"], upturn=True)
            else:
                draw_iso_box(img, tx, t2_y + 1, 6, 3, 4, (PAL["lava_l"], PAL["lava_m"]), STONE_L, STONE_R, PAL["obs_d"], 33)
                for dy in range(15):
                    hw = max(1, int(round(5.2 * (1.0 - dy / 16.0))))
                    sway = int(round(math.sin(dy * 0.58) * 1.4))
                    for dx in range(-hw, hw + 1):
                        c = PAL["gold_h"] if (dy < 6 and abs(dx) <= 1) else (PAL["lava_l"] if dy < 11 else PAL["lava_m"])
                        put(img, tx + dx + sway, t2_y - 3 - dy, c)

    # S1: 夯土烽墩（翠绿山脊上的古老夯土烽火台）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_hill_mound(s1, CX, CY + 6, 34, 14, 14, seed=31)
    draw_iso_box(s1, CX, CY + 2, 13, 7, 15, LOESS_TOP, LOESS_L, LOESS_R, PAL["wood_d"], 31)
    draw_brazier(s1, CX, CY - 13, lit=False)

    # S2: 砖石城墙（无缝衔接的青砖垛口长城沿山脊连续攀升）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_hill_mound(s2, CX - 18, CY + 8, 30, 13, 13, seed=32)
    _draw_hill_mound(s2, CX + 18, CY, 32, 14, 16, seed=33)
    draw_wall_segment(s2, CX - 48, CY + 14, CX, CY - 4, height=13, half_w=5)
    draw_wall_segment(s2, CX - 2, CY - 4, CX + 48, CY + 12, height=13, half_w=5)

    # S3: 雄伟敌楼（左后墙体与前右墙体两端直插敌楼中心砌体，0 缝隙完美咬合！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_hill_mound(s3, CX - 26, CY + 10, 34, 14, 15, seed=34)
    _draw_hill_mound(s3, CX + 14, CY - 2, 40, 17, 20, seed=35)
    # 1. 先画左后方城墙，直插进中心敌楼核心 (CX, CY - 4)
    draw_wall_segment(s3, CX - 56, CY + 16, CX, CY - 4, height=14, half_w=5)
    # 2. 画中心雄伟敌楼，精准包覆左后墙体接头
    draw_watchtower(s3, CX, CY - 2, 15, 8, 21, two_tier=True, lit_beacon=False)
    # 3. 画前右方城墙，直接从敌楼前右石壁内部 (CX + 8, CY + 2) 伸出并一路向下绵延，物理零断缝！
    draw_wall_segment(s3, CX + 7, CY + 1, CX + 56, CY + 16, height=14, half_w=5)

    # S4: 烽火狼烟万里长城（三脊苍翠松林 + S形连续蜿蜒长城 + 双敌楼物理零缝咬合 + 猎猎红旌旗 + 主敌楼冲天烽火！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_hill_mound(s4, CX - 36, CY + 12, 36, 15, 16, seed=36)
    _draw_hill_mound(s4, CX + 6, CY - 4, 44, 18, 24, seed=37)
    _draw_hill_mound(s4, CX + 42, CY + 10, 32, 14, 16, seed=38)
    # 苍翠山松点缀山脊两侧
    for px, py in ((-58, 16), (-18, 20), (22, 20), (58, 14), (-14, -18), (44, -6)):
        draw_canopy(s4, CX + px, CY + py - 6, 7, 6, (PAL["pine_d"], PAL["pine_m"], PAL["pine_l"], PAL["leaf_h"], PAL["leaf_p"]), px + 10)
        draw_line(s4, CX + px, CY + py, CX + px, CY + py - 4, PAL["wood_d"])
    # 1. 最远左后段城墙 -> 直插前左副敌楼中心 (CX - 32, CY + 6)
    draw_wall_segment(s4, CX - 66, CY + 18, CX - 32, CY + 6, height=13, half_w=5)
    # 2. 中段城墙：从前左副敌楼中心 (CX - 32, CY + 6) 无缝攀升直插中后主敌楼中心 (CX + 8, CY - 10)！
    draw_wall_segment(s4, CX - 32, CY + 6, CX + 8, CY - 10, height=15, half_w=5)
    # 3. 绘制中后宏伟主敌楼（严密包覆中段城墙末端）+ 冲天炽烈烽火 + 战旗
    draw_watchtower(s4, CX + 8, CY - 8, 16, 9, 23, two_tier=True, lit_beacon=True)
    draw_line(s4, CX + 22, CY - 30, CX + 22, CY - 45, PAL["wood_h"])
    draw_banner(s4, CX + 23, CY - 44, length=11, height=4)
    # 4. 前右段城墙：直接从主敌楼前右石壁内部 (CX + 16, CY - 4) 无缝伸出并绵延至右前山脊！
    draw_wall_segment(s4, CX + 15, CY - 5, CX + 64, CY + 14, height=14, half_w=5)
    # 5. 绘制前左副敌楼（严密包覆左段与中段城墙交汇处，物理零缝隙！）+ 迎风红旗
    draw_watchtower(s4, CX - 32, CY + 8, 12, 6, 17, two_tier=False, lit_beacon=False)
    draw_line(s4, CX - 32, CY - 10, CX - 32, CY - 25, PAL["wood_h"])
    draw_banner(s4, CX - 31, CY - 24, length=10, height=4)

    base = "/assets/landmarks/land/great-wall-beacon-tower"
    return save_landmark(
        pub / "land/great-wall-beacon-tower",
        [s1, s2, s3, s4],
        {
            "id": "great-wall-beacon-tower",
            "name": "烽火长城段",
            "subtitle": "夯土烽墩 → 连绵砖墙 → 敌楼长城 → 烽火狼烟万里长城",
            "theme": "land",
            "medium": "land",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.40,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "夯土烽墩", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "连绵砖墙", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "雄伟敌楼", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "烽火狼烟长城",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 8, "dy": -52, "color": "#ff9a38"},
                        {"dx": 8, "dy": -58, "color": "#ffe88a"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 8, "dy": -62, "seed": 503},
                        {"type": "fireflies", "dx": 8, "dy": -46, "rx": 24, "ry": 16, "count": 12, "color": "#ffaa44"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 4. LAND: 红谷仓羊群牧场
# =============================================================================
def craft_red_barn_sheep_pasture(pub: Path) -> dict:
    """陆地：红谷仓羊群牧场：围栏草坡 → 经典红谷仓 → 筒仓干草卷 → 羊群牧场庄园"""
    W, H = 178, 138
    CX, CY = 89, 92

    def draw_split_fence(img: Image.Image, x0: int, y0: int, x1: int, y1: int, posts: int = 5) -> None:
        draw_line(img, x0, y0 - 2, x1, y1 - 2, PAL["wood_l"])
        draw_line(img, x0, y0 - 5, x1, y1 - 5, PAL["wood_h"])
        for i in range(posts + 1):
            u = i / max(1, posts)
            px = int(round(x0 + (x1 - x0) * u))
            py = int(round(y0 + (y1 - y0) * u))
            for dz in range(7):
                put(img, px, py - dz, PAL["wood_h"] if dz > 4 else PAL["wood_m"])

    def draw_red_barn(img: Image.Image, bx: int, by: int, scale: float = 1.0, lit_lantern: bool = False) -> None:
        """经典北美红木谷仓（白色 X 交叉谷仓大门 + 经典折坡复式屋顶 Gambrel Roof，绝不加风车！）"""
        rx = int(round(22 * scale))
        ry = int(round(12 * scale))
        bh = int(round(18 * scale))
        draw_ground_shadow(img, bx + 2, by + 3, rx + 2, ry + 1, GRASS_SHAD, GRASS_SHAD_OUT)
        draw_iso_box(img, bx, by, rx, ry, bh, RED_BARN_TOP, RED_BARN_L, RED_BARN_R, PAL["wood_d"], 41)
        # 左侧前墙经典白色 X 交叉谷仓双开门
        dx0, dx1 = bx - rx + 5, bx - 4
        dy_bot = by + int(round(ry * 0.55))
        door_h = int(round(11 * scale))
        for x in range(dx0, dx1 + 1):
            slope = int(round((x - dx0) * 0.5))
            for dz in range(door_h):
                is_trim = (x == dx0 or x == dx1 or dz == 0 or dz == door_h - 1 or x == (dx0 + dx1) // 2)
                put(img, x, dy_bot + slope - dz, PAL["ivory_h"] if is_trim else RED_BARN_L[1])
        # 白色 X 交叉木条
        draw_line(img, dx0, dy_bot, dx1, dy_bot + (dx1 - dx0) // 2 - door_h + 1, PAL["ivory_h"])
        draw_line(img, dx0, dy_bot - door_h + 1, dx1, dy_bot + (dx1 - dx0) // 2, PAL["ivory_h"])
        # 经典复式折坡红谷仓屋顶（Gambrel Roof + 白色檐口）
        top_y = by - bh + 2
        roof_h = int(round(14 * scale))
        for i in range(roof_h):
            t = i / max(1, roof_h - 1)
            # 前半段陡、后半段缓的经典谷仓折坡轮廓
            shrink = t * 0.35 if t < 0.5 else 0.35 + (t - 0.5) * 1.1
            cur_rx = max(2, int(round((rx + 2) * (1.0 - shrink))))
            cur_ry = max(1, int(round((ry + 1) * (1.0 - shrink))))
            for dy in range(-cur_ry, cur_ry + 1):
                span = max(0, int(round(cur_rx * (1 - abs(dy) / max(1, cur_ry)))))
                for dx in range(-span, span + 1):
                    if i == 0 and abs(dx) >= span - 1:
                        c = PAL["ivory_h"]
                    elif dx == 0:
                        c = PAL["ivory_m"]
                    elif dx < 0:
                        c = PAL["stone_l"] if i > roof_h // 2 else PAL["stone_m"]
                    else:
                        c = PAL["stone_m"] if i > roof_h // 2 else PAL["stone_d"]
                    put(img, bx + dx, top_y - i + dy, c)
        # 屋顶正中通风小阁楼（Cupola）
        draw_iso_box(img, bx, top_y - roof_h + 2, 4, 2, 5, (PAL["ivory_h"], PAL["ivory_m"]), RED_BARN_L, RED_BARN_R, PAL["wood_d"], 42)
        draw_gable_roof(img, bx, top_y - roof_h - 3, 5, 3, 4, PAL["stone_m"], PAL["stone_d"], PAL["stone_h"])
        # 谷仓门上方暖黄马灯
        if lit_lantern:
            lx = (dx0 + dx1) // 2
            ly = dy_bot - door_h - 1
            put(img, lx, ly, PAL["gold_h"])
            put(img, lx, ly + 1, PAL["snow"])

    def draw_silo(img: Image.Image, sx: int, sy: int, r: int = 8, h: int = 30) -> None:
        """高耸圆柱形粮食筒仓 + 金属银灰穹顶"""
        draw_ground_shadow(img, sx + 1, sy + 2, r + 1, r // 2 + 1, GRASS_SHAD, GRASS_SHAD_OUT)
        for dz in range(h):
            band = (dz % 6 == 0)
            for dx in range(-r, r + 1):
                arc = int(round(math.sqrt(max(0.0, 1.0 - (dx / max(1, r)) ** 2)) * (r // 2)))
                light = -dx / max(1, r)
                if band:
                    c = PAL["stone_d"]
                elif light > 0.35:
                    c = PAL["ivory_h"]
                elif light > -0.15:
                    c = PAL["ivory_m"]
                else:
                    c = PAL["ivory_d"]
                put(img, sx + dx, sy + arc - dz, c)
        # 银灰圆顶向下压入 2px 紧扣筒仓
        draw_dome(img, sx, sy - h + 2, r, r - 1, (PAL["stone_d"], PAL["stone_m"], PAL["stone_l"], PAL["stone_h"]), rim=PAL["stone_d"])

    def draw_hay_bale(img: Image.Image, hx: int, hy: int) -> None:
        """金黄圆滚滚干草卷"""
        draw_ground_shadow(img, hx + 1, hy + 2, 5, 3, GRASS_SHAD, GRASS_SHAD_OUT)
        _ellipse(img, hx, hy, 4.5, 3.2, lambda x, y, nx, ny: PAL["gold_h"] if ny < -0.2 else (PAL["gold_l"] if nx < 0 else PAL["gold_m"]))
        # 螺旋端面
        _ellipse(img, hx - 2.5, hy + 0.5, 2.2, 2.4, lambda x, y, nx, ny: PAL["gold_d"] if (abs(nx) < 0.35 and abs(ny) < 0.35) else PAL["gold_l"])

    def draw_sheep(img: Image.Image, sx: int, sy: int, facing_left: bool = True) -> None:
        """蓬松白绒绒小绵羊（黑脸小头 + 蓬松白毛团 + 四条细小黑腿）"""
        # 四条小腿
        for lx in (-2, -1, 1, 2):
            put(img, sx + lx, sy + 2, PAL["obs_m"])
            put(img, sx + lx, sy + 3, PAL["obs_d"])
        # 蓬松白云般羊毛身躯
        _ellipse(img, sx, sy, 4.2, 2.8, lambda x, y, nx, ny: PAL["snow"] if ny < 0 else PAL["ivory_h"])
        _ellipse(img, sx - 1.5, sy - 1, 2.4, 2.0, lambda x, y, nx, ny: PAL["snow"])
        # 小黑脸与垂耳
        hx = sx - 4 if facing_left else sx + 4
        _ellipse(img, hx, sy - 1, 1.8, 1.6, lambda x, y, nx, ny: PAL["obs_m"] if ny < 0 else PAL["obs_d"])
        put(img, hx, sy - 2, PAL["ivory_h"])  # 头顶一撮小白毛

    def draw_sheepdog(img: Image.Image, dx: int, dy: int) -> None:
        """黑白边境牧羊犬"""
        for lx in (-2, 0, 2):
            put(img, dx + lx, dy + 2, PAL["obs_d"])
        _ellipse(img, dx, dy, 3.5, 2.0, lambda x, y, nx, ny: PAL["ivory_h"] if abs(nx) < 0.35 else PAL["obs_d"])
        put(img, dx + 3, dy - 1, PAL["obs_d"])
        put(img, dx + 4, dy - 1, PAL["ivory_h"])
        put(img, dx - 3, dy - 1, PAL["ivory_h"])

    # S1: 围栏草坡（木栅栏牧场 + 饮水槽）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_split_fence(s1, CX - 30, CY + 4, CX, CY - 10, posts=5)
    draw_split_fence(s1, CX, CY - 10, CX + 30, CY + 4, posts=5)
    draw_iso_box(s1, CX, CY + 8, 9, 4, 4, (PAL["water_h"], PAL["water_m"]), WOOD_L, WOOD_R, PAL["wood_d"], 43)

    # S2: 经典红谷仓（精致等距红谷仓，无风车）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_split_fence(s2, CX - 42, CY + 12, CX - 18, CY + 22, posts=4)
    draw_red_barn(s2, CX, CY + 2, scale=0.95, lit_lantern=False)

    # S3: 筒仓干草卷（红谷仓 + 高耸圆柱筒仓 + 金黄干草卷）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_silo(s3, CX + 22, CY - 6, r=8, h=30)
    draw_red_barn(s3, CX - 6, CY + 2, scale=1.02, lit_lantern=True)
    draw_hay_bale(s3, CX + 30, CY + 14)
    draw_hay_bale(s3, CX + 18, CY + 19)
    draw_hay_bale(s3, CX - 36, CY + 16)
    draw_split_fence(s3, CX - 48, CY + 10, CX - 14, CY + 26, posts=5)

    # S4: 羊群牧场庄园（红谷仓 + 筒仓 + 7 只蓬松白绵羊 + 牧羊犬 + 干草卷 + 围栏花境 + 暖光马灯！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 后排围栏
    draw_split_fence(s4, CX - 62, CY - 4, CX - 26, CY - 20, posts=5)
    draw_split_fence(s4, CX + 26, CY - 16, CX + 62, CY, posts=5)
    # 筒仓 + 经典红谷仓（偏后落位，留出宽广前牧场！）
    draw_silo(s4, CX + 20, CY - 14, r=9, h=34)
    draw_red_barn(s4, CX - 8, CY - 6, scale=1.08, lit_lantern=True)
    # 金黄干草卷
    draw_hay_bale(s4, CX + 40, CY - 2)
    draw_hay_bale(s4, CX + 48, CY + 4)
    draw_hay_bale(s4, CX - 46, CY + 2)
    # 牧场饮水槽
    draw_iso_box(s4, CX + 34, CY + 14, 8, 4, 4, (PAL["water_h"], PAL["water_m"]), WOOD_L, WOOD_R, PAL["wood_d"], 45)
    # 7 只大小错落的蓬松白绵羊 + 1 只黑白牧羊犬！
    sheep_coords = [
        (-42, 16, False),
        (-28, 22, True),
        (-16, 15, False),
        (-2, 24, True),
        (12, 18, True),
        (24, 24, False),
        (42, 18, True),
    ]
    for sx, sy, fl in sheep_coords:
        draw_sheep(s4, CX + sx, CY + sy, facing_left=fl)
    draw_sheepdog(s4, CX + 4, CY + 12)
    # 前缘木栅栏与野花花境
    draw_split_fence(s4, CX - 58, CY + 14, CX - 18, CY + 32, posts=6)
    draw_split_fence(s4, CX + 18, CY + 32, CX + 58, CY + 14, posts=6)
    for fx, fy, fc in ((-52, 18, PAL["gold_h"]), (-36, 26, PAL["sakura_h"]), (32, 26, PAL["gold_h"]), (50, 18, PAL["snow"])):
        _draw_flower_tuft(s4, CX + fx, CY + fy, fc)

    base = "/assets/landmarks/land/red-barn-sheep-pasture"
    return save_landmark(
        pub / "land/red-barn-sheep-pasture",
        [s1, s2, s3, s4],
        {
            "id": "red-barn-sheep-pasture",
            "name": "红谷仓羊群牧场",
            "subtitle": "围栏草坡 → 经典红谷仓 → 筒仓干草卷 → 羊群牧场庄园",
            "theme": "land",
            "medium": "land",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "围栏草坡", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "经典红谷仓", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "筒仓干草卷", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -18, "dy": -4, "color": "#ffe28a"}]},
                {
                    "stage": 4,
                    "label": "羊群牧场庄园",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -20, "dy": -12, "color": "#ffe89a"},
                        {"dx": -8, "dy": -40, "color": "#fff4c0"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -8, "dy": -46, "seed": 504},
                        {"type": "fireflies", "dx": 0, "dy": 6, "rx": 54, "ry": 22, "count": 12, "color": "#fff0a0"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 5. LAND: 巨型蒲公英草原
# =============================================================================
def craft_giant_dandelion_meadow(pub: Path) -> dict:
    """陆地：巨型蒲公英草原：嫩绿幼芽 → 灿烂黄花 → 绒白花球 → 擎天蒲公英奇观"""
    W, H = 174, 144
    CX, CY = 87, 98

    STEM_4 = (PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_p"])

    def draw_leaf_rosette(img: Image.Image, cx: int, cy: int, scale: float = 1.0) -> None:
        draw_ground_shadow(img, cx + 1, cy + 2, 16 * scale, 7 * scale, GRASS_SHAD, GRASS_SHAD_OUT)
        for deg in range(0, 360, 45):
            rad = math.radians(deg)
            ln = 16 * scale
            x1 = cx + math.cos(rad) * ln
            y1 = cy + math.sin(rad) * ln * 0.48 - 2 * scale
            draw_thick_seg(img, cx, cy, x1, y1, 2.6 * scale, 0.9 * scale, STEM_4)

    def draw_yellow_bloom(img: Image.Image, bx: int, by: int, tx: int, ty: int, r: int) -> None:
        # 优雅弯曲花茎
        mx = (bx + tx) / 2.0 - (tx - bx) * 0.15
        my = (by + ty) / 2.0
        draw_3d_tapered_tube(img, [(bx, by, 2.2), (mx, my, 1.8), (tx, ty + 2, 1.5)], (PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"], PAL["leaf_p"]))
        # 绿色花萼
        _ellipse(img, tx, ty + 3, r * 0.55, r * 0.35, lambda x, y, nx, ny: PAL["leaf_m"])
        # 蓬松灿烂明黄蒲公英花冠
        def bloom_fn(x: int, y: int, nx: float, ny: float) -> RGBA:
            d = math.hypot(nx, ny)
            ang = math.atan2(ny, nx)
            if d > 0.82 + 0.18 * math.sin(ang * 10):
                return None  # type: ignore
            if d < 0.35:
                return PAL["gold_d"]
            return PAL["gold_h"] if (nx + ny) < 0 else PAL["gold_l"]

        _ellipse(img, tx, ty, r, r * 0.82, bloom_fn)

    def draw_puffball(img: Image.Image, bx: int, by: int, tx: int, ty: int, r: int, glowing: bool = False) -> None:
        """绒白蓬松半透蒲公英大花球（绝不悬空，粗花茎直插球心！）"""
        mx = (bx + tx) / 2.0 + (4 if tx >= bx else -4)
        my = (by + ty) / 2.0
        draw_3d_tapered_tube(
            img,
            [(bx, by, max(1.8, r * 0.14)), (mx, my, max(1.5, r * 0.11)), (tx, ty + 2, max(1.3, r * 0.09))],
            (PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"], PAL["leaf_p"]),
        )
        # 外层细密绒毛放射冠（半透柔和冰白/乳白）
        for deg in range(0, 360, 12):
            rad = math.radians(deg)
            ex = int(round(tx + math.cos(rad) * r))
            ey = int(round(ty + math.sin(rad) * r))
            draw_line(img, tx, ty, ex, ey, (226, 236, 244, 210) if deg % 24 == 0 else (246, 250, 255, 235))
            # 绒毛末梢白星点
            put(img, ex, ey, PAL["snow"])
        # 绒球蓬松主体光晕
        def puff_fn(x: int, y: int, nx: float, ny: float) -> RGBA | None:
            d = math.hypot(nx, ny)
            if d > 0.96:
                return None
            n = hash2(x, y, r + tx)
            if d < 0.24:
                return PAL["gold_h"] if glowing else PAL["ivory_d"]
            if d > 0.72:
                return PAL["snow"] if n > 0.32 else (216, 230, 240, 220)
            light = -nx * 0.4 - ny * 0.5
            if light > 0.25:
                return PAL["snow"]
            if light > -0.2:
                return PAL["ivory_h"] if n > 0.25 else (228, 238, 246, 240)
            return (198, 214, 226, 240)

        _ellipse(img, tx, ty, r * 0.92, r * 0.92, puff_fn)

    # S1: 嫩绿幼芽（锯齿翡翠蒲公英莲座叶 + 嫩芽）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_leaf_rosette(s1, CX, CY + 6, scale=1.05)
    _ellipse(s1, CX, CY + 2, 4, 3, lambda x, y, nx, ny: PAL["leaf_p"] if ny < 0 else PAL["leaf_h"])

    # S2: 灿烂黄花（高茎灿烂大黄蒲公英花朵与花苞）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_leaf_rosette(s2, CX, CY + 8, scale=1.25)
    draw_yellow_bloom(s2, CX - 4, CY + 6, CX - 18, CY - 16, 8)
    draw_yellow_bloom(s2, CX + 4, CY + 6, CX + 20, CY - 12, 7)
    draw_yellow_bloom(s2, CX, CY + 4, CX + 2, CY - 26, 10)

    # S3: 绒白花球（3 株高低错落的巨型绒白蒲公英花球）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_leaf_rosette(s3, CX - 6, CY + 8, scale=1.35)
    draw_leaf_rosette(s3, CX + 22, CY + 12, scale=0.95)
    draw_yellow_bloom(s3, CX + 22, CY + 12, CX + 34, CY - 4, 6)
    draw_puffball(s3, CX - 12, CY + 6, CX - 28, CY - 26, 13, glowing=False)
    draw_puffball(s3, CX + 10, CY + 8, CX + 24, CY - 30, 14, glowing=False)
    draw_puffball(s3, CX - 2, CY + 6, CX - 2, CY - 44, 17, glowing=True)

    # S4: 擎天蒲公英奇观（巨型发光主绒球 + 4 株环绕高低错落绒球/黄花 + 阳光草原野花 + 垂直重叠衔接的飘散白绒伞，确保 0 透明断层！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_leaf_rosette(s4, CX, CY + 10, scale=1.65)
    draw_leaf_rosette(s4, CX - 34, CY + 14, scale=1.05)
    draw_leaf_rosette(s4, CX + 36, CY + 14, scale=1.05)
    # 左右灿烂黄花点缀
    draw_yellow_bloom(s4, CX - 34, CY + 14, CX - 50, CY - 6, 7)
    draw_yellow_bloom(s4, CX + 36, CY + 14, CX + 52, CY - 8, 7)
    draw_yellow_bloom(s4, CX + 24, CY + 16, CX + 36, CY + 2, 5)
    # 中型绒球群
    draw_puffball(s4, CX - 18, CY + 10, CX - 38, CY - 34, 15, glowing=False)
    draw_puffball(s4, CX + 18, CY + 10, CX + 36, CY - 38, 16, glowing=False)
    draw_puffball(s4, CX - 6, CY + 12, CX - 16, CY - 18, 11, glowing=False)
    # 中央擎天巨型发光蒲公英绒球！
    draw_puffball(s4, CX, CY + 8, CX + 2, CY - 58, 25, glowing=True)
    # 几朵与主绒球/侧绒球在垂直高度上紧密重叠的飘散小伞籽（绝不产生空行断层）
    for sx, sy in ((-18, -56), (30, -64), (48, -48), (-52, -38)):
        draw_line(s4, CX + sx, CY + sy, CX + sx - 2, CY + sy + 4, PAL["ivory_h"])
        put(s4, CX + sx - 2, CY + sy - 1, PAL["snow"])
        put(s4, CX + sx + 2, CY + sy - 1, PAL["snow"])
        put(s4, CX + sx, CY + sy - 2, PAL["snow"])
    for fx, fy, fc in ((-46, 20, PAL["gold_h"]), (-20, 24, PAL["sakura_h"]), (18, 24, PAL["snow"]), (46, 20, PAL["gold_h"])):
        _draw_flower_tuft(s4, CX + fx, CY + fy, fc)

    base = "/assets/landmarks/land/giant-dandelion-meadow"
    return save_landmark(
        pub / "land/giant-dandelion-meadow",
        [s1, s2, s3, s4],
        {
            "id": "giant-dandelion-meadow",
            "name": "巨型蒲公英草原",
            "subtitle": "嫩绿幼芽 → 灿烂黄花 → 绒白花球 → 擎天蒲公英奇观",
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
                {"stage": 1, "label": "嫩绿幼芽", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "灿烂黄花", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "绒白花球", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -2, "dy": -44, "color": "#fff8dc"}]},
                {
                    "stage": 4,
                    "label": "擎天蒲公英奇观",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 2, "dy": -58, "color": "#fffce6"},
                        {"dx": -38, "dy": -34, "color": "#eef8ff"},
                        {"dx": 36, "dy": -38, "color": "#eef8ff"},
                    ],
                    "animFx": [
                        {"type": "snowfall", "dx": 0, "dy": -44, "span": 64, "count": 16},
                        {"type": "fireflies", "dx": 0, "dy": -34, "rx": 54, "ry": 28, "count": 14, "color": "#fff8d6"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 6. LAND: 中世纪山丘尖顶古堡（彻底移除护城河！改为稳稳扎根翠绿山坡与石阶花园的欧式童话石砌古堡！）
# =============================================================================
def craft_moated_drawbridge_castle(pub: Path) -> dict:
    """陆地：中世纪山丘古堡：石阶拱门基座 → 城墙圆塔庭院 → 钴蓝尖顶主堡 → 欧式童话山丘古堡"""
    W, H = 180, 152
    CX, CY = 90, 106

    SLATE_H = (126, 174, 224, 255)
    SLATE_L = (84, 130, 184, 255)
    SLATE_M = (54, 88, 138, 255)
    SLATE_D = (34, 58, 96, 255)
    CASTLE_TOP = (PAL["ivory_h"], PAL["stone_h"])
    CASTLE_L = (PAL["ivory_m"], PAL["stone_l"])
    CASTLE_R = (PAL["stone_m"], PAL["stone_d"])

    def draw_cypress_tree(img: Image.Image, tx: int, ty: int, h: int = 18) -> None:
        draw_line(img, tx, ty, tx, ty - 3, PAL["wood_d"])
        for dz in range(2, h):
            t = (dz - 2) / max(1, h - 3)
            hw = max(0, int(round(3.4 * math.sin(t * math.pi * 0.88 + 0.15) * (1.0 - t * 0.35))))
            for dx in range(-hw, hw + 1):
                c = PAL["leaf_m"] if dx < 0 else (PAL["pine_l"] if dx == 0 else PAL["pine_d"])
                put(img, tx + dx, ty - dz, c)

    def draw_stone_stairs(img: Image.Image, x0: int, y0: int, steps: int = 6) -> None:
        """从古堡拱门一路拾级而下融入翠绿草坡的石阶"""
        for s in range(steps):
            sx = x0 - s * 2
            sy = y0 + s * 2
            for dx in range(-6, 7):
                c = PAL["ivory_h"] if dx <= 0 else PAL["stone_l"]
                put(img, sx + dx, sy + dx // 3, c)
                put(img, sx + dx, sy + dx // 3 + 1, PAL["stone_d"])

    def draw_arched_gate(img: Image.Image, gx: int, gy: int, w: int = 5, h: int = 10) -> None:
        """精致欧式石砌拱门 + 厚重拱形橡木铁钉大门"""
        for dz in range(h + 2):
            for dx in range(-w - 2, w + 3):
                if dz > h - 2 and abs(dx) > w - (dz - (h - 2)):
                    continue
                is_arch = (abs(dx) >= w or dz >= h - 1)
                if is_arch:
                    c = PAL["ivory_h"] if dx <= 0 else PAL["stone_l"]
                else:
                    plank = (dx % 2 == 0)
                    c = PAL["wood_m"] if plank else PAL["wood_d"]
                    if dz in (3, 6) and abs(dx) <= w - 1:
                        c = PAL["obs_m"]  # 铁艺门箍
                put(img, gx + dx, gy - dz, c)

    def draw_arched_window(img: Image.Image, wx: int, wy: int, h: int = 6) -> None:
        for dz in range(h):
            put(img, wx, wy - dz, PAL["gold_h"] if dz > 1 else PAL["gold_m"])
            put(img, wx + 1, wy - dz, PAL["snow"] if dz == h - 2 else PAL["gold_h"])
        put(img, wx, wy - h, PAL["ivory_h"])
        put(img, wx + 1, wy - h, PAL["stone_l"])

    def draw_conical_turret(
        img: Image.Image,
        tx: int,
        ty: int,
        r: int,
        h: int,
        roof_h: int,
        with_flag: bool = False,
        glowing: bool = True,
    ) -> None:
        """精细圆柱石塔 + 檐口石托 + 紧扣压入的深钴蓝圆锥尖顶 + 金饰尖与绯红旌旗"""
        for dz in range(h):
            brick = (dz % 4 == 0)
            for dx in range(-r, r + 1):
                arc = int(round(math.sqrt(max(0.0, 1.0 - (dx / max(1, r)) ** 2)) * max(2, r // 2)))
                light = -dx / max(1, r)
                if dz >= h - 3:
                    # 塔顶石砌挑檐（corbelled machicolations）
                    c = PAL["ivory_h"] if (dx % 2 == 0 and light > -0.2) else PAL["stone_m"]
                elif brick:
                    c = PAL["stone_d"]
                elif light > 0.35:
                    c = PAL["ivory_h"]
                elif light > -0.1:
                    c = PAL["stone_l"]
                else:
                    c = PAL["stone_m"]
                put(img, tx + dx, ty + arc - dz, c)
        if glowing:
            draw_arched_window(img, tx - 1, ty - h // 2 + 1, h=4)
        # 钴蓝尖顶向下压入 3px 紧扣塔身（零断层！）
        ry_base = ty - h + 3
        for dz in range(roof_h):
            t = dz / max(1, roof_h - 1)
            hw = max(0, int(round((r + 2) * (1.0 - t * 0.94))))
            for dx in range(-hw, hw + 1):
                shingle = (dz % 3 == 0 and (dx + dz) % 2 == 0)
                if dx < -hw // 3:
                    c = SLATE_H if not shingle else SLATE_L
                elif dx <= 0:
                    c = SLATE_L if not shingle else SLATE_M
                elif dx <= hw // 2:
                    c = SLATE_M
                else:
                    c = SLATE_D
                put(img, tx + dx, ry_base - dz, c)
        tip_y = ry_base - roof_h
        put(img, tx, tip_y, PAL["gold_h"])
        if with_flag:
            draw_line(img, tx, tip_y, tx, tip_y - 8, PAL["gold_h"])
            draw_banner(img, tx + 1, tip_y - 8, length=9, height=3)

    # S1: 翠绿草坡上的阶梯石砌基座 + 拱门门楼基部 + 石阶
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_hill_mound(s1, CX, CY + 10, 48, 20, 14, seed=61)
    draw_iso_box(s1, CX, CY + 6, 26, 13, 6, CASTLE_TOP, CASTLE_L, CASTLE_R, PAL["stone_d"], 61)
    draw_iso_box(s1, CX - 10, CY + 4, 10, 5, 11, CASTLE_TOP, CASTLE_L, CASTLE_R, PAL["stone_d"], 62)
    draw_arched_gate(s1, CX - 12, CY + 8, w=4, h=8)
    draw_stone_stairs(s1, CX - 16, CY + 12, steps=4)
    for fx, fy, fc in ((-34, 12, PAL["gold_h"]), (30, 14, PAL["sakura_h"]), (16, 18, PAL["snow"])):
        _draw_flower_tuft(s1, CX + fx, CY + fy, fc)

    # S2: 垛口石砌外城墙 + 转角圆塔 + 鹅卵石中庭 + 石阶
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_hill_mound(s2, CX, CY + 10, 56, 23, 16, seed=62)
    draw_iso_box(s2, CX, CY + 6, 32, 16, 16, CASTLE_TOP, CASTLE_L, CASTLE_R, PAL["stone_d"], 63)
    # 城墙顶垛口与内部鹅卵石庭院
    for dx in range(-32, 33, 5):
        vy = int(round(16 * (1 - abs(dx) / 32.0)))
        for dz in range(3):
            put(s2, CX + dx, CY - 10 + vy - dz, PAL["ivory_h"] if dx <= 0 else PAL["stone_l"])
    draw_arched_gate(s2, CX - 16, CY + 12, w=4, h=9)
    draw_stone_stairs(s2, CX - 20, CY + 15, steps=5)
    # 三座稳固转角圆鼓塔
    for tx, ty in ((-28, 6), (28, 6), (0, -8)):
        for dz in range(21):
            for dx in range(-6, 7):
                arc = int(round(math.sqrt(max(0.0, 1.0 - (dx / 6.0) ** 2)) * 3))
                c = PAL["ivory_h"] if dx < -2 else (PAL["stone_l"] if dx <= 1 else PAL["stone_m"])
                put(s2, CX + tx + dx, CY + ty + arc - dz, c)
    draw_cypress_tree(s2, CX + 44, CY + 8, 17)
    draw_cypress_tree(s2, CX - 44, CY + 10, 15)

    # S3: 高耸主堡 + 陡峭钴蓝圆锥尖顶 + 暖光拱窗 + 山坡丝柏
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_hill_mound(s3, CX, CY + 12, 62, 25, 18, seed=63)
    draw_cypress_tree(s3, CX - 48, CY + 8, 20)
    draw_cypress_tree(s3, CX + 48, CY + 6, 22)
    draw_iso_box(s3, CX, CY + 6, 34, 17, 18, CASTLE_TOP, CASTLE_L, CASTLE_R, PAL["stone_d"], 64)
    draw_arched_gate(s3, CX - 16, CY + 14, w=4, h=10)
    draw_stone_stairs(s3, CX - 20, CY + 17, steps=5)
    draw_conical_turret(s3, CX - 28, CY + 6, 7, 25, 14, with_flag=False)
    draw_conical_turret(s3, CX + 28, CY + 6, 7, 25, 14, with_flag=False)
    # 中心高耸石砌主堡（Keep）+ 陡峭钴蓝屋顶与暖光拱窗
    draw_iso_box(s3, CX + 2, CY - 4, 16, 8, 22, CASTLE_TOP, CASTLE_L, CASTLE_R, PAL["stone_d"], 65)
    draw_arched_window(s3, CX - 4, CY - 10, h=5)
    draw_arched_window(s3, CX + 6, CY - 10, h=5)
    draw_conical_turret(s3, CX + 2, CY - 14, 10, 26, 20, with_flag=True)

    # S4: 宏伟非对称欧式童话山丘古堡（无护城河！高耸主堡 + 4 座高低错落钴蓝尖顶塔楼 + 暖金大厅花窗 + 迎风绯红旌旗 + 拾级石阶 + 繁花城堡花园与丝柏林！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 翠绿山丘底座与两侧起伏草坡
    _draw_hill_mound(s4, CX, CY + 12, 70, 27, 20, seed=64)
    _draw_hill_mound(s4, CX - 38, CY + 14, 28, 13, 12, seed=65)
    _draw_hill_mound(s4, CX + 40, CY + 12, 30, 14, 14, seed=66)
    # 后坡与两侧苍翠丝柏与橡树丛
    draw_cypress_tree(s4, CX - 56, CY + 8, 24)
    draw_cypress_tree(s4, CX - 48, CY + 14, 19)
    draw_cypress_tree(s4, CX + 56, CY + 6, 25)
    draw_cypress_tree(s4, CX + 48, CY + 14, 19)
    draw_canopy(s4, CX - 42, CY + 2, 11, 7, GRASS_5, 67)
    draw_canopy(s4, CX + 44, CY + 2, 12, 7, GRASS_5, 68)
    # 厚重石砌外城墙与阶梯露台
    draw_iso_box(s4, CX, CY + 8, 38, 19, 19, CASTLE_TOP, CASTLE_L, CASTLE_R, PAL["stone_d"], 66)
    # 外城墙垛口
    for dx in range(-36, 37, 5):
        vy = int(round(19 * (1 - abs(dx) / 38.0)))
        for dz in range(3):
            put(s4, CX + dx, CY - 11 + vy - dz, PAL["ivory_h"] if dx <= 0 else PAL["stone_l"])
    # 宏伟石砌拱门门楼 + 拾级而下的石阶大道！
    draw_iso_box(s4, CX - 18, CY + 14, 10, 5, 16, CASTLE_TOP, CASTLE_L, CASTLE_R, PAL["stone_d"], 67)
    draw_arched_gate(s4, CX - 18, CY + 16, w=5, h=10)
    draw_stone_stairs(s4, CX - 22, CY + 19, steps=6)
    # 右翼宏伟骑士宴会大厅（配陡峭钴蓝双坡屋顶与三扇暖金彩绘花窗！）
    draw_iso_box(s4, CX + 12, CY - 2, 19, 10, 22, CASTLE_TOP, CASTLE_L, CASTLE_R, PAL["stone_d"], 68)
    draw_gable_roof(s4, CX + 12, CY - 23, 21, 11, 13, SLATE_L, SLATE_D, SLATE_H, upturn=False)
    for wx, wy in ((4, -6), (12, -2), (20, -6), (18, 6), (26, 2)):
        draw_arched_window(s4, CX + wx, CY + wy, h=6)
    # 4 座非对称错落钴蓝尖顶圆塔 + 1 座擎天主堡尖塔（高低、粗细错落，极富童话古堡剪影！）
    draw_conical_turret(s4, CX - 34, CY + 6, 8, 28, 17, with_flag=True)     # 前左堡垒塔
    draw_conical_turret(s4, CX - 14, CY - 14, 6, 32, 18, with_flag=False)   # 后左修长童话塔
    draw_conical_turret(s4, CX + 34, CY + 4, 8, 32, 19, with_flag=True)     # 右侧高挑瞭望塔
    draw_conical_turret(s4, CX + 22, CY - 16, 6, 26, 15, with_flag=False)   # 后右副塔
    # 中央擎天主堡尖塔（最高主视觉核心 + 飘扬绯红王旗！）
    draw_conical_turret(s4, CX + 2, CY - 14, 11, 40, 26, with_flag=True)
    # 城堡前坡繁花花园与暖光庭院路灯
    for lx, ly in ((-34, 20), (-6, 24), (24, 20)):
        draw_line(s4, CX + lx, CY + ly, CX + lx, CY + ly - 7, PAL["obs_m"])
        put(s4, CX + lx, CY + ly - 8, PAL["gold_h"])
        put(s4, CX + lx, CY + ly - 9, PAL["snow"])
    for fx, fy, fc in (
        (-48, 18, PAL["sakura_h"]), (-38, 24, PAL["gold_h"]), (-12, 27, PAL["cloth_h"]),
        (6, 26, PAL["sakura_p"]), (18, 24, PAL["gold_h"]), (36, 20, PAL["sakura_h"]),
        (48, 16, PAL["snow"]), (2, 22, PAL["shroom_h"]),
    ):
        _draw_flower_tuft(s4, CX + fx, CY + fy, fc)

    base = "/assets/landmarks/land/moated-drawbridge-castle"
    return save_landmark(
        pub / "land/moated-drawbridge-castle",
        [s1, s2, s3, s4],
        {
            "id": "moated-drawbridge-castle",
            "name": "中世纪山丘古堡",
            "subtitle": "石阶拱门基座 → 城墙圆塔庭院 → 钴蓝尖顶主堡 → 欧式童话山丘古堡",
            "theme": "land",
            "medium": "land",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.40,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "石阶门基", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "城墙庭院", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "尖顶主堡", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 2, "dy": -24, "color": "#ffe89a"}]},
                {
                    "stage": 4,
                    "label": "童话山丘古堡",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 12, "dy": -4, "color": "#ffe89a"},
                        {"dx": 20, "dy": 4, "color": "#fff0a0"},
                        {"dx": 2, "dy": -36, "color": "#ffe89a"},
                    ],
                    "animFx": [
                        {"type": "fireflies", "dx": 0, "dy": -10, "rx": 54, "ry": 24, "count": 14, "color": "#ffe89a"},
                        {"type": "drifting_clouds", "dx": 0, "dy": -68, "span": 64, "count": 3},
                    ],
                },
            ],
        },
    )


def build_pack_batch5_land(pub: Path) -> list[dict]:
    return [
        craft_hobbit_hill_burrows(pub),
        craft_terracotta_excavation_pit(pub),
        craft_great_wall_beacon_tower(pub),
        craft_red_barn_sheep_pasture(pub),
        craft_giant_dandelion_meadow(pub),
        craft_moated_drawbridge_castle(pub),
    ]
