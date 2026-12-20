"""
灵屿 · 第四批精选扩充（Part C：液态星光 × 7 套旗舰高精雕奇观）
1. 月光水晶大莲花台（nebula-crystal-lotus）
2. 浮空星海云端灯塔城（floating-star-citadel）
3. 银河热气球星港码头（starlight-balloon-port）
4. 宇宙星历黄金日晷广场（celestial-sundial-plaza）
5. 星海纸船与银河折纸舰队（starlight-origami-fleet）
6. 星尘音乐盒旋转水晶芭蕾台（stardust-music-box-stage）
7. 星座玻璃花房观星亭（constellation-glass-observatory）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from import_ai_landmark import add_biome_bottom_underglow, draw_biome_foundation_skirt
from landmark_engine import (
    PAL,
    draw_3d_tapered_tube,
    draw_crystal,
    draw_dome,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_sparkle,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

STAR_TOP = (PAL["star_p"], PAL["star_h"])
STAR_L = (PAL["star_h"], PAL["star_l"])
STAR_R = (PAL["star_l"], PAL["star_m"])
MOON_TOP = ((246, 248, 255, 255), (218, 228, 252, 255))
MOON_L = ((222, 232, 252, 255), (178, 196, 238, 255))
MOON_R = ((164, 182, 228, 255), (118, 138, 196, 255))
GOLD_TOP = ((255, 244, 176, 255), (246, 206, 86, 255))
GOLD_L = ((246, 206, 86, 255), (212, 156, 42, 255))
GOLD_R = ((196, 138, 32, 255), (146, 94, 20, 255))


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
# 1. STARLIGHT: 月光水晶大莲花台
# =============================================================================
def craft_nebula_crystal_lotus(pub: Path) -> dict:
    """星光：月光水晶大莲花台：月光花芽 → 双生荧光花 → 紫晶莲瓣 → 漂浮月白紫晶大莲台"""
    W, H = 184, 146
    CX, CY = 92, 98

    P_XD = (94, 62, 168, 255)
    P_D = (142, 98, 224, 255)
    P_M = (196, 154, 252, 255)
    P_L = (232, 226, 255, 255)
    P_H = (252, 254, 255, 255)
    CY_L = (138, 246, 255, 255)

    def draw_crystal_petal(img: Image.Image, cx: int, cy: int, dx_tip: float, dy_tip: float, width: float, palette: tuple[RGBA, RGBA, RGBA, RGBA]) -> None:
        # 参考《斗破苍穹》佛怒火莲：清晰深紫蓝轮廓界限 + 多色绚丽渐变（冰青/紫罗兰/粉樱/耀金），每片花瓣层次极其分明！
        rim_c, c_d, c_m, c_h = palette
        steps = max(10, int(math.hypot(dx_tip, dy_tip) * 2.0))
        ln = max(1.0, math.hypot(dx_tip, dy_tip))
        nx, ny = -dy_tip / ln, dx_tip / ln
        for i in range(steps + 1):
            u = i / steps
            px = cx + dx_tip * u
            py = cy + dy_tip * u - math.sin(u * math.pi) * (3.5 if dy_tip < 0 else 1.5)
            w = max(0.4, (math.sin(u * math.pi) ** 0.75) * width * (1.0 - u * 0.22))
            iw = int(math.ceil(w))
            for k in range(-iw, iw + 1):
                if abs(k) >= iw - 0.5 or i == 0:
                    c = rim_c if u < 0.78 else c_d
                elif u > 0.76:
                    c = P_H
                elif u > 0.45:
                    c = c_h
                elif abs(k) < w * 0.5:
                    c = c_m
                else:
                    c = c_d
                put(img, int(round(px + nx * k)), int(round(py + ny * k)), c)

    def draw_moon_lotus(img: Image.Image, cx: int, cy: int, scale: float, rings: int = 3) -> None:
        PAL_VIO = ((48, 30, 96, 255), (108, 68, 188, 255), (168, 118, 242, 255), (228, 198, 255, 255))
        PAL_CYA = ((32, 64, 118, 255), (62, 144, 212, 255), (112, 224, 252, 255), (218, 252, 255, 255))
        PAL_PNK = ((92, 34, 88, 255), (186, 76, 152, 255), (244, 138, 202, 255), (255, 214, 242, 255))
        PAL_GLD = ((112, 74, 26, 255), (212, 148, 42, 255), (252, 208, 86, 255), (255, 246, 186, 255))
        for deg in range(0, 360, 6):
            rad = math.radians(deg)
            put(img, cx + int(round(math.cos(rad) * 34 * scale)), cy + int(round(math.sin(rad) * 13 * scale + 5 * scale)), CY_L if deg % 18 == 0 else P_M)
        if rings >= 3:
            for k, deg in enumerate(range(0, 360, 45)):
                rad = math.radians(deg)
                draw_crystal_petal(img, cx, cy, math.cos(rad) * 31 * scale, math.sin(rad) * 13 * scale - 4 * scale, 6.2 * scale, PAL_CYA if k % 2 == 0 else PAL_VIO)
        if rings >= 2:
            for k, deg in enumerate(range(22, 382, 45)):
                rad = math.radians(deg)
                draw_crystal_petal(img, cx, cy - int(round(3 * scale)), math.cos(rad) * 22 * scale, math.sin(rad) * 9 * scale - 14 * scale, 5.2 * scale, PAL_PNK if k % 2 == 0 else PAL_CYA)
        for deg in range(0, 360, 60):
            rad = math.radians(deg)
            draw_crystal_petal(img, cx, cy - int(round(6 * scale)), math.cos(rad) * 13 * scale, math.sin(rad) * 5 * scale - 21 * scale, 4.2 * scale, PAL_GLD)
        r_c = max(3, int(round(6.5 * scale)))
        _ellipse(img, cx, cy - int(round(16 * scale)), r_c, r_c,
                 lambda x, y, nx, ny: P_H if (nx * nx + ny * ny) < 0.4 else (PAL["gold_h"] if (nx * nx + ny * ny) < 0.78 else CY_L))

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_moon_lotus(s1, CX, CY + 2, 0.42, rings=1)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_moon_lotus(s2, CX - 12, CY + 4, 0.56, rings=2)
    draw_moon_lotus(s2, CX + 16, CY + 6, 0.45, rings=1)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_moon_lotus(s3, CX, CY + 2, 0.98, rings=3)
    draw_moon_lotus(s3, CX - 30, CY + 12, 0.42, rings=1)
    draw_moon_lotus(s3, CX + 32, CY + 10, 0.42, rings=1)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_moon_lotus(s4, CX, CY + 2, 1.32, rings=3)
    draw_moon_lotus(s4, CX - 42, CY + 14, 0.48, rings=2)
    draw_moon_lotus(s4, CX + 44, CY + 12, 0.46, rings=2)
    for sx, sy in ((0, -34), (-26, -24), (26, -22)):
        draw_sparkle(s4, CX + sx, CY + sy, P_H, PAL["gold_h"])

    base = "/assets/landmarks/starlight/nebula-crystal-lotus"
    return save_landmark(
        pub / "starlight/nebula-crystal-lotus",
        [s1, s2, s3, s4],
        {
            "id": "nebula-crystal-lotus",
            "name": "月光水晶大莲花台",
            "subtitle": "月光花芽 → 双生荧光花 → 紫晶莲瓣 → 漂浮月白紫晶大莲台",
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
                {"stage": 1, "label": "月光花芽", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 0, "dy": -4, "color": "#dffcff"}]},
                {"stage": 2, "label": "双生荧光花", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": -12, "dy": -4, "color": "#e0c8ff"}]},
                {"stage": 3, "label": "紫晶莲瓣", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 0, "dy": -12, "color": "#fff4b8"}]},
                {
                    "stage": 4,
                    "label": "月光水晶莲台",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -16, "color": "#fff8d6"}, {"dx": -42, "dy": 8, "color": "#9cf4ff"}, {"dx": 44, "dy": 6, "color": "#e0b4ff"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -18, "rx": 52, "ry": 24, "count": 16, "color": "#e8fdff"}],
                },
            ],
        },
    )


# =============================================================================
# 2. STARLIGHT: 浮空星海云端灯塔城
# =============================================================================
def craft_floating_star_citadel(pub: Path) -> dict:
    """星光：浮空星海云端灯塔城：浮石小塔 → 双塔星桥 → 错落星阁 → 悬浮星云上的多层尖顶星灯天空之城"""
    W, H = 186, 158
    CX, CY = 93, 108

    def draw_floating_rock(img: Image.Image, cx: int, ty: int, rx: int, depth: int) -> None:
        # 彻底去掉尖锥底座！改为层层蓬松翻涌、月白银蓝带微光的“云朵云海底座”，一眼看出是云端之城！
        C_HI = (252, 254, 255, 255)
        C_L = (224, 236, 255, 255)
        C_M = (176, 198, 242, 255)
        C_D = (122, 144, 206, 255)
        puffs = [
            (-rx * 0.68, 4, rx * 0.48, max(5, depth * 0.42)),
            (rx * 0.68, 4, rx * 0.48, max(5, depth * 0.42)),
            (-rx * 0.30, 8, rx * 0.56, max(6, depth * 0.50)),
            (rx * 0.30, 8, rx * 0.54, max(6, depth * 0.48)),
            (0, 3, rx * 0.68, max(6, depth * 0.52)),
        ]
        for ox, oy, prx, pry in puffs:
            _ellipse(img, cx + ox, ty + oy, prx, pry,
                     lambda x, y, nx, ny: C_HI if ny < -0.35 else (C_L if ny < 0.15 else (C_M if ny < 0.55 else C_D)))

    def draw_star_spire(img: Image.Image, cx: int, by: int, w: int, h: int, roof_h: int) -> None:
        draw_iso_box(img, cx, by, w, max(3, w // 2), h, MOON_TOP, MOON_L, MOON_R, PAL["star_d"], cx + h)
        # 暖金拱窗
        for wy in range(4, h - 2, 6):
            put(img, cx, by - wy, PAL["gold_h"])
            put(img, cx, by - wy - 1, PAL["snow"])
        # 蓝金尖顶塔冠
        ry = by - h
        for dz in range(roof_h):
            t = dz / max(1, roof_h - 1)
            hw = max(0, int(round((w + 2) * (1.0 - t * 0.92))))
            for dx in range(-hw, hw + 1):
                c = PAL["gold_h"] if (dz == 0 or dx == 0) else (PAL["tech_h"] if dx < 0 else PAL["star_m"])
                put(img, cx + dx, ry - dz, c)
        put(img, cx, ry - roof_h - 1, PAL["snow"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_floating_rock(s1, CX, CY - 4, 14, 14)
    draw_star_spire(s1, CX, CY - 5, 6, 14, 10)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_floating_rock(s2, CX - 16, CY - 4, 14, 15)
    draw_floating_rock(s2, CX + 18, CY - 8, 12, 13)
    draw_line(s2, CX - 6, CY - 6, CX + 10, CY - 10, PAL["gold_h"])
    draw_star_spire(s2, CX - 16, CY - 5, 7, 16, 12)
    draw_star_spire(s2, CX + 18, CY - 9, 6, 14, 10)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_floating_rock(s3, CX, CY - 8, 26, 22)
    draw_floating_rock(s3, CX - 32, CY - 2, 13, 14)
    draw_floating_rock(s3, CX + 32, CY - 4, 13, 14)
    draw_line(s3, CX - 22, CY - 4, CX - 12, CY - 10, PAL["gold_h"])
    draw_line(s3, CX + 12, CY - 10, CX + 22, CY - 6, PAL["gold_h"])
    draw_star_spire(s3, CX - 32, CY - 3, 6, 16, 12)
    draw_star_spire(s3, CX + 32, CY - 5, 6, 16, 12)
    draw_star_spire(s3, CX, CY - 9, 11, 24, 18)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 底部柔和星云环（衬托浮空城高度）
    for deg in range(0, 360, 5):
        rad = math.radians(deg)
        put(s4, CX + int(round(math.cos(rad) * 44)), CY + 12 + int(round(math.sin(rad) * 14)), PAL["tech_h"] if deg % 15 == 0 else PAL["star_l"])
    # 三座主副浮空星石岛 + 发光星光拱桥串联！
    draw_floating_rock(s4, CX - 38, CY - 6, 15, 18)
    draw_floating_rock(s4, CX + 38, CY - 8, 15, 18)
    draw_floating_rock(s4, CX, CY - 14, 30, 26)
    draw_line(s4, CX - 26, CY - 8, CX - 16, CY - 16, PAL["gold_h"])
    draw_line(s4, CX - 26, CY - 7, CX - 16, CY - 15, PAL["snow"])
    draw_line(s4, CX + 16, CY - 16, CX + 26, CY - 10, PAL["gold_h"])
    draw_line(s4, CX + 16, CY - 15, CX + 26, CY - 9, PAL["snow"])
    # 错落尖顶星光天空之城建筑群 + 中央高耸发光星海大灯塔！
    draw_star_spire(s4, CX - 38, CY - 7, 7, 20, 14)
    draw_star_spire(s4, CX + 38, CY - 9, 7, 20, 14)
    draw_star_spire(s4, CX - 14, CY - 16, 8, 22, 14)
    draw_star_spire(s4, CX + 14, CY - 16, 8, 20, 14)
    draw_star_spire(s4, CX, CY - 16, 12, 34, 22)
    draw_sparkle(s4, CX, CY - 74, PAL["snow"], PAL["gold_h"])

    base = "/assets/landmarks/starlight/floating-star-citadel"
    return save_landmark(
        pub / "starlight/floating-star-citadel",
        [s1, s2, s3, s4],
        {
            "id": "floating-star-citadel",
            "name": "浮空星海云端灯塔城",
            "subtitle": "浮石小塔 → 双塔星桥 → 错落星阁 → 悬浮星云尖顶星灯天空之城",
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
                {"stage": 1, "label": "浮石小塔", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 0, "dy": -20, "color": "#fff0a0"}]},
                {"stage": 2, "label": "双塔星桥", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": -16, "dy": -22, "color": "#ffe89a"}]},
                {"stage": 3, "label": "错落星阁", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 0, "dy": -36, "color": "#fff4b8"}]},
                {
                    "stage": 4,
                    "label": "云端星灯城",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -72, "color": "#fff8d6"}, {"dx": -38, "dy": -24, "color": "#76ecff"}, {"dx": 38, "dy": -26, "color": "#76ecff"}],
                    "animFx": [
                        {"type": "aurora_ribbon", "dx": 0, "dy": -82, "span": 62, "intensity": 1.2},
                        {"type": "fireflies", "dx": 0, "dy": -34, "rx": 54, "ry": 30, "count": 16, "color": "#fff4b8"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. STARLIGHT: 银河热气球星港码头
# =============================================================================
def craft_starlight_balloon_port(pub: Path) -> dict:
    """星光：银河热气球星港码头：星石浮台 → 锚链塔柱 → 泊位廊桥 → 停泊星云热气球的银河空港"""
    W, H = 186, 158
    CX, CY = 93, 108

    def draw_star_balloon(img: Image.Image, bx: int, by: int, r: int, anchor_x: int, anchor_y: int, gold_theme: bool = True) -> None:
        # 紧绷锚链连向码头（零悬空断层！）
        draw_line(img, bx, by + r + 8, anchor_x, anchor_y, PAL["gold_m"])
        # 吊篮与发光火苗
        for dy in range(4):
            for dx in range(-3, 4):
                put(img, bx + dx, by + r + 5 + dy, PAL["wood_h"] if dy == 0 else PAL["wood_m"])
        put(img, bx, by + r + 3, PAL["gold_h"])
        put(img, bx, by + r + 2, PAL["snow"])
        # 吊绳
        draw_line(img, bx - 3, by + r + 5, bx - r // 2, by + r - 2, PAL["gold_l"])
        draw_line(img, bx + 3, by + r + 5, bx + r // 2, by + r - 2, PAL["gold_l"])
        # 高对比月白/紫金/冰青竖条纹热气球球囊！
        for dy in range(-r, r + 2):
            ny = dy / max(1.0, r)
            w_mod = 1.0 if ny < 0.2 else max(0.38, 1.0 - (ny - 0.2) * 0.72)
            for dx in range(-r, r + 1):
                nx = dx / max(1.0, r * w_mod)
                if nx * nx + ny * ny <= 1.0:
                    stripe = int(math.floor((nx + 1.0) * 3.5)) % 2 == 0
                    if gold_theme:
                        c = PAL["snow"] if (stripe and ny < -0.1) else (PAL["gold_h"] if stripe else (PAL["shroom_h"] if ny < 0.2 else PAL["star_m"]))
                    else:
                        c = PAL["snow"] if (stripe and ny < -0.1) else (PAL["tech_h"] if stripe else (PAL["star_h"] if ny < 0.2 else PAL["star_d"]))
                    put(img, bx + dx, by + dy, c)
        # 球囊腰部装饰金环
        for dx in range(-r + 1, r):
            put(img, bx + dx, by + 1, PAL["gold_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s1, CX, CY + 4, 14, 7, 5, GOLD_TOP, GOLD_L, GOLD_R, PAL["wood_d"], 31)
    draw_star_balloon(s1, CX, CY - 24, 10, CX, CY + 1, gold_theme=True)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s2, CX, CY + 6, 18, 9, 5, GOLD_TOP, GOLD_L, GOLD_R, PAL["wood_d"], 33)
    draw_star_balloon(s2, CX + 10, CY - 34, 13, CX + 6, CY + 2, gold_theme=True)
    draw_star_balloon(s2, CX - 16, CY - 22, 9, CX - 8, CY + 3, gold_theme=False)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s3, CX, CY + 6, 20, 10, 5, GOLD_TOP, GOLD_L, GOLD_R, PAL["wood_d"], 35)
    draw_star_balloon(s3, CX + 10, CY - 44, 15, CX + 6, CY + 2, gold_theme=True)
    draw_star_balloon(s3, CX - 26, CY - 32, 11, CX - 12, CY + 3, gold_theme=False)
    draw_star_balloon(s3, CX + 34, CY - 26, 9, CX + 14, CY + 4, gold_theme=False)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 彻底去掉最下方突兀的白色砖头大底座！只保留中心精致的金色小泊台 + 5 只大大小小、高低错落的梦幻银河热气球群！
    draw_iso_box(s4, CX, CY + 8, 22, 10, 5, GOLD_TOP, GOLD_L, GOLD_R, PAL["wood_d"], 39)
    for deg in range(0, 360, 8):
        rad = math.radians(deg)
        put(s4, CX + int(round(math.cos(rad) * 38)), CY + 12 + int(round(math.sin(rad) * 13)), PAL["gold_h"] if deg % 24 == 0 else PAL["star_l"])
    draw_star_balloon(s4, CX + 8, CY - 56, 17, CX + 4, CY + 4, gold_theme=True)
    draw_star_balloon(s4, CX - 30, CY - 44, 13, CX - 12, CY + 4, gold_theme=False)
    draw_star_balloon(s4, CX + 38, CY - 38, 12, CX + 14, CY + 4, gold_theme=False)
    draw_star_balloon(s4, CX - 12, CY - 24, 9, CX - 4, CY + 6, gold_theme=True)
    draw_star_balloon(s4, CX + 24, CY - 18, 8, CX + 10, CY + 6, gold_theme=True)

    base = "/assets/landmarks/starlight/starlight-balloon-port"
    return save_landmark(
        pub / "starlight/starlight-balloon-port",
        [s1, s2, s3, s4],
        {
            "id": "starlight-balloon-port",
            "name": "银河热气球星港码头",
            "subtitle": "星石浮台 → 锚链塔柱 → 泊位廊桥 → 银河热气球星港码头",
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
                {"stage": 1, "label": "星石浮台", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "锚链塔柱", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 12, "dy": -20, "color": "#ffe89a"}]},
                {"stage": 3, "label": "泊位廊桥", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 14, "dy": -26, "color": "#fff0a0"}]},
                {
                    "stage": 4,
                    "label": "银河热气球港",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 18, "dy": -34, "color": "#fff4b8"}, {"dx": -34, "dy": -30, "color": "#9cf4ff"}, {"dx": -18, "dy": -32, "color": "#ffe89a"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -32, "rx": 54, "ry": 28, "count": 14, "color": "#fff0a0"}],
                },
            ],
        },
    )


# =============================================================================
# 4. STARLIGHT: 宇宙星历黄金日晷广场
# =============================================================================
def craft_celestial_sundial_plaza(pub: Path) -> dict:
    """星光：宇宙星历黄金日晷广场（v2 精雕升级：月白大理石阶梯星座刻度大圆盘 + 镂空耀金巨型日晷针 + 四向紫晶星灯柱！）"""
    W, H = 184, 146
    CX, CY = 92, 98

    def draw_sundial_disc(img: Image.Image, cx: int, cy: int, rx: int, ry: int, thickness: int) -> None:
        # 立体月白大理石阶梯基座 + 顶面深蓝星盘与耀金 12 宫放射刻度！
        for dz in range(thickness):
            _ellipse(img, cx, cy + thickness - dz, rx, ry, lambda x, y, nx, ny: MOON_R[0] if nx < 0 else MOON_R[1])
        _ellipse(img, cx, cy, rx, ry, lambda x, y, nx, ny: (
            PAL["gold_h"] if (nx * nx + ny * ny) > 0.86 else (
                MOON_TOP[0] if (nx * nx + ny * ny) > 0.70 else (
                    PAL["star_m"] if (nx * nx + ny * ny) > 0.25 else PAL["star_d"]
                )
            )
        ))
        # 12 宫黄金刻度辐射线
        for deg in range(0, 360, 30):
            rad = math.radians(deg)
            x1 = cx + int(round(math.cos(rad) * rx * 0.35))
            y1 = cy + int(round(math.sin(rad) * ry * 0.35))
            x2 = cx + int(round(math.cos(rad) * rx * 0.85))
            y2 = cy + int(round(math.sin(rad) * ry * 0.85))
            draw_line(img, x1, y1, x2, y2, PAL["gold_h"] if deg % 90 == 0 else PAL["gold_m"])

    def draw_gnomon(img: Image.Image, cx: int, cy: int, scale: float) -> None:
        # 经典镂空三角耀金大日晷针：精准居中在正中央直指天穹！
        gx = cx
        gy = cy - int(round(38 * scale))
        bx1 = cx - int(round(13 * scale))
        bx2 = cx + int(round(13 * scale))
        for o in (-1, 0, 1):
            draw_line(img, bx1 + o, cy, gx, gy, PAL["gold_h"] if o == 0 else PAL["gold_m"])
            draw_line(img, bx2 + o, cy, gx, gy, PAL["gold_m"] if o >= 0 else PAL["gold_h"])
        draw_line(img, cx, cy, gx, gy, PAL["snow"])
        mx, my = cx, (cy + gy) // 2 + 2
        for deg in range(0, 360, 15):
            rad = math.radians(deg)
            put(img, mx + int(round(math.cos(rad) * 5 * scale)), my + int(round(math.sin(rad) * 5 * scale)), PAL["gold_h"])
        draw_sparkle(img, gx, gy, PAL["snow"], PAL["gold_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sundial_disc(s1, CX, CY + 4, 22, 10, 4)
    draw_gnomon(s1, CX, CY + 3, 0.45)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sundial_disc(s2, CX, CY + 5, 32, 14, 5)
    draw_gnomon(s2, CX, CY + 3, 0.72)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sundial_disc(s3, CX, CY + 6, 44, 18, 6)
    draw_gnomon(s3, CX, CY + 4, 0.98)
    for sx, sy in ((-38, 0), (38, 0)):
        draw_iso_box(s3, CX + sx, CY + sy + 4, 5, 3, 14, MOON_TOP, MOON_L, MOON_R, PAL["star_d"], sx)
        draw_crystal(s3, CX + sx, CY + sy - 10, 8, 2, (PAL["star_m"], PAL["shroom_h"], PAL["tech_h"], PAL["snow"]))

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sundial_disc(s4, CX, CY + 10, 54, 22, 6)
    draw_sundial_disc(s4, CX, CY + 4, 40, 16, 4)
    # 四向大理石星座神柱 + 发光紫青星晶冠！
    for sx, sy, sh in ((-46, 2, 18), (46, 2, 18), (-26, -12, 16), (26, -12, 16)):
        draw_iso_box(s4, CX + sx, CY + sy + 4, 5, 3, sh, MOON_TOP, MOON_L, MOON_R, PAL["star_d"], sx + sy)
        draw_crystal(s4, CX + sx, CY + sy + 4 - sh, 10, 3, (PAL["star_m"], PAL["shroom_h"], PAL["tech_h"], PAL["snow"]))
    # 中央高耸耀金镂空大日晷针（精准居中！）
    draw_gnomon(s4, CX, CY + 4, 1.25)

    base = "/assets/landmarks/starlight/celestial-sundial-plaza"
    return save_landmark(
        pub / "starlight/celestial-sundial-plaza",
        [s1, s2, s3, s4],
        {
            "id": "celestial-sundial-plaza",
            "name": "宇宙星历黄金日晷广场",
            "subtitle": "星盘石刻 → 黄金晷针 → 四柱日晷 → 宇宙星历大理石黄金日晷广场",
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
                {"stage": 1, "label": "星盘石刻", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "黄金晷针", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 18, "dy": -22, "color": "#fff0a0"}]},
                {"stage": 3, "label": "四柱日晷", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 24, "dy": -30, "color": "#fff4b8"}]},
                {
                    "stage": 4,
                    "label": "星历大日晷",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 28, "dy": -42, "color": "#fff8d6"}, {"dx": -46, "dy": -18, "color": "#9cf4ff"}, {"dx": 46, "dy": -18, "color": "#e0b4ff"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -20, "rx": 52, "ry": 22, "count": 14, "color": "#ffe89a"}],
                },
            ],
        },
    )


# =============================================================================
# 5. STARLIGHT: 星海纸船与银河折纸舰队
# =============================================================================
def craft_starlight_origami_fleet(pub: Path) -> dict:
    """星光：星海纸船与银河折纸舰队：发光纸船 → 星灯小舟 → 折纸千纸鹤 → 银河月白金边折纸大帆船舰队"""
    W, H = 186, 148
    CX, CY = 93, 98

    P_H = (254, 254, 255, 255)
    P_L = (228, 238, 255, 255)
    P_M = (182, 202, 244, 255)
    P_D = (128, 152, 212, 255)

    def draw_paper_boat(img: Image.Image, cx: int, cy: int, scale: float, lantern: bool = True) -> None:
        """经典一眼认出的折纸纸船！左右尖翘船帮 + 中央三角尖顶纸帆 + 金边折痕 + 船头暖黄星灯！"""
        # 船底星光波纹
        for deg in range(0, 360, 10):
            rad = math.radians(deg)
            put(img, cx + int(round(math.cos(rad) * 20 * scale)), cy + int(round(math.sin(rad) * 6 * scale + 3 * scale)), PAL["tech_h"] if deg % 20 == 0 else PAL["star_l"])
        # 1. 中央高耸折纸三角大帆（左右明暗折面分明！）
        sh = int(round(20 * scale))
        sw = int(round(13 * scale))
        for dz in range(sh):
            t = dz / max(1, sh - 1)
            hw = max(0, int(round(sw * (1.0 - t))))
            for dx in range(-hw, hw + 1):
                if dx == 0:
                    c = PAL["gold_h"]  # 中央金线折痕
                elif dx < 0:
                    c = P_H if (dx > -hw + 2) else P_L
                else:
                    c = P_L if (dx < hw - 2) else P_M
                put(img, cx + dx, cy - 2 - dz, c)
        # 2. 经典梯形外翻折纸船身（上宽尖翘、下窄平底！）
        bh = max(4, int(round(9 * scale)))
        bw_top = int(round(22 * scale))
        bw_bot = int(round(12 * scale))
        for dz in range(bh):
            t = dz / max(1, bh - 1)
            hw = int(round(bw_bot + (bw_top - bw_bot) * t))
            for dx in range(-hw, hw + 1):
                if dz == bh - 1:
                    c = PAL["gold_h"] if abs(dx) > hw - 3 else P_H
                elif dx < 0:
                    c = P_H if dz > bh // 2 else P_L
                else:
                    c = P_M if dz > bh // 2 else P_D
                put(img, cx + dx, cy + 3 - dz, c)
        # 船头提挂一盏暖黄小星灯
        if lantern:
            lx = cx - bw_top + 1
            ly = cy + 3 - bh
            put(img, lx, ly - 1, PAL["gold_m"])
            put(img, lx, ly + 1, PAL["gold_h"])
            put(img, lx, ly + 2, PAL["snow"])

    def draw_origami_crane(img: Image.Image, cx: int, cy: int, scale: float, tint_gold: bool = False) -> None:
        """优雅凌空展翅的折纸千纸鹤！（尖长鹤颈+三角展翅+翘尾！）"""
        c_hi = PAL["gold_h"] if tint_gold else P_H
        c_mid = PAL["ivory_h"] if tint_gold else P_L
        c_sh = PAL["gold_m"] if tint_gold else P_M
        # 左右三角折纸大翼（上扬折面）
        for s in (-1, 1):
            w = max(5, int(round(12 * scale)))
            for i in range(w):
                u = i / max(1, w - 1)
                px = cx + s * i
                py = cy - int(round(u * 7 * scale))
                h = max(1, int(round((1.0 - u) * 5 * scale)))
                for dy in range(h):
                    put(img, px, py + dy, c_hi if (s < 0 and dy == 0) else (c_mid if s < 0 else c_sh))
        # 细长鹤颈与尖嘴（向左前）+ 后翘尖尾（向右后）
        draw_line(img, cx - 2, cy + 1, cx - int(round(9 * scale)), cy - int(round(6 * scale)), c_hi)
        draw_line(img, cx - int(round(9 * scale)), cy - int(round(6 * scale)), cx - int(round(12 * scale)), cy - int(round(4 * scale)), PAL["gold_h"])
        draw_line(img, cx + 2, cy + 1, cx + int(round(9 * scale)), cy - int(round(5 * scale)), c_sh)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_paper_boat(s1, CX, CY + 4, 0.72, lantern=False)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_paper_boat(s2, CX, CY + 4, 1.02, lantern=True)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_paper_boat(s3, CX - 6, CY + 6, 1.22, lantern=True)
    draw_paper_boat(s3, CX + 30, CY + 12, 0.65, lantern=True)
    draw_origami_crane(s3, CX + 14, CY - 24, 0.95, tint_gold=True)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 旗舰巨型月白金边折纸大帆船 + 5 艘大小错落护航发光纸船舰队 + 发光莲花水灯 + 4 只展翅千纸鹤！
    draw_paper_boat(s4, CX - 4, CY + 2, 1.42, lantern=True)
    draw_paper_boat(s4, CX - 46, CY + 12, 0.68, lantern=True)
    draw_paper_boat(s4, CX + 44, CY + 10, 0.72, lantern=True)
    draw_paper_boat(s4, CX - 24, CY + 22, 0.56, lantern=True)
    draw_paper_boat(s4, CX + 22, CY + 24, 0.52, lantern=True)
    draw_paper_boat(s4, CX + 38, CY - 8, 0.48, lantern=False)
    # 星海漂浮发光小水灯与折纸星点缀
    for lx, ly, lc in ((-54, 2, PAL["gold_h"]), (-10, 28, PAL["sakura_h"]), (6, 26, PAL["tech_h"]), (52, 2, PAL["gold_h"]), (-36, -6, PAL["sakura_h"])):
        _ellipse(s4, CX + lx, CY + ly, 3, 2, lambda x, y, nx, ny, c=lc: PAL["snow"] if (nx * nx + ny * ny) < 0.35 else c)
    # 船帆上方四只优雅飞翔的折纸千纸鹤
    draw_origami_crane(s4, CX - 30, CY - 26, 0.92, tint_gold=False)
    draw_origami_crane(s4, CX + 30, CY - 30, 1.02, tint_gold=True)
    draw_origami_crane(s4, CX + 4, CY - 42, 0.85, tint_gold=False)
    draw_origami_crane(s4, CX - 12, CY - 36, 0.68, tint_gold=True)
    for sx, sy in ((-38, -14), (38, -16), (0, -30)):
        draw_sparkle(s4, CX + sx, CY + sy, P_H, PAL["gold_h"])

    base = "/assets/landmarks/starlight/starlight-origami-fleet"
    return save_landmark(
        pub / "starlight/starlight-origami-fleet",
        [s1, s2, s3, s4],
        {
            "id": "starlight-origami-fleet",
            "name": "星海纸船与银河折纸舰队",
            "subtitle": "发光纸船 → 星灯小舟 → 折纸千纸鹤 → 银河月白折纸大帆船舰队",
            "theme": "starlight",
            "medium": "starlight",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "发光纸船", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "星灯小舟", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": -20, "dy": -2, "color": "#fff0a0"}]},
                {"stage": 3, "label": "折纸千纸鹤", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 14, "dy": -24, "color": "#ffe89a"}]},
                {
                    "stage": 4,
                    "label": "银河折纸舰队",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -34, "dy": -6, "color": "#fff4b8"}, {"dx": 28, "dy": -32, "color": "#ffe89a"}, {"dx": -26, "dy": -28, "color": "#dcfdff"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -20, "rx": 54, "ry": 26, "count": 16, "color": "#fff4c0"}],
                },
            ],
        },
    )


# =============================================================================
# 6. STARLIGHT: 星尘音乐盒旋转水晶芭蕾台
# =============================================================================
def craft_stardust_music_box_stage(pub: Path) -> dict:
    """星光：星尘音乐盒旋转水晶芭蕾台（v2 复古机械星海八音盒彻底重做：午夜蓝鎏金雕花盒身 + 蝴蝶发条钥匙 + 45°敞开星图镜面绒布盖 + 外露黄铜音梳齿轮 + 镜面水晶月光芭蕾舞者！）"""
    W, H = 184, 152
    CX, CY = 92, 104

    # 午夜宝石蓝烤漆木盒色板（与 starlight 板块和谐呼应又层次分明）
    LAC_TOP = ((62, 84, 158, 255), (44, 62, 124, 255))
    LAC_L = ((48, 68, 136, 255), (32, 46, 102, 255))
    LAC_R = ((30, 42, 92, 255), (18, 26, 62, 255))
    LAC_XD = (14, 18, 44, 255)
    # 盒内深紫蓝天鹅绒衬里
    VEL_D = (20, 18, 54, 255)
    VEL_M = (38, 30, 88, 255)
    VEL_L = (64, 48, 128, 255)
    # 复古精雕黄铜与鎏金
    BRASS_D = (138, 86, 18, 255)
    BRASS_M = (196, 138, 32, 255)
    BRASS_L = (240, 194, 68, 255)
    BRASS_H = (255, 244, 182, 255)

    def draw_filigree_box(img: Image.Image, cx: int, cy: int, rx: int, ry: int, h: int, hollow: bool = True, ornate: bool = True) -> None:
        """精雕午夜蓝鎏金等距音乐盒体（带雕花金边、金爪脚、钥匙锁扣与内凹天鹅绒盒腔）"""
        # 四个复古鎏金小爪脚
        for fx, fy in ((cx - rx + 2, cy + 1), (cx + rx - 2, cy + 1), (cx, cy + ry + 1)):
            put(img, fx - 1, fy, BRASS_M)
            put(img, fx, fy, BRASS_H)
            put(img, fx + 1, fy, BRASS_D)
            put(img, fx, fy + 1, BRASS_D)

        draw_iso_box(img, cx, cy, rx, ry, h, LAC_TOP, LAC_L, LAC_R, LAC_XD, 64)
        ty = cy - h

        # 顶面与底面鎏金包边线
        draw_line(img, cx - rx, cy, cx, cy + ry, BRASS_L)
        draw_line(img, cx, cy + ry, cx + rx, cy, BRASS_M)
        draw_line(img, cx - rx, ty, cx, ty + ry, BRASS_H)
        draw_line(img, cx, ty + ry, cx + rx, ty, BRASS_L)
        draw_line(img, cx - rx, ty, cx, ty - ry, BRASS_L)
        draw_line(img, cx, ty - ry, cx + rx, ty, BRASS_M)
        # 三条竖向鎏金护角包边
        draw_line(img, cx - rx, ty, cx - rx, cy, BRASS_L)
        draw_line(img, cx, ty + ry, cx, cy + ry, BRASS_H)
        draw_line(img, cx + rx, ty, cx + rx, cy, BRASS_D)

        if ornate:
            # 前左面板鎏金雕花框与复古金色锁扣
            fl_x = cx - rx // 2
            fl_y = cy + ry // 2 - h // 2
            draw_line(img, fl_x - rx // 4, fl_y - ry // 4, fl_x + rx // 4, fl_y + ry // 4, BRASS_M)
            # 精致金色锁扣牌
            for dy in (-2, -1, 0, 1):
                for dx in (-2, -1, 0, 1, 2):
                    put(img, fl_x + dx, fl_y + dy, LAC_XD if (dx == 0 and dy >= 0) else (BRASS_H if dy < 0 else BRASS_L))
            # 前右面板鎏金藤蔓星点装饰
            fr_x = cx + rx // 2
            fr_y = cy + ry // 2 - h // 2
            put(img, fr_x - 4, fr_y + 2, BRASS_M)
            put(img, fr_x + 4, fr_y - 2, BRASS_M)

        if hollow:
            # 内凹深天鹅绒音乐盒腔（立显立体盒壁厚度！）
            irx, iry = max(4, rx - 4), max(2, ry - 2)
            for dy in range(-iry, iry + 1):
                span = int(round(irx * (1.0 - abs(dy) / max(1, iry))))
                for dx in range(-span, span + 1):
                    # 后壁阴影加深，凸显真实凹陷盒腔
                    c = VEL_D if dy < -iry // 3 else (VEL_M if (dx + dy) % 4 != 0 else VEL_L)
                    put(img, cx + dx, ty + dy, c)
            # 盒腔内沿高光金线
            draw_line(img, cx - irx, ty, cx, ty + iry, BRASS_D)
            draw_line(img, cx, ty + iry, cx + irx, ty, BRASS_D)

    def draw_windup_key(img: Image.Image, kx: int, ky: int, scale: float = 1.0) -> None:
        """右壁探出的标志性复古黄铜蝴蝶发条钥匙（带锁孔底盘 + 轴杆 + 双翼镂空蝴蝶耳！）"""
        # 底盘锁孔座
        _ellipse(img, kx - 1, ky, 2.5 * scale, 3.2 * scale, lambda x, y, nx, ny: BRASS_H if nx < 0 else BRASS_D)
        # 水平/微斜伸出的黄铜轴杆
        shaft = int(round(10 * scale))
        draw_line(img, kx, ky - 1, kx + shaft, ky - 3, BRASS_H)
        draw_line(img, kx, ky, kx + shaft, ky - 2, BRASS_L)
        draw_line(img, kx, ky + 1, kx + shaft, ky - 1, BRASS_D)
        # 对称复古蝴蝶双翼指环
        bx = kx + shaft + int(round(3 * scale))
        by = ky - 2
        for wing_dy in (-1, 1):
            wcy = by + wing_dy * int(round(4.6 * scale))
            wrx = 4.2 * scale
            wry = 3.6 * scale
            for deg in range(0, 360, 15):
                rad = math.radians(deg)
                px = int(round(bx + math.cos(rad) * wrx))
                py = int(round(wcy + math.sin(rad) * wry))
                c = BRASS_H if (wing_dy < 0 and math.sin(rad) < 0) else (BRASS_L if math.cos(rad) < 0.2 else BRASS_M)
                put(img, px, py, c)
                put(img, px + 1, py, BRASS_D if math.cos(rad) > 0.3 else c)

    def draw_brass_gear(img: Image.Image, gx: int, gy: int, r: int) -> None:
        """盒内精密黄铜齿轮"""
        for deg in range(0, 360, 30):
            rad = math.radians(deg)
            tx = int(round(gx + math.cos(rad) * (r + 1.5)))
            ty = int(round(gy + math.sin(rad) * (r + 1.5) * 0.58))
            put(img, tx, ty, BRASS_H if deg < 180 else BRASS_M)
        _ellipse(img, gx, gy, r, max(1.5, r * 0.58), lambda x, y, nx, ny: VEL_D if (nx * nx + ny * ny) < 0.22 else (BRASS_H if ny < -0.2 else (BRASS_L if nx < 0.2 else BRASS_D)))

    def draw_comb_and_cylinder(img: Image.Image, cx: int, ty: int, scale: float = 1.0, with_gears: bool = True) -> None:
        """盒内左侧外露的复古黄铜带齿音梳 + 闪亮带针旋转音筒 + 咬合齿轮组"""
        # 1. 闪亮旋转黄铜音筒（带微细音针点）
        cyl_x0 = cx - int(round(20 * scale))
        cyl_y0 = ty - int(round(1 * scale))
        cyl_len = int(round(12 * scale))
        for i in range(cyl_len):
            px = cyl_x0 + i
            py = cyl_y0 - i // 2
            put(img, px, py - 2, BRASS_H)
            put(img, px, py - 1, BRASS_L if i % 3 != 0 else PAL["snow"])
            put(img, px, py, BRASS_M)
            put(img, px, py + 1, BRASS_D)
        # 2. 阶梯渐变黄金音梳齿片（一眼认出八音盒机芯！）
        comb_x0 = cx - int(round(16 * scale))
        comb_y0 = ty + int(round(3 * scale))
        teeth = max(6, int(round(9 * scale)))
        for i in range(teeth):
            tx = comb_x0 + i * 2
            ty_b = comb_y0 - i
            t_len = max(3, int(round((7 - i * 0.35) * scale)))
            draw_line(img, tx, ty_b, tx - t_len, ty_b - t_len // 2, BRASS_H if i % 2 == 0 else BRASS_L)
            put(img, tx, ty_b + 1, BRASS_D)
        # 3. 咬合黄铜齿轮
        if with_gears:
            draw_brass_gear(img, cx - int(round(24 * scale)), ty + int(round(3 * scale)), max(3, int(round(4.5 * scale))))
            draw_brass_gear(img, cx - int(round(14 * scale)), ty + int(round(7 * scale)), max(2, int(round(3.5 * scale))))

    def draw_open_starry_lid(img: Image.Image, cx: int, ty: int, rx: int, ry: int, lid_h: int) -> None:
        """
        沿后左盒棱以锐利 45° 敞开撑起的复古星图镜面盒盖：
        底部严丝合缝咬合于后左铰链边（零悬空缝隙！），内衬深蓝天鹅绒 + 鎏金星图魔镜 + 发光星座连线与弯月！
        """
        # 后左铰链边：u=0 在 (cx - rx, ty)，u=1 在 (cx, ty - ry)
        steps_u = max(40, rx * 2)
        steps_v = max(24, lid_h * 2)
        tilt_x = -lid_h * 0.28
        tilt_y = -lid_h

        for iv in range(steps_v + 1):
            v = iv / steps_v
            for iu in range(steps_u + 1):
                u = iu / steps_u
                px = int(round((cx - rx) + u * rx + v * tilt_x))
                py = int(round(ty - u * ry + v * tilt_y))
                is_outer_rim = (u < 0.06 or u > 0.94 or v < 0.06 or v > 0.94)
                is_mirror_frame = (0.14 <= u <= 0.86 and 0.14 <= v <= 0.86) and (
                    u < 0.19 or u > 0.81 or v < 0.19 or v > 0.81
                )
                in_mirror = (0.19 <= u <= 0.81 and 0.19 <= v <= 0.81)
                if is_outer_rim:
                    c = BRASS_H if (v > 0.55 and u < 0.6) else (BRASS_L if v > 0.2 else BRASS_M)
                elif is_mirror_frame:
                    c = BRASS_H if (v > 0.5) else BRASS_L
                elif in_mirror:
                    # 镜面深邃星海蓝 + 斜向玻璃反光扫光
                    sheen = abs((u * 0.8 + v * 0.6) - 0.72) < 0.08
                    if sheen:
                        c = PAL["star_l"]
                    else:
                        c = PAL["star_d"] if (u + v) < 1.05 else LAC_R[1]
                else:
                    # 鎏金框与镜面之间的深天鹅绒内衬
                    c = VEL_M if (iu + iv) % 4 != 0 else VEL_L
                put(img, px, py, c)

        # 盒盖厚度外包侧边（左上外沿立体深度）
        for iv in range(steps_v + 1):
            v = iv / steps_v
            px = int(round((cx - rx) + v * tilt_x))
            py = int(round(ty + v * tilt_y))
            put(img, px - 1, py, LAC_L[0])
            put(img, px - 2, py, LAC_R[1])

        # 盒盖内星图镜面上的发光黄金星座连线 + 璀璨星点 + 银白新月！
        def lid_pt(u: float, v: float) -> tuple[int, int]:
            return (
                int(round((cx - rx) + u * rx + v * tilt_x)),
                int(round(ty - u * ry + v * tilt_y)),
            )

        constellation = [lid_pt(0.28, 0.34), lid_pt(0.42, 0.56), lid_pt(0.58, 0.48), lid_pt(0.72, 0.68), lid_pt(0.66, 0.32)]
        for a, b in ((0, 1), (1, 2), (2, 3), (2, 4)):
            draw_line(img, constellation[a][0], constellation[a][1], constellation[b][0], constellation[b][1], PAL["star_l"])
        for sx, sy in constellation:
            put(img, sx, sy, PAL["snow"])
            put(img, sx + 1, sy, BRASS_H)
            put(img, sx, sy - 1, PAL["tech_h"])
        # 镜面左上精致银月
        mx, my = lid_pt(0.32, 0.70)
        for dx, dy in ((0, -2), (-1, -1), (-1, 0), (-1, 1), (0, 2), (1, 2), (1, -2)):
            put(img, mx + dx, my + dy, BRASS_H)

        # 两枚严丝合缝咬合于后左边的黄铜铰链 + 右侧金色撑杆
        for hu in (0.24, 0.76):
            hx, hy = lid_pt(hu, 0.02)
            for dx in (-1, 0, 1):
                put(img, hx + dx, hy, BRASS_H if dx == 0 else BRASS_M)
                put(img, hx + dx, hy + 1, BRASS_D)
        stay_top = lid_pt(0.92, 0.42)
        draw_line(img, stay_top[0], stay_top[1], cx + 4, ty - ry + 3, BRASS_L)

    def draw_mirrored_stage_and_ballerina(img: Image.Image, bx: int, by: int, with_dancer: bool = True, scale: float = 1.0) -> None:
        """右侧圆形星镜旋转舞台 + 踮脚优雅起舞的发光水晶月光芭蕾舞者！"""
        srx = int(round(14 * scale))
        sry = int(round(7 * scale))
        # 鎏金底座与星辉镜面转盘
        _ellipse(img, bx, by + 1, srx + 1, sry + 1, lambda x, y, nx, ny: BRASS_D if ny > 0 else BRASS_M)
        _ellipse(
            img, bx, by, srx, sry,
            lambda x, y, nx, ny: BRASS_H if (nx * nx + ny * ny) > 0.76 else (
                PAL["snow"] if abs(nx + ny + 0.35) < 0.22 else (PAL["tech_h"] if ny < 0 else PAL["star_h"])
            ),
        )
        if not with_dancer:
            return

        # 镜面上的柔和舞者倒影
        draw_line(img, bx, by + 1, bx, by + 4, PAL["star_l"])
        put(img, bx - 1, by + 3, PAL["tech_h"])
        put(img, bx + 1, by + 3, PAL["tech_h"])

        # 水晶月光芭蕾舞者（优雅五位举手踮脚旋转剪影，清晰高辨识！）
        leg_h = int(round(10 * scale))
        # 踮脚支撑腿 + 微抬优美舞腿
        for dz in range(leg_h):
            put(img, bx, by - dz, PAL["snow"])
            put(img, bx + 1, by - dz, PAL["tech_h"] if dz % 2 == 0 else PAL["star_p"])
        draw_line(img, bx, by - leg_h + 2, bx + int(round(5 * scale)), by - int(round(4 * scale)), PAL["star_p"])
        # 璀璨晶莹层叠星尘芭蕾舞裙（Tutu）
        ty = by - leg_h
        tutu_rx = max(6, int(round(9.5 * scale)))
        tutu_ry = max(3, int(round(4.0 * scale)))
        _ellipse(
            img, bx, ty, tutu_rx, tutu_ry,
            lambda x, y, nx, ny: PAL["snow"] if ny < -0.2 else (
                PAL["tech_h"] if (x + y) % 2 == 0 else (PAL["sakura_p"] if ny < 0.45 else PAL["star_h"])
            ),
        )
        # 纤细晶莹上身 + 高举环抱成皇冠弧形的优雅双臂 + 小圆头与星芒发冠
        torso_h = int(round(9 * scale))
        for dz in range(torso_h):
            put(img, bx, ty - 1 - dz, PAL["snow"])
            if dz < torso_h - 2:
                put(img, bx - 1, ty - 1 - dz, PAL["tech_h"])
                put(img, bx + 1, ty - 1 - dz, PAL["star_p"])
        hy = ty - torso_h - 2
        _ellipse(img, bx, hy, 2.2, 2.2, lambda x, y, nx, ny: PAL["snow"] if ny <= 0 else PAL["star_p"])
        # 星辉头冠
        put(img, bx, hy - 3, BRASS_H)
        # 优美环拱双臂（五位芭蕾手势）
        draw_line(img, bx - 1, ty - torso_h + 2, bx - 6, hy - 1, PAL["star_p"])
        draw_line(img, bx - 6, hy - 1, bx - 2, hy - 6, PAL["snow"])
        draw_line(img, bx + 1, ty - torso_h + 2, bx + 6, hy - 1, PAL["star_p"])
        draw_line(img, bx + 6, hy - 1, bx + 2, hy - 6, PAL["snow"])

    def draw_note(img: Image.Image, nx: int, ny: int, col: RGBA) -> None:
        put(img, nx, ny, col)
        put(img, nx + 1, ny, col)
        put(img, nx, ny - 1, col)
        for dz in range(1, 7):
            put(img, nx + 1, ny - dz, col)
        put(img, nx + 2, ny - 6, col)
        put(img, nx + 3, ny - 5, col)
        put(img, nx + 4, ny - 4, col)

    # S1: 午夜蓝鎏金八音盒底座 + 右侧探出黄金蝴蝶发条钥匙
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_filigree_box(s1, CX - 4, CY + 6, 22, 11, 10, hollow=False, ornate=False)
    draw_windup_key(s1, CX + 17, CY + 2, scale=0.88)

    # S2: 完整复古午夜蓝鎏金八音盒箱体 + 内凹绒布腔 + 外露黄金音梳与旋转音筒 + 发条钥匙
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_filigree_box(s2, CX - 2, CY + 8, 32, 16, 13, hollow=True, ornate=True)
    draw_comb_and_cylinder(s2, CX - 2, CY - 5, scale=0.82, with_gears=False)
    draw_windup_key(s2, CX + 29, CY + 3, scale=0.96)

    # S3: 45° 敞开星图镜面绒布盖 + 璀璨星座 + 黄金齿轮机芯与音梳 + 圆形星镜舞台
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_filigree_box(s3, CX - 2, CY + 10, 38, 19, 15, hollow=True, ornate=True)
    draw_open_starry_lid(s3, CX - 2, CY - 5, 38, 19, lid_h=28)
    draw_comb_and_cylinder(s3, CX - 2, CY - 5, scale=0.95, with_gears=True)
    draw_mirrored_stage_and_ballerina(s3, CX + 11, CY - 4, with_dancer=False, scale=0.88)
    draw_windup_key(s3, CX + 35, CY + 4, scale=1.05)

    # S4: 终极华丽星海复古机械八音盒（原生 4 帧水晶芭蕾舞者优雅旋转 + 飘浮音符轻舞 + 发条流光）
    def _build_musicbox_s4(frame_idx: int) -> Image.Image:
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_filigree_box(im, CX - 2, CY + 14, 44, 22, 17, hollow=True, ornate=True)
        draw_open_starry_lid(im, CX - 2, CY - 3, 44, 22, lid_h=34)
        draw_comb_and_cylinder(im, CX - 2, CY - 3, scale=1.12, with_gears=True)
        # 舞者随帧轻微上下律动 & 旋转星尘光点
        dy_bob = -1 if frame_idx in (1, 2) else 0
        draw_mirrored_stage_and_ballerina(im, CX + 14, CY - 1 + dy_bob, with_dancer=True, scale=1.12)
        draw_windup_key(im, CX + 41, CY + 7 + (1 if frame_idx % 2 == 1 else 0), scale=1.16)
        # 音符与星芒随帧交替浮升闪烁
        note_dy = [0, -2, -3, -1][frame_idx]
        draw_sparkle(im, CX + 14 + (frame_idx - 1), CY - 34 + dy_bob, PAL["snow"], BRASS_H)
        draw_sparkle(im, CX - 34, CY - 32 + (1 if frame_idx % 2 == 0 else -1), PAL["tech_h"], PAL["star_h"])
        draw_note(im, CX + 32, CY - 26 + note_dy, BRASS_H)
        draw_note(im, CX - 42, CY - 22 - note_dy // 2, PAL["tech_h"])
        draw_note(im, CX + 24, CY - 42 + note_dy, PAL["sakura_h"])
        return im

    mb_frames = [_build_musicbox_s4(i) for i in range(4)]
    s4 = mb_frames[0]

    base = "/assets/landmarks/starlight/stardust-music-box-stage"
    return save_landmark(
        pub / "starlight/stardust-music-box-stage",
        [s1, s2, s3, s4],
        {
            "id": "stardust-music-box-stage",
            "name": "星尘音乐盒旋转水晶芭蕾台",
            "subtitle": "鎏金发条座 → 机械音梳盒 → 星图敞盖盒 → 星尘水晶芭蕾八音盒",
            "theme": "starlight",
            "medium": "starlight",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.40,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "鎏金发条座", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "机械音梳盒", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": -6, "dy": -5, "color": "#ffe890"}]},
                {
                    "stage": 3,
                    "label": "星图敞盖盒",
                    "minRichness": 0.58,
                    "src": f"{base}/stage_3.png",
                    "glows": [{"dx": -18, "dy": -24, "color": "#bfe8ff"}, {"dx": 11, "dy": -4, "color": "#ffe890"}],
                    "animFx": [
                        {"type": "musical_notes", "dx": 0, "dy": -34, "rx": 36, "height": 36, "count": 8, "color": "#ffe890"},
                    ],
                },
                {
                    "stage": 4,
                    "label": "水晶芭蕾八音盒",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "frames": [f"{base}/stage_4_f{i}.png" for i in range(4)],
                    "fps": 3,
                    "glows": [
                        {"dx": 14, "dy": -20, "color": "#fff4d6"},
                        {"dx": -22, "dy": -28, "color": "#bfe8ff"},
                        {"dx": 38, "dy": 4, "color": "#ffe890"},
                    ],
                    "animFx": [
                        {"type": "musical_notes", "dx": 0, "dy": -34, "rx": 36, "height": 36, "count": 8, "color": "#ffe890"},
                        {"type": "fireflies", "dx": 0, "dy": -24, "rx": 48, "ry": 26, "count": 14, "color": "#fff0b0"},
                    ],
                },
            ],
        },
        extra_frames={f"stage_4_f{i}.png": mb_frames[i] for i in range(4)},
    )


# =============================================================================
# 7. STARLIGHT: 星座玻璃花房观星亭
# =============================================================================
def craft_constellation_glass_observatory(pub: Path) -> dict:
    """星光：星座玻璃花房观星亭：星石矮台 → 拱形星窗 → 银蓝穹顶 → 星座玻璃花房黄铜望远镜观星台"""
    W, H = 184, 152
    CX, CY = 92, 104

    BRASS_5 = ((124, 72, 22, 255), (176, 114, 34, 255), (224, 166, 52, 255), (252, 218, 96, 255), (255, 248, 198, 255))

    def draw_brass_telescope(img: Image.Image, bx: int, by: int, scale: float) -> None:
        # 探出玻璃天窗、斜指向右上方星空的巨大精致黄铜天文望远镜！
        pts = [
            (bx - 6 * scale, by + 2 * scale, 2.6 * scale),
            (bx + 8 * scale, by - 7 * scale, 3.8 * scale),
            (bx + 24 * scale, by - 18 * scale, 5.0 * scale),
        ]
        draw_3d_tapered_tube(img, pts, BRASS_5, ring_freq=6.0)
        # 镜口发光冰蓝光学凸透镜！
        lx = int(round(bx + 25 * scale))
        ly = int(round(by - 19 * scale))
        _ellipse(img, lx, ly, max(2, 4.2 * scale), max(2, 3.6 * scale), lambda x, y, nx, ny: PAL["snow"] if (nx < 0 and ny < 0) else PAL["tech_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "starlight", CX, CY + 7, rx=24, ry=12, thickness=4, seed=711, lava_fissures=False)
    draw_iso_box(s1, CX, CY + 4, 16, 8, 6, MOON_TOP, MOON_L, MOON_R, PAL["star_d"], 71)
    draw_brass_telescope(s1, CX - 2, CY - 4, 0.55)
    add_biome_bottom_underglow(s1, "starlight", strength=0.38)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "starlight", CX, CY + 10, rx=31, ry=15, thickness=4, seed=712, lava_fissures=False)
    draw_iso_box(s2, CX, CY + 6, 22, 11, 14, MOON_TOP, MOON_L, MOON_R, PAL["star_d"], 72)
    draw_dome(s2, CX, CY - 8, 17, 13, (PAL["star_m"], PAL["tech_m"], PAL["tech_h"], PAL["snow"]), rim=PAL["gold_h"])
    draw_brass_telescope(s2, CX, CY - 14, 0.72)
    add_biome_bottom_underglow(s2, "starlight", strength=0.38)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "starlight", CX, CY + 12, rx=41, ry=20, thickness=5, seed=713, lava_fissures=False)
    draw_iso_box(s3, CX, CY + 8, 30, 15, 10, MOON_TOP, MOON_L, MOON_R, PAL["star_d"], 73)
    draw_iso_box(s3, CX, CY - 2, 22, 11, 18, MOON_TOP, STAR_L, STAR_R, PAL["star_d"], 74)
    for wx in (-12, -4, 4, 12):
        for dy in range(8):
            put(s3, CX + wx, CY - 4 - dy, PAL["gold_h"] if dy < 6 else PAL["snow"])
    draw_dome(s3, CX, CY - 20, 20, 15, (PAL["star_d"], PAL["tech_m"], PAL["tech_h"], PAL["snow"]), rim=PAL["gold_h"])
    draw_brass_telescope(s3, CX + 2, CY - 26, 0.96)
    add_biome_bottom_underglow(s3, "starlight", strength=0.38)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 深蓝星晶有机岩礁基座承托月白观星露台，彻底消除亮白方座与深蓝星海硬切割感！
    draw_biome_foundation_skirt(s4, "starlight", CX, CY + 14, rx=53, ry=25, thickness=5, seed=714, lava_fissures=False)
    # 浪漫八角月白星石露台 + 四周发光星花盆栽
    draw_iso_box(s4, CX, CY + 10, 40, 20, 9, MOON_TOP, MOON_L, MOON_R, PAL["star_d"], 75)
    for fx, fy, fc in ((-32, 6, PAL["tech_h"]), (-20, 14, PAL["shroom_h"]), (20, 14, PAL["gold_h"]), (32, 6, PAL["tech_h"])):
        put(s4, CX + fx, CY + fy, PAL["wood_m"])
        put(s4, CX + fx, CY + fy - 1, PAL["leaf_h"])
        put(s4, CX + fx, CY + fy - 2, fc)
    # 主通透拱窗玻璃花房观星楼（可见暖黄室内星图灯光与白金拱肋！）
    draw_iso_box(s4, CX - 4, CY + 1, 24, 12, 22, MOON_TOP, MOON_L, MOON_R, PAL["star_d"], 76)
    for wx in (-18, -10, -2, 6, 14):
        for dy in range(13):
            put(s4, CX - 4 + wx, CY - 2 - dy, PAL["gold_h"] if (dy < 10 and abs(wx) <= 14) else PAL["tech_h"])
            if dy == 12:
                put(s4, CX - 4 + wx, CY - 2 - dy, PAL["snow"])
    # 开启观测裂口的晶莹银蓝玻璃穹顶 + 深色开启滑槽天窗开口 + 从开口内部实实在在伸出的巨大黄铜天文望远镜！
    draw_dome(s4, CX - 4, CY - 21, 22, 18, (PAL["star_d"], PAL["star_m"], PAL["tech_h"], PAL["snow"]), rim=PAL["gold_h"])
    # 穹顶右上方清晰深邃的开启观测滑槽天窗开口（带金色滑槽边轨！）
    for dz in range(14):
        for dx in range(-4, 6):
            ox = CX + 4 + dx + dz // 3
            oy = CY - 25 - dz
            if abs(dx) >= 4:
                put(s4, ox, oy, PAL["gold_h"])
            else:
                put(s4, ox, oy, (18, 20, 44, 255))
    # 望远镜从深色开口正中实实在在伸出来（后段藏在穹顶内、前段架在开口边！）
    draw_brass_telescope(s4, CX + 8, CY - 34, 1.18)
    # 望远镜瞄准方向璀璨的星座连线！
    draw_sparkle(s4, CX + 38, CY - 56, PAL["snow"], PAL["gold_h"])
    draw_sparkle(s4, CX + 48, CY - 46, PAL["snow"], PAL["tech_h"])
    draw_line(s4, CX + 38, CY - 56, CX + 48, CY - 46, PAL["gold_m"])
    add_biome_bottom_underglow(s4, "starlight", strength=0.40)

    base = "/assets/landmarks/starlight/constellation-glass-observatory"
    return save_landmark(
        pub / "starlight/constellation-glass-observatory",
        [s1, s2, s3, s4],
        {
            "id": "constellation-glass-observatory",
            "name": "星座玻璃花房观星亭",
            "subtitle": "星石矮台 → 拱形星窗 → 银蓝穹顶 → 星座玻璃花房黄铜望远镜观星台",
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
                {"stage": 1, "label": "星石矮台", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "拱形星窗", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 16, "dy": -26, "color": "#9cf4ff"}]},
                {"stage": 3, "label": "银蓝穹顶", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 0, "dy": -8, "color": "#ffe28a"}, {"dx": 24, "dy": -40, "color": "#9cf4ff"}]},
                {
                    "stage": 4,
                    "label": "星海玻璃观星台",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -4, "dy": -8, "color": "#ffe28a"}, {"dx": 30, "dy": -52, "color": "#a8f2ff"}, {"dx": 38, "dy": -56, "color": "#fff4b8"}],
                    "animFx": [
                        {"type": "aurora_ribbon", "dx": 0, "dy": -62, "span": 58, "intensity": 1.1},
                        {"type": "fireflies", "dx": 4, "dy": -24, "rx": 52, "ry": 26, "count": 14, "color": "#fff0a0"},
                    ],
                },
            ],
        },
    )


def build_pack_batch4_c(pub: Path) -> list[dict]:
    return [
        craft_nebula_crystal_lotus(pub),
        craft_floating_star_citadel(pub),
        craft_starlight_balloon_port(pub),
        craft_celestial_sundial_plaza(pub),
        craft_starlight_origami_fleet(pub),
        craft_stardust_music_box_stage(pub),
        craft_constellation_glass_observatory(pub),
    ]
