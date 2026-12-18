"""
灵屿 · 液态星光（starlight × 2）与纯水域（water × 2）4 套旗舰新奇观：
- Starlight:
  1. 星海游弋银蓝天鲸（celestial-constellation-whale）
  2. 星尘巨型羽毛笔图书馆（stardust-quill-library）
- Water:
  3. 深海发光灯笼鱼沉渊巢（abyssal-anglerfish-trench）
  4. 漂浮海獭贝壳木筏湾（sea-otter-shell-raft-cove）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    IsoGrid21,
    PAL,
    draw_dome,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_sparkle,
    draw_water_shadow_and_foam,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

STAR_TOP = (PAL["star_h"], PAL["star_l"])
STAR_L = (PAL["star_l"], PAL["star_m"])
STAR_R = (PAL["star_m"], PAL["star_d"])
WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])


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
# STARLIGHT 1. 星海游弋银蓝天鲸
# =============================================================================
def craft_celestial_constellation_whale(pub: Path) -> dict:
    """星光 09：星海游弋银蓝天鲸（v2 重调色去重：单只高对比月白银金主角天鲸 + 耀金星座星脉，彻底从深蓝星海地皮中跃出！）"""
    W, H = 186, 148
    CX, CY = 93, 96

    # 高对比月白银蓝配色（与深紫蓝星海地皮形成鲜明层次！）
    WH_HI = (250, 252, 255, 255)
    WH_L = (224, 238, 255, 255)
    WH_M = (176, 206, 248, 255)
    WH_D = (122, 152, 214, 255)
    WH_BELLY = (255, 248, 224, 255)
    WH_PLEAT = (218, 204, 172, 255)

    def draw_star_ring(img: Image.Image, cx: int, cy: int, rx: int, ry: int) -> None:
        for deg in range(0, 360, 2):
            rad = math.radians(deg)
            x = cx + int(round(math.cos(rad) * rx))
            y = cy + int(round(math.sin(rad) * ry))
            put(img, x, y, PAL["gold_h"] if deg % 20 == 0 else WH_L)

    def draw_sky_whale(img: Image.Image, cx: int, cy: int, scale: float, constellation: bool = True) -> None:
        # 优雅平展浮游于星海半空的月白银金天鲸（全身水平舒展微弧，绝不把尾巴硬弯进海底导致比例失调！）
        steps = int(round(56 * scale))
        pts: list[tuple[int, int]] = []
        # 1. 后侧远端胸鳍
        for i in range(int(round(16 * scale))):
            u = i / max(1.0, 16 * scale)
            fx = cx + int(round((-8 - u * 12) * scale))
            fy = cy + int(round((-10 - u * 8) * scale))
            w = max(1, int(round((1.0 - u) * 3.5 * scale)))
            for dy in range(-w, w + 1):
                put(img, fx, fy + dy, WH_L if dy <= 0 else WH_D)

        # 2. 水平舒展流线鲸身（尾柄在右高飘、躯干平缓柔弧、鲸首在左优雅昂起！）
        for i in range(steps):
            u = i / max(1, steps - 1)  # 0=尾柄(右), 1=鲸首(左)
            bx = cx + int(round((36 - u * 68) * scale))
            # 舒缓平展 S 型空游波纹（振幅仅 8px，体态修长优雅、比例 100% 协调！）
            by = cy + int(round((math.sin(u * math.pi * 1.4 - 0.3) * 7.5 - 4.0) * scale))
            # 尾部平顺收细 -> 中前段饱满流线 -> 鲸首圆润
            r = (3.0 + 9.2 * (math.sin(u * math.pi * 0.85 + 0.12) ** 0.8)) * scale
            if 0.14 < u < 0.88 and i % 10 == 4:
                pts.append((bx, by - int(round(r * 0.15))))
            ir = int(math.ceil(r))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    if dx * dx + dy * dy <= r * r:
                        is_belly = dy > r * 0.28 and u > 0.30
                        if is_belly:
                            c = WH_BELLY if ((dx + dy) % 3 != 0) else WH_PLEAT
                        elif dy < -r * 0.45:
                            c = WH_HI
                        elif dy < -r * 0.05:
                            c = WH_L
                        elif dy < r * 0.35:
                            c = WH_M
                        else:
                            c = WH_D
                        put(img, bx + dx, by + dy, c)

        # 3. 去掉奇怪的嘴巴与黑眼！改为极其空灵神圣的柔和星芒微眸
        hx = cx + int(round(-28 * scale))
        hy = cy + int(round(-1 * scale))
        put(img, hx + int(round(6 * scale)), hy - int(round(2 * scale)), PAL["gold_h"])

        # 4. 前侧宽大修长发光胸鳍（改为与机身平行优雅水平向后滑翔舒展，绝不往下垂！）
        for i in range(int(round(24 * scale))):
            u = i / max(1.0, 24 * scale)
            fx = cx + int(round((-6 + u * 22) * scale))
            fy = cy + int(round((2 + math.sin(u * math.pi * 0.65) * 4.5) * scale))
            w = max(1, int(round((1.0 - u * 0.72) * 4.2 * scale)))
            for dy in range(-w, w + 1):
                if dy == -w:
                    c = PAL["gold_h"]
                elif dy < 0:
                    c = WH_HI
                else:
                    c = WH_L if dy < w - 1 else WH_M
                put(img, fx, fy + dy, c)

        # 5. 半空舒展的双叶月白星光燕尾鳍（完全浮在空中！）
        tx = cx + int(round(35 * scale))
        ty = cy + int(round(-6 * scale))
        for s in (-1, 1):
            for i in range(int(round(16 * scale))):
                u = i / max(1.0, 16 * scale)
                px = tx + int(round((i * 0.85) * scale))
                py = ty + s * int(round(i * 0.65 * scale))
                w = max(1, int(round((1.0 - u) * 4.4 * scale)))
                for dy in range(-w, w + 1):
                    c = PAL["gold_h"] if abs(dy) == w else (WH_HI if dy <= 0 else WH_L)
                    put(img, px, py + dy, c)

        # 6. 体内耀金星座连线与璀璨星节点
        if constellation and len(pts) >= 3:
            for k in range(len(pts) - 1):
                draw_line(img, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], PAL["gold_h"])
            for sx, sy in pts:
                draw_sparkle(img, sx, sy, PAL["snow"], PAL["gold_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_star_ring(s1, CX, CY + 6, 20, 8)
    for dy in range(12):
        put(s1, CX, CY - 4 - dy, WH_L if dy < 8 else WH_HI)
    draw_line(s1, CX - 9, CY - 16, CX + 9, CY - 16, WH_HI)
    draw_line(s1, CX - 8, CY - 15, CX + 8, CY - 15, PAL["gold_h"])
    draw_sparkle(s1, CX, CY - 18, PAL["snow"], PAL["gold_h"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_star_ring(s2, CX, CY + 8, 30, 11)
    draw_sky_whale(s2, CX, CY - 18, 0.72, constellation=True)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_star_ring(s3, CX, CY + 10, 42, 15)
    draw_sky_whale(s3, CX, CY - 24, 1.02, constellation=True)
    for sx, sy in ((-38, -28), (38, -30)):
        draw_sparkle(s3, CX + sx, CY + sy, PAL["snow"], PAL["gold_h"])

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_star_ring(s4, CX, CY + 12, 52, 18)
    # 细密轻盈的上升星尘光粒流（双螺旋错落覆盖奇偶行，连接下方星环与半空天鲸，柔美且零断层！）
    for dz in range(0, 26):
        sway = int(round(math.sin(dz * 0.32) * 9))
        if dz % 2 == 0:
            put(s4, CX + sway, CY + 4 - dz, PAL["gold_h"] if dz % 4 == 0 else WH_L)
        else:
            put(s4, CX - sway - 14, CY + 4 - dz, WH_M if dz % 3 == 0 else PAL["star_l"])
            if dz % 5 == 1:
                put(s4, CX + sway + 12, CY + 4 - dz, WH_L)
    # 整体优雅悬游于半空！下方留出清澈星海空间与星尘光环！
    draw_sky_whale(s4, CX - 10, CY - 30, 1.22, constellation=True)
    for sx, sy in ((-48, -36), (48, -36), (-18, -54), (30, -48), (0, -4)):
        draw_sparkle(s4, CX + sx, CY + sy, PAL["snow"], PAL["gold_h"])

    base = "/assets/landmarks/starlight/celestial-constellation-whale"
    return save_landmark(
        pub / "starlight/celestial-constellation-whale",
        [s1, s2, s3, s4],
        {
            "id": "celestial-constellation-whale",
            "name": "星海游弋银蓝天鲸",
            "subtitle": "星云尾鳍 → 幼鲸跃星 → 银鲸巡游 → 星座月白天鲸奇观",
            "theme": "starlight",
            "medium": "starlight",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.34,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "星云尾鳍", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 0, "dy": -14, "color": "#fff4c0"}]},
                {"stage": 2, "label": "幼鲸跃星", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 0, "dy": -18, "color": "#eef6ff"}]},
                {"stage": 3, "label": "银鲸巡游", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "glows": [{"dx": 2, "dy": -26, "color": "#f4f8ff"}],
                 "animFx": [{"type": "fireflies", "dx": 0, "dy": -18, "rx": 46, "ry": 20, "count": 10, "color": "#fff0b0"}]},
                {
                    "stage": 4,
                    "label": "星座月白天鲸",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 2, "dy": -36, "color": "#ffffff"}, {"dx": -18, "dy": -30, "color": "#ffe89a"}, {"dx": 28, "dy": -22, "color": "#dceeff"}],
                    "animFx": [
                        {"type": "fireflies", "dx": 0, "dy": -22, "rx": 54, "ry": 26, "count": 18, "color": "#fff4b8"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# STARLIGHT 2. 星尘巨型羽毛笔图书馆
# =============================================================================
def craft_stardust_quill_library(pub: Path) -> dict:
    """星光 10：星尘巨型羽毛笔图书馆（v2 彻底重做：暖木石拱窗藏书大厅 + 满墙彩色书架 + 巨型古籍书堆 + 鹅毛笔墨水瓶，彻底告别浑天仪既视感！）"""
    W, H = 184, 152
    CX, CY = 92, 102

    WALL_TOP = (PAL["ivory_h"], PAL["ivory_m"])
    WALL_L = (PAL["ivory_m"], PAL["stone_l"])
    WALL_R = (PAL["stone_l"], PAL["stone_m"])
    BOOK_COLORS = [
        (206, 62, 62, 255),   # 绯红典籍
        (52, 146, 134, 255),  # 翠青典籍
        (228, 178, 64, 255),  # 烫金典籍
        (112, 78, 176, 255),  # 紫罗兰典籍
        (236, 224, 194, 255), # 羊皮纸典籍
    ]

    def draw_book_stack(img: Image.Image, cx: int, cy: int, layers: int) -> None:
        # 地面或露台上的彩色古籍书堆（一眼认出是图书馆！）
        for k in range(layers):
            by = cy - k * 4
            ox = (k % 2) * 2 - 1
            col = BOOK_COLORS[k % len(BOOK_COLORS)]
            cover_d = (max(20, col[0] - 42), max(20, col[1] - 42), max(20, col[2] - 42), 255)
            # 书本厚封面 + 侧面雪白书页
            for dx in range(-6, 7):
                put(img, cx + ox + dx, by - 2, col)
                put(img, cx + ox + dx, by - 1, PAL["ivory_h"] if dx > -4 else cover_d)
                put(img, cx + ox + dx, by, PAL["ivory_m"] if dx > -4 else cover_d)
                put(img, cx + ox + dx, by + 1, cover_d)

    def draw_open_book(img: Image.Image, cx: int, cy: int, w: int) -> None:
        # 展开V字形发光魔法大书（可见左右书页与文字横线）
        for dx in range(-w, w + 1):
            lift = int(round((1.0 - abs(dx) / max(1, w)) * 3))
            for dy in range(-3, 3):
                if dy == 2:
                    c = (158, 46, 52, 255)  # 红褐书皮底边
                elif dx == 0:
                    c = PAL["gold_m"]       # 书脊
                elif dy in (-1, 0) and abs(dx) >= 2 and abs(dx) <= w - 2 and dx % 2 == 0:
                    c = PAL["wood_m"]       # 书页墨迹
                else:
                    c = PAL["ivory_h"] if dy < 1 else PAL["ivory_m"]
                put(img, cx + dx, cy - lift + dy, c)

    def draw_bookshelf_window(img: Image.Image, x0: int, y0: int, w: int, h: int, slope: float) -> None:
        # 暖光透出的藏书楼拱形落地窗（内含彩色书脊排排站！）
        for ix in range(w):
            px = x0 + ix
            base_y = y0 + int(round(ix * slope))
            arch_trim = 2 if (ix == 0 or ix == w - 1) else 0
            for iy in range(h - arch_trim):
                py = base_y - iy
                if iy == 0 or iy == h - arch_trim - 1 or ix == 0 or ix == w - 1:
                    c = PAL["gold_m"]
                elif iy % 4 == 1:
                    c = PAL["wood_d"]  # 书架木隔板
                else:
                    # 暖黄灯光底上的彩色书脊！
                    c = BOOK_COLORS[(ix + iy // 4) % len(BOOK_COLORS)] if (ix % 2 == 1) else PAL["gold_h"]
                put(img, px, py, c)

    def draw_giant_quill(img: Image.Image, bx: int, by: int, h: int) -> None:
        # 水晶墨水瓶 + 斜向右上方矗立的精致雪白金羽鹅毛笔
        _ellipse(img, bx, by + 1, 5, 3, lambda x, y, nx, ny: PAL["star_d"] if ny > 0 else PAL["tech_h"])
        for dy in range(4):
            for dx in range(-3, 4):
                put(img, bx + dx, by - dy, PAL["gold_h"] if dy == 3 else PAL["star_m"])
        for dz in range(h):
            t = dz / max(1, h - 1)
            qx = bx + int(round(t * 18))
            qy = by - 3 - dz
            put(img, qx, qy, PAL["gold_h"] if t < 0.28 else PAL["snow"])
            if t > 0.24:
                fw = max(1, int(round(math.sin((t - 0.24) / 0.76 * math.pi) * 7.5)))
                for dx in range(-fw, fw + 1):
                    if (dz % 4 == 0) and abs(dx) > fw // 2:
                        continue
                    c = PAL["snow"] if abs(dx) < 2 else (PAL["ivory_h"] if dx < 0 else PAL["gold_h"])
                    put(img, qx + dx, qy, c)

    # S1: 露天书堆与翻开古籍讲台
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s1, CX, CY + 6, 18, 9, (28, 30, 62, 165))
    draw_iso_box(s1, CX, CY + 4, 13, 6, 7, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 1)
    draw_open_book(s1, CX, CY - 5, 8)
    draw_book_stack(s1, CX - 12, CY + 4, 2)

    # S2: 单层拱窗阅览亭 + 书堆 + 鹅毛笔墨水瓶
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s2, CX, CY + 8, 26, 13, (28, 30, 62, 165))
    draw_iso_box(s2, CX, CY + 6, 20, 10, 16, WALL_TOP, WALL_L, WALL_R, PAL["stone_d"], 2)
    draw_bookshelf_window(s2, CX - 14, CY - 1, 10, 11, 0.5)
    draw_bookshelf_window(s2, CX + 4, CY + 4, 10, 11, -0.5)
    draw_dome(s2, CX, CY - 10, 15, 10, (PAL["star_d"], PAL["star_m"], PAL["star_l"], PAL["gold_h"]), rim=PAL["gold_h"])
    draw_book_stack(s2, CX - 22, CY + 6, 3)
    draw_giant_quill(s2, CX + 18, CY + 4, 24)

    # S3: 双层藏书主楼（直接立在星光地表上，去掉突兀大底座！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s3, CX, CY + 12, 36, 17, (28, 30, 62, 165))
    draw_iso_box(s3, CX - 2, CY + 8, 22, 11, 24, WALL_TOP, WALL_L, WALL_R, PAL["stone_d"], 4)
    draw_bookshelf_window(s3, CX - 19, CY + 3, 12, 16, 0.5)
    draw_bookshelf_window(s3, CX + 3, CY + 9, 12, 16, -0.5)
    draw_dome(s3, CX - 2, CY - 16, 18, 12, (PAL["star_d"], PAL["star_m"], PAL["star_h"], PAL["gold_h"]), rim=PAL["gold_h"])
    draw_book_stack(s3, CX - 26, CY + 12, 4)
    draw_open_book(s3, CX - 2, CY + 16, 8)
    draw_giant_quill(s3, CX + 22, CY + 10, 36)

    # S4: 宏伟星尘大图书馆（直接去掉最下方突兀的星石大底座！建筑、书堆与鹅毛笔稳稳立在星光地基上！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s4, CX, CY + 14, 48, 22, (28, 30, 62, 165))
    # 左翼与右翼藏书分馆直接落地
    draw_iso_box(s4, CX - 26, CY + 8, 12, 6, 20, WOOD_TOP, WALL_L, WALL_R, PAL["stone_d"], 7)
    draw_bookshelf_window(s4, CX - 34, CY + 5, 8, 13, 0.5)
    draw_dome(s4, CX - 26, CY - 12, 10, 8, (PAL["star_d"], PAL["star_m"], PAL["gold_m"], PAL["gold_h"]), rim=PAL["gold_h"])

    draw_iso_box(s4, CX + 24, CY + 8, 12, 6, 18, WOOD_TOP, WALL_L, WALL_R, PAL["stone_d"], 8)
    draw_bookshelf_window(s4, CX + 20, CY + 9, 8, 12, -0.5)
    draw_dome(s4, CX + 24, CY - 10, 10, 7, (PAL["star_d"], PAL["star_m"], PAL["gold_m"], PAL["gold_h"]), rim=PAL["gold_h"])

    # 中央高耸大图书馆主殿直接落地！
    draw_iso_box(s4, CX - 2, CY + 10, 24, 12, 32, WALL_TOP, WALL_L, WALL_R, PAL["stone_d"], 9)
    draw_bookshelf_window(s4, CX - 21, CY + 4, 15, 22, 0.5)
    draw_bookshelf_window(s4, CX + 2, CY + 11, 15, 22, -0.5)
    for dy in range(9):
        for dx in range(-4, 5):
            if dy > 6 and abs(dx) > 2:
                continue
            put(s4, CX - 2 + dx, CY + 14 - dy, PAL["gold_h"] if abs(dx) <= 2 and dy < 7 else PAL["wood_d"])
    draw_dome(s4, CX - 2, CY - 22, 20, 14, (PAL["star_d"], PAL["star_m"], PAL["star_l"], PAL["gold_h"]), rim=PAL["gold_h"])
    for dy in range(7):
        put(s4, CX - 2, CY - 36 - dy, PAL["gold_h"])
    draw_sparkle(s4, CX - 2, CY - 44, PAL["snow"], PAL["gold_h"])

    # 门前自然落地摆放在地面的古籍书堆 + 翻开大魔法书 + 巨型鹅毛笔墨水瓶！
    draw_book_stack(s4, CX - 28, CY + 18, 4)
    draw_book_stack(s4, CX - 16, CY + 22, 3)
    draw_open_book(s4, CX, CY + 22, 9)
    draw_giant_quill(s4, CX + 24, CY + 16, 46)
    draw_open_book(s4, CX - 28, CY - 26, 6)
    draw_open_book(s4, CX + 26, CY - 24, 6)

    base = "/assets/landmarks/starlight/stardust-quill-library"
    return save_landmark(
        pub / "starlight/stardust-quill-library",
        [s1, s2, s3, s4],
        {
            "id": "stardust-quill-library",
            "name": "星尘巨型羽毛笔图书馆",
            "subtitle": "露天书台 → 拱窗阅览亭 → 双层藏书楼 → 星尘鹅毛笔大图书馆",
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
                {"stage": 1, "label": "露天书台", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "拱窗阅览亭", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 0, "dy": -8, "color": "#ffe89a"}]},
                {"stage": 3, "label": "双层藏书楼", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -2, "dy": -14, "color": "#ffe89a"}, {"dx": 32, "dy": -24, "color": "#fff4c0"}]},
                {
                    "stage": 4,
                    "label": "星尘大图书馆",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -2, "dy": -12, "color": "#ffdf88"},
                        {"dx": -26, "dy": -6, "color": "#ffd878"},
                        {"dx": 24, "dy": -6, "color": "#ffd878"},
                        {"dx": 38, "dy": -36, "color": "#fff4c0"},
                    ],
                    "animFx": [
                        {"type": "fireflies", "dx": 0, "dy": -24, "rx": 48, "ry": 24, "count": 14, "color": "#fff0a0"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# WATER 1. 深海发光灯笼鱼沉渊巢
# =============================================================================
def craft_abyssal_anglerfish_trench(pub: Path) -> dict:
    """水域 10：深海发光灯笼鱼沉渊巢（v3 彻底告别大石头感！经典流线灵动深海靛青荧光灯笼鱼+大张笑牙巨口+透亮绿青尾鳍背鳍+璀璨金黄吊灯！）"""
    W, H = 188, 148
    CX, CY = 94, 94

    # 鲜明深海靛青荧光配色（一眼认出是发光深海鱼，绝不像灰石头！）
    FISH_XD = (18, 36, 76, 255)
    FISH_D = (28, 62, 118, 255)
    FISH_M = (44, 102, 168, 255)
    FISH_L = (82, 162, 222, 255)
    FISH_H = (146, 218, 252, 255)
    BELLY_C = (178, 232, 244, 255)
    FIN_D = (34, 128, 152, 255)
    FIN_L = (104, 232, 236, 255)
    MOUTH_D = (42, 14, 32, 255)
    MOUTH_R = (138, 38, 66, 255)
    LURE_C = (255, 254, 228, 255)
    LURE_Y = (255, 214, 72, 255)
    LURE_O = (252, 148, 36, 255)
    LURE_G = (126, 248, 255, 255)

    def draw_angler(img: Image.Image, cx: int, cy: int, scale: float, facing: int = -1) -> None:
        """
        灵动鲜明、一眼认出的经典深海灯笼鱼：
        - 偏修长流畅的鱼形轮廓（不肥圆像石头！）：圆润鱼首平滑收窄成灵活摆动的细尾柄 + 宽大燕尾荧光青鳍
        - 飘逸半透青绿色背鳍、胸鳍与腹鳍（带发光鳍条）
        - 清晰上翘大嘴 + 绯红口腔 + 参差弯曲雪白尖牙
        - 灵动明亮大圆眼（白虹膜+黑瞳+高光点）+ 额前细长弯弓钓竿挂着一颗炽亮暖金大灯笼！
        """
        # 1. 优雅分叉燕尾形荧光青尾鳍
        tx = cx - facing * int(round(19 * scale))
        ty = cy + int(round(1 * scale))
        t_len = max(6, int(round(14 * scale)))
        for i in range(t_len):
            u = i / max(1, t_len - 1)
            px = tx - facing * i
            outer = int(round((2.2 + u * 10.5) * scale))
            inner = int(round(max(0.0, (u - 0.35) * 6.5) * scale))
            for dy in range(-outer, outer + 1):
                if abs(dy) < inner:
                    continue
                is_edge = abs(dy) >= outer - 1 or abs(dy) == inner
                c = FIN_L if (is_edge or abs(dy) % 3 == 0) else FIN_D
                put(img, px, ty + dy, c)

        # 2. 飘逸波浪荧光青背鳍与腹鳍
        for i in range(max(6, int(round(14 * scale)))):
            u = i / max(1.0, 14 * scale)
            fx = cx - facing * int(round((1 + i * 1.15) * scale))
            fy = cy - int(round((8.5 - u * 4.2) * scale))
            fh = max(2, int(round(math.sin(u * math.pi) * 7.5 * scale)))
            for dz in range(fh):
                put(img, fx, fy - dz, FIN_L if (dz >= fh - 2 or i % 3 == 0) else FIN_D)
        # 腹鳍
        for i in range(max(4, int(round(9 * scale)))):
            u = i / max(1.0, 9 * scale)
            fx = cx - facing * int(round((5 + i * 1.1) * scale))
            fy = cy + int(round((7.5 - u * 3.5) * scale))
            fh = max(2, int(round(math.sin(u * math.pi) * 4.5 * scale)))
            for dz in range(fh):
                put(img, fx, fy + dz, FIN_L if dz == fh - 1 else FIN_D)

        # 3. 流畅修长鱼形躯干（纵向较扁、前后流线收尾，彻底告别圆石头！）
        steps = max(22, int(round(38 * scale)))
        for i in range(steps):
            u = i / max(1, steps - 1)  # 0=尾柄, 1=鱼吻
            bx = cx - facing * int(round((19 - u * 33) * scale))
            by = cy + int(round((1 - math.sin(u * math.pi) * 2.2) * scale))
            # 鱼体高度（纵向比之前扁 30%，一眼看出是鱼！）
            ry = (2.2 + 8.6 * (math.sin(u * math.pi * 0.82) ** 0.85)) * scale
            rx = max(1.5, ry * 0.88)
            iry, irx = max(1, int(math.ceil(ry))), max(1, int(math.ceil(rx)))
            for dy in range(-iry, iry + 1):
                for dx in range(-irx, irx + 1):
                    if (dx / max(0.5, rx)) ** 2 + (dy / max(0.5, ry)) ** 2 <= 1.0:
                        ny = dy / max(1.0, ry)
                        if ny < -0.52:
                            c = FISH_H
                        elif ny < -0.10:
                            c = FISH_L
                        elif ny < 0.35:
                            c = FISH_M
                        elif ny < 0.68:
                            c = FISH_D
                        else:
                            c = BELLY_C if u > 0.38 else FISH_XD
                        put(img, bx + dx, by + dy, c)
            # 发光荧光青侧线星点（深海鱼灵动点睛）
            if 0.2 < u < 0.72 and i % 5 == 0:
                put(img, bx, by, FIN_L)

        # 4. 经典大嘴笑弧与雪白错落尖牙（清晰上翘鱼嘴！）
        mx = cx + facing * int(round(13 * scale))
        my = cy + int(round(2.5 * scale))
        jlen = max(5, int(round(11 * scale)))
        for k in range(jlen):
            u = k / max(1, jlen - 1)
            qx = mx - facing * int(round(k * 0.92))
            qy = my - int(round(u * 2.5 * scale))
            gh = max(1, int(round((1.0 - abs(u - 0.4) * 1.45) * 4.8 * scale)))
            for dy in range(-gh, gh + 1):
                put(img, qx, qy + dy, MOUTH_R if (u > 0.5 and abs(dy) < gh - 1) else MOUTH_D)
        # 清晰上翘下颌唇线
        for k in range(jlen + 2):
            u = k / max(1, jlen + 1)
            jx = mx + facing * int(round(2 * scale)) - facing * int(round(k * 1.02))
            jy = my + int(round((4.5 - u * 2.0) * scale))
            put(img, jx, jy, FISH_L)
            put(img, jx, jy + 1, FISH_D)
        # 参差雪白尖牙
        nt = max(4, int(round(5 * scale)))
        for ti in range(nt):
            u = ti / max(1, nt - 1)
            tx_t = mx + facing * int(round(1 * scale)) - facing * int(round(u * jlen * 0.85))
            th = max(2, int(round((2.6 - u * 0.8) * scale)))
            for dz in range(th):
                put(img, tx_t, my + int(round((3.6 - u * 1.4) * scale)) - dz, PAL["snow"])
            for dz in range(max(1, th - 1)):
                put(img, tx_t - facing, my - int(round((2.6 + u * 1.4) * scale)) + dz, PAL["ivory_h"])

        # 5. 灵动明亮大鱼眼（暖白虹膜 + 黑瞳 + 高光）
        ex = cx + facing * int(round(7 * scale))
        ey = cy - int(round(4.5 * scale))
        er = max(2, int(round(2.5 * scale)))
        for dy in range(-er, er + 1):
            for dx in range(-er, er + 1):
                if dx * dx + dy * dy <= er * er + 0.2:
                    if dx == facing * (er // 2) and dy == 0:
                        c = (16, 18, 32, 255)
                    elif dx == -facing and dy == -1:
                        c = PAL["snow"]
                    else:
                        c = LURE_Y if dy > 0 else PAL["snow"]
                    put(img, ex + dx, ey + dy, c)

        # 6. 透明荧光小胸鳍（画在鱼体侧面增强鱼类辨识！）
        px0 = cx + facing * int(round(1 * scale))
        py0 = cy + int(round(2.5 * scale))
        for k in range(max(4, int(round(7 * scale)))):
            u = k / max(1.0, 7 * scale)
            fh = max(1, int(round(math.sin(u * math.pi) * 3.5 * scale)))
            for dy in range(-fh, fh + 1):
                put(img, px0 - facing * k, py0 + dy, FIN_L if dy <= 0 else FIN_D)

        # 7. 额前优雅弧形钓竿 + 璀璨暖金发光大灯笼！
        lx0, ly0 = cx + facing * int(round(6 * scale)), cy - int(round(8.5 * scale))
        lx1, ly1 = cx + facing * int(round(23 * scale)), cy - int(round(2.5 * scale))
        l_steps = max(16, int(round(30 * scale)))
        for i in range(l_steps):
            u = i / max(1, l_steps - 1)
            px = int(round(lx0 + (lx1 - lx0) * u))
            py = int(round(ly0 + (ly1 - ly0) * u - math.sin(u * math.pi) * 13 * scale))
            put(img, px, py, LURE_Y if u > 0.72 else FISH_H)
            put(img, px, py + 1, FISH_M if u < 0.72 else LURE_O)
        # 耀眼暖金发光大灯笼（带微光晕环）
        lr = max(3, int(round(4.4 * scale)))
        for dy in range(-lr - 1, lr + 2):
            for dx in range(-lr - 1, lr + 2):
                d = math.hypot(dx, dy)
                if d <= lr:
                    c = LURE_C if d < lr * 0.45 else (LURE_Y if d < lr * 0.8 else LURE_O)
                    put(img, lx1 + dx, ly1 + 2 + dy, c)
                elif d <= lr + 1.2 and (dx + dy) % 2 == 0:
                    put(img, lx1 + dx, ly1 + 2 + dy, LURE_G)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_shadow_and_foam(s1, CX, CY + 6, 16, 6)
    draw_line(s1, CX + 4, CY + 4, CX - 6, CY - 8, FISH_L)
    draw_sparkle(s1, CX - 6, CY - 8, LURE_C, LURE_Y)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_shadow_and_foam(s2, CX, CY + 10, 26, 9)
    draw_angler(s2, CX + 4, CY - 2, 0.82, facing=-1)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_shadow_and_foam(s3, CX, CY + 12, 36, 12)
    draw_angler(s3, CX + 6, CY - 6, 1.12, facing=-1)
    draw_angler(s3, CX - 26, CY + 12, 0.58, facing=1)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 深海幽蓝微光海沟暗影（简洁通透，绝不抢鱼的主角视觉！）
    _ellipse(s4, CX, CY + 14, 46, 15, lambda x, y, nx, ny: (18, 36, 62, 255) if (nx * nx + ny * ny) < 0.68 else ((28, 58, 92, 255) if (x + y) % 2 == 0 else None))
    # 一大两小灵动游弋的发光深海灯笼鱼群（主角大鱼比例匀称，绝不臃肿像石头！）
    draw_angler(s4, CX + 10, CY - 10, 1.38, facing=-1)
    draw_angler(s4, CX - 30, CY + 12, 0.68, facing=1)
    draw_angler(s4, CX + 34, CY + 14, 0.58, facing=-1)

    base = "/assets/landmarks/water/abyssal-anglerfish-trench"
    return save_landmark(
        pub / "water/abyssal-anglerfish-trench",
        [s1, s2, s3, s4],
        {
            "id": "abyssal-anglerfish-trench",
            "name": "深海发光灯笼鱼沉渊巢",
            "subtitle": "幽蓝诱饵灯 → 幼鱼巡渊 → 巨型灯笼鱼 → 深海发光灯笼鱼沉渊巢",
            "theme": "water",
            "medium": "water",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "幽蓝诱饵灯", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": -6, "dy": -8, "color": "#ffe88a"}]},
                {"stage": 2, "label": "幼鱼巡渊", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": -16, "dy": -4, "color": "#ffe88a"}]},
                {"stage": 3, "label": "巨型灯笼鱼", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -22, "dy": -8, "color": "#fff2a8"}]},
                {
                    "stage": 4,
                    "label": "灯笼鱼沉渊巢",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -24, "dy": -12, "color": "#fff4b0"}, {"dx": -14, "dy": 10, "color": "#ffe488"}, {"dx": 20, "dy": 12, "color": "#ffe488"}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 12, "rx": 54, "ry": 18, "count": 9, "color": "#96e8ff"},
                        {"type": "fireflies", "dx": -10, "dy": -10, "rx": 48, "ry": 22, "count": 12, "color": "#fff0a0"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# WATER 2. 漂浮海獭贝壳木筏湾
# =============================================================================
def craft_sea_otter_shell_raft_cove(pub: Path) -> dict:
    """水域 11：漂浮海獭贝壳木筏湾（v2 治愈系大比例仰泳海獭精绘：圆圆米白脸+黑鼻胡须+小圆耳+毛绒栗棕身+双爪抱粉金大扇贝+翘脚蹼！）"""
    W, H = 186, 142
    CX, CY = 93, 92

    OT_XD = (74, 44, 28, 255)
    OT_D = (106, 66, 42, 255)
    OT_M = (148, 98, 64, 255)
    OT_L = (190, 140, 100, 255)
    OT_BELLY = (218, 178, 138, 255)
    OT_FACE = (242, 224, 198, 255)
    OT_NOSE = (44, 28, 24, 255)
    KELP_G = (68, 152, 86, 255)

    def draw_otter(img: Image.Image, cx: int, cy: int, scale: float = 1.0, holding_shell: bool = True, facing: int = -1) -> None:
        """
        超高辨识度仰泳海獭：
        - 仰面漂浮在白色水波环上
        - 圆滚滚米白色毛绒小脸 + 两只深棕小圆耳 + 黑亮豆眼 + 三角黑鼻头 + 小胡须
        - 温暖栗棕毛绒身躯 + 浅驼色圆肚皮 + 双前爪怀抱大扇贝 + 后方翘起两只小脚蹼与毛尾！
        """
        rx = max(7, int(round(14 * scale)))
        ry = max(4, int(round(7.5 * scale)))
        # 1. 水波浮圈与水影
        draw_water_shadow_and_foam(img, cx, cy + int(round(2 * scale)), rx + 3, ry + 2)
        # 2. 后方毛绒长尾 + 两只可爱翘出水面的深棕小脚蹼
        tx = cx - facing * int(round(rx * 1.15))
        for k in range(max(4, int(round(8 * scale)))):
            put(img, tx - facing * k, cy + int(round(1 * scale)), OT_D if k < 4 else OT_XD)
            put(img, tx - facing * k, cy + int(round(2 * scale)), OT_XD)
        # 一对翘出水面的小脚蹼（仰泳海獭灵魂特征！）
        fx = cx - facing * int(round(rx * 0.78))
        for dy_f in (-2, 1):
            _ellipse(img, fx, cy - int(round(2 * scale)) + dy_f, max(2, int(round(3.2 * scale))), max(2, int(round(2.0 * scale))),
                     lambda x, y, nx, ny: OT_D if ny < 0 else OT_XD)

        # 3. 温暖毛绒栗棕圆润躯干 + 浅驼色圆肚皮
        _ellipse(img, cx, cy, rx, ry, lambda x, y, nx, ny: (
            OT_BELLY if (abs(nx) < 0.55 and ny < 0.15) else (OT_L if ny < -0.2 else (OT_M if ny < 0.45 else OT_D))
        ))

        # 4. 圆润浅米色海獭大圆头（微微抬起水面）
        hx = cx + facing * int(round(rx * 0.72))
        hy = cy - int(round(ry * 0.45))
        hrx = max(4, int(round(7.2 * scale)))
        hry = max(4, int(round(6.2 * scale)))
        # 一对深棕圆圆小耳朵
        for es in (-1, 1):
            ex_e = hx + es * int(round(hrx * 0.68))
            ey_e = hy - int(round(hry * 0.68))
            _ellipse(img, ex_e, ey_e, max(1, int(round(2.0 * scale))), max(1, int(round(2.0 * scale))),
                     lambda x, y, nx, ny: OT_D if ny < 0 else OT_XD)
        # 米白毛绒圆脸（两侧微栗棕毛边）
        _ellipse(img, hx, hy, hrx, hry, lambda x, y, nx, ny: (
            OT_FACE if (nx * nx + ny * ny < 0.65) else (OT_L if ny < 0.3 else OT_M)
        ))
        # 黑亮小豆眼、三角黑鼻头与可爱小胡须！
        ey_o = hy - int(round(1.4 * scale))
        eye_dx = max(2, int(round(2.5 * scale)))
        put(img, hx - eye_dx, ey_o, OT_NOSE)
        put(img, hx + eye_dx, ey_o, OT_NOSE)
        if scale >= 1.1:
            put(img, hx - eye_dx, ey_o - 1, PAL["snow"])
            put(img, hx + eye_dx, ey_o - 1, PAL["snow"])
        # 三角黑鼻头
        ny_o = hy + int(round(0.8 * scale))
        put(img, hx - 1, ny_o, OT_NOSE)
        put(img, hx, ny_o, OT_NOSE)
        put(img, hx + 1, ny_o, OT_NOSE)
        put(img, hx, ny_o + 1, OT_NOSE)
        # 嘴边浅白小胡须
        for ws in (-1, 1):
            put(img, hx + ws * (eye_dx + 2), ny_o + 1, PAL["snow"])
            put(img, hx + ws * (eye_dx + 3), ny_o + 1, OT_FACE)

        # 5. 双小黑棕前爪捧在胸前 + 怀抱一颗彩色褶皱大扇贝！
        sx_c = cx + facing * int(round(rx * 0.12))
        sy_c = cy - int(round(ry * 0.45))
        if holding_shell:
            srx = max(3, int(round(5.0 * scale)))
            sry = max(2, int(round(3.8 * scale)))
            _ellipse(img, sx_c, sy_c, srx, sry, lambda x, y, nx, ny: (
                PAL["sakura_p"] if (ny < -0.2 and (x % 2 == 0)) else (PAL["sakura_h"] if (x % 2 == 0) else PAL["gold_h"])
            ))
        # 两侧抱住扇贝的圆圆小前爪
        for ps in (-1, 1):
            px_p = sx_c + ps * max(2, int(round(4.2 * scale)))
            py_p = sy_c + int(round(1.2 * scale))
            _ellipse(img, px_p, py_p, max(1, int(round(2.0 * scale))), max(1, int(round(1.6 * scale))),
                     lambda x, y, nx, ny: OT_D if ny < 0 else OT_XD)

    def draw_drift_raft(img: Image.Image, cx: int, cy: int, rx: int, ry: int) -> None:
        draw_water_shadow_and_foam(img, cx, cy + 2, rx + 2, ry + 1)
        draw_iso_box(img, cx, cy, rx, ry, 4, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], cx + cy)

    def draw_giant_scallop_hut(img: Image.Image, cx: int, cy: int, r: int, pink: bool = True) -> None:
        # 精致带肋纹的扇贝凉棚（不是平椭圆！）
        for dy in range(-r, 3):
            for dx in range(-r, r + 1):
                nx = dx / max(1, r)
                ny = (dy + r * 0.2) / max(1, r * 0.9)
                if nx * nx + ny * ny <= 1.0:
                    ang = math.atan2(dy - 2, dx)
                    rib = math.sin(ang * 10.0) > 0.0
                    if pink:
                        c = PAL["sakura_p"] if (ny < -0.3 and rib) else (PAL["sakura_h"] if rib else PAL["sakura_m"])
                    else:
                        c = PAL["snow"] if (ny < -0.3 and rib) else (PAL["gold_h"] if rib else PAL["gold_l"])
                    put(img, cx + dx, cy + dy, c)

    # S1: 单只大比例仰泳抱贝壳小海獭！
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_otter(s1, CX, CY + 4, scale=1.32, holding_shell=True, facing=-1)

    # S2: 原木漂浮小筏 + 两只大比例牵手仰泳海獭！
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_drift_raft(s2, CX - 16, CY - 8, 14, 7)
    draw_otter(s2, CX - 10, CY + 10, scale=1.28, holding_shell=True, facing=-1)
    draw_otter(s2, CX + 22, CY + 8, scale=1.18, holding_shell=True, facing=1)
    draw_line(s2, CX + 4, CY + 9, CX + 9, CY + 9, OT_L)

    # S3: 双原木贝壳凉棚筏 + 三只治愈仰泳海獭家族
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_drift_raft(s3, CX - 20, CY - 10, 18, 9)
    draw_drift_raft(s3, CX + 22, CY - 12, 13, 6)
    draw_giant_scallop_hut(s3, CX - 20, CY - 16, 12, pink=True)
    draw_otter(s3, CX - 18, CY + 12, scale=1.34, holding_shell=True, facing=-1)
    draw_otter(s3, CX + 20, CY + 10, scale=1.22, holding_shell=True, facing=1)
    draw_otter(s3, CX + 2, CY + 24, scale=0.92, holding_shell=True, facing=-1)

    # S4: 治愈海獭贝壳木筏湾（后方温馨木筏贝壳小屋 + 漂浮海藻带 + 前方 3 只超大高辨识度仰泳抱贝海獭！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_drift_raft(s4, CX - 26, CY - 14, 22, 10)
    draw_drift_raft(s4, CX + 26, CY - 14, 18, 8)
    draw_drift_raft(s4, CX + 2, CY - 18, 14, 6)
    draw_giant_scallop_hut(s4, CX - 26, CY - 22, 14, pink=True)
    draw_giant_scallop_hut(s4, CX + 26, CY - 20, 11, pink=False)
    # 温暖挂灯柱
    for dz in range(10):
        put(s4, CX + 2, CY - 20 - dz, PAL["wood_d"])
    put(s4, CX + 2, CY - 31, PAL["gold_h"])
    put(s4, CX + 2, CY - 32, PAL["snow"])
    # 缠绕水面的绿色海藻固定带（真实海獭睡觉防漂走的习性！）
    for s in range(-44, 45):
        wy = CY + 14 + int(round(math.sin(s * 0.16) * 3.0))
        if s % 3 != 0:
            put(s4, CX + s, wy, KELP_G)
    # 3 只超大清晰、呆萌抱扇贝仰泳海獭主角（告别密密麻麻小棕点！）
    draw_otter(s4, CX - 26, CY + 10, scale=1.42, holding_shell=True, facing=-1)
    draw_otter(s4, CX + 24, CY + 10, scale=1.34, holding_shell=True, facing=1)
    draw_otter(s4, CX - 2, CY + 24, scale=1.12, holding_shell=True, facing=-1)

    base = "/assets/landmarks/water/sea-otter-shell-raft-cove"
    return save_landmark(
        pub / "water/sea-otter-shell-raft-cove",
        [s1, s2, s3, s4],
        {
            "id": "sea-otter-shell-raft-cove",
            "name": "漂浮海獭贝壳木筏湾",
            "subtitle": "仰泳小海獭 → 牵手海獭 → 贝壳木筏湾 → 治愈海獭贝壳乐园湾",
            "theme": "water",
            "medium": "water",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "仰泳小海獭", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "牵手海獭", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "贝壳木筏湾", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 40, "ry": 13, "count": 5, "color": "#ffd88a"}]},
                {
                    "stage": 4,
                    "label": "海獭贝壳乐园",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 2, "dy": -31, "color": "#fff0a0"}, {"dx": -26, "dy": -22, "color": "#f6c0ce"}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 16, "rx": 52, "ry": 16, "count": 8, "color": "#ffd88a"},
                        {"type": "fireflies", "dx": 0, "dy": -10, "rx": 48, "ry": 18, "count": 9, "color": "#ffe8a0"},
                    ],
                },
            ],
        },
    )


def build_pack_star_water(pub: Path) -> list[dict]:
    return [
        craft_celestial_constellation_whale(pub),
        craft_stardust_quill_library(pub),
        craft_abyssal_anglerfish_trench(pub),
        craft_sea_otter_shell_raft_cove(pub),
    ]
