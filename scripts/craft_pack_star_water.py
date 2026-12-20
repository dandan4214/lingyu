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

from import_ai_landmark import add_biome_bottom_underglow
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
    draw_iso_box(s1, CX, CY + 4, 13, 6, 7, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 1)
    draw_open_book(s1, CX, CY - 5, 8)
    draw_book_stack(s1, CX - 12, CY + 4, 2)

    # S2: 单层拱窗阅览亭 + 书堆 + 鹅毛笔墨水瓶
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s2, CX, CY + 6, 20, 10, 16, WALL_TOP, WALL_L, WALL_R, PAL["stone_d"], 2)
    draw_bookshelf_window(s2, CX - 14, CY - 1, 10, 11, 0.5)
    draw_bookshelf_window(s2, CX + 4, CY + 4, 10, 11, -0.5)
    draw_dome(s2, CX, CY - 10, 15, 10, (PAL["star_d"], PAL["star_m"], PAL["star_l"], PAL["gold_h"]), rim=PAL["gold_h"])
    draw_book_stack(s2, CX - 22, CY + 6, 3)
    draw_giant_quill(s2, CX + 18, CY + 4, 24)

    # S3: 双层藏书主楼（直接立在星光地表上，去掉突兀大底座！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s3, CX - 2, CY + 8, 22, 11, 24, WALL_TOP, WALL_L, WALL_R, PAL["stone_d"], 4)
    draw_bookshelf_window(s3, CX - 19, CY + 3, 12, 16, 0.5)
    draw_bookshelf_window(s3, CX + 3, CY + 9, 12, 16, -0.5)
    draw_dome(s3, CX - 2, CY - 16, 18, 12, (PAL["star_d"], PAL["star_m"], PAL["star_h"], PAL["gold_h"]), rim=PAL["gold_h"])
    draw_book_stack(s3, CX - 26, CY + 12, 4)
    draw_open_book(s3, CX - 2, CY + 16, 8)
    draw_giant_quill(s3, CX + 22, CY + 10, 36)

    # S4: 宏伟星尘大图书馆（直接去掉最下方突兀的星石大底座！建筑、书堆与鹅毛笔稳稳立在星光地基上！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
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
        真正 3/4 等距立体视角的深海发光灯笼鱼（facing=-1 朝向前左下方，facing=1 朝向前右下方）：
        - 尾部收向后上方，圆润厚实的鱼身向前下方饱满延展；
        - 巨型大嘴朝向【前下方】大张，深暗口腔清晰可见，上下颌环形排列尖锐半透冰白长牙；
        - 双眼呈 3/4 透视分布（近侧大眼 + 远侧眉骨微露眼），额前细长弯弓钓竿高高拱向前方，
          璀璨发光灯笼诱饵正好垂悬在巨口正前方！
        """
        s = scale
        f = facing  # -1 = forward-left, +1 = forward-right

        # 1. 后上方优雅分叉荧光青尾鳍（沿 2:1 等距轴向后上方延展）
        tx = cx - f * int(round(19 * s))
        ty = cy - int(round(6.5 * s))
        t_len = max(6, int(round(13 * s)))
        for i in range(t_len):
            u = i / max(1, t_len - 1)
            px = tx - f * i
            py_base = ty - int(round(u * 4.5 * s))
            outer = int(round((2.2 + u * 9.5) * s))
            inner = int(round(max(0.0, (u - 0.35) * 5.8) * s))
            for dy in range(-outer, outer + 1):
                if abs(dy) < inner:
                    continue
                is_edge = abs(dy) >= outer - 1 or abs(dy) == inner
                c = FIN_L if (is_edge or abs(dy) % 3 == 0) else FIN_D
                put(img, px, py_base + dy, c)

        # 2. 飘逸波浪荧光青背鳍（从后背脊拱起）
        d_steps = max(6, int(round(15 * s)))
        for i in range(d_steps):
            u = i / max(1, d_steps - 1)
            fx = cx - f * int(round((17 - u * 16) * s))
            fy = cy - int(round((8.0 + math.sin(u * math.pi) * 3.2) * s))
            fh = max(2, int(round(math.sin(u * math.pi) * 7.2 * s)))
            for dz in range(fh):
                put(img, fx, fy - dz, FIN_L if (dz >= fh - 2 or i % 3 == 0) else FIN_D)

        # 3. 远侧小胸鳍（从远侧颊后微探出，增强 3/4 立体感）
        for k in range(max(3, int(round(6 * s)))):
            u = k / max(1.0, 6 * s)
            px = cx + f * int(round((12 + k * 0.9) * s))
            py = cy - int(round((1.5 + u * 2.5) * s))
            fh = max(1, int(round((1.0 - u * 0.5) * 2.8 * s)))
            for dy in range(-fh, fh + 1):
                put(img, px, py + dy, FIN_L if dy == -fh else FIN_D)

        # 4. 3/4 等距饱满流线躯干（从后上尾柄 -> 浑圆肌肉躯干 -> 前下硕大鱼首！）
        steps = max(24, int(round(40 * s)))
        for i in range(steps):
            u = i / max(1, steps - 1)  # 0=后上尾柄, 1=前下鱼首
            bx = cx - f * int(round((19 - u * 28) * s))
            by = cy + int(round((-6.5 + u * 8.5 - math.sin(u * math.pi) * 2.0) * s))
            # 尾部收细 -> 中前段厚实饱满圆润（真正 3/4 立体灯笼鱼体态）
            ry = (2.6 + 9.2 * (math.sin(u * math.pi * 0.72 + 0.08) ** 0.78)) * s
            rx = ry * (0.95 + 0.16 * u)
            iry, irx = max(1, int(math.ceil(ry))), max(1, int(math.ceil(rx)))
            for dy in range(-iry, iry + 1):
                for dx in range(-irx, irx + 1):
                    if (dx / max(0.5, rx)) ** 2 + (dy / max(0.5, ry)) ** 2 <= 1.0:
                        nx = dx / max(1.0, rx)
                        ny = dy / max(1.0, ry)
                        light = -nx * 0.35 - ny * 0.75
                        if light > 0.52:
                            c = FISH_H
                        elif light > 0.12:
                            c = FISH_L
                        elif light > -0.28:
                            c = FISH_M
                        elif light > -0.62:
                            c = FISH_D
                        else:
                            c = BELLY_C if (u > 0.45 and ny > 0.65) else FISH_XD
                        put(img, bx + dx, by + dy, c)
            # 发光荧光青侧线星点
            if 0.16 < u < 0.68 and i % 5 == 0:
                put(img, bx, by - int(round(ry * 0.15)), FIN_L)

        # 5. 核心修复：朝向【前下方】大张的 3/4 等距巨型獠牙大口！
        mx = cx + f * int(round(10.5 * s))
        my = cy + int(round(5.0 * s))
        m_rx = max(4.0, 9.2 * s)
        m_ry = max(3.0, 6.2 * s)
        # 5a. 厚实前突的下颌骨外缘（标志性深海灯笼鱼地包天下巴，朝前下方张开！）
        jaw_rx = m_rx + 2.2 * s
        jaw_ry = m_ry + 2.0 * s
        for dy in range(0, int(math.ceil(jaw_ry)) + 2):
            for dx in range(-int(math.ceil(jaw_rx)) - 1, int(math.ceil(jaw_rx)) + 2):
                nx = dx / max(1.0, jaw_rx)
                ny = dy / max(1.0, jaw_ry)
                d2 = nx * nx + ny * ny
                if 0.62 <= d2 <= 1.04:
                    c = FISH_L if (ny < 0.55 and nx * f > -0.2) else (FISH_M if ny < 0.82 else FISH_D)
                    put(img, mx + dx, my + dy + int(round(1.0 * s)), c)

        # 5b. 深邃暗黑口腔内腔（朝向前下方敞开的 U 形大洞！）
        MOUTH_DEEP = (16, 8, 22, 255)
        for dy in range(-int(math.ceil(m_ry)), int(math.ceil(m_ry)) + 1):
            for dx in range(-int(math.ceil(m_rx)), int(math.ceil(m_rx)) + 1):
                # 微微随 3/4 朝向倾斜的椭圆口腔
                tx_m = dx + f * dy * 0.18
                nx = tx_m / max(1.0, m_rx)
                ny = dy / max(1.0, m_ry)
                d2 = nx * nx + ny * ny
                if d2 <= 1.0:
                    if d2 < 0.36:
                        c = MOUTH_DEEP
                    elif ny > 0.25 and d2 < 0.75:
                        c = MOUTH_R  # 口腔内深暗绯红舌底
                    else:
                        c = MOUTH_D
                    put(img, mx + dx, my + dy, c)

        # 5c. 上颌吻部唇缘（覆盖口腔顶缘，自然衔接鱼首）
        for dx in range(-int(math.ceil(m_rx)), int(math.ceil(m_rx)) + 1):
            u = dx / max(1.0, m_rx)
            if abs(u) <= 1.0:
                uy = my - int(round(math.sqrt(max(0.0, 1.0 - u * u)) * m_ry))
                put(img, mx + dx, uy, FISH_L if u * f > 0 else FISH_M)
                put(img, mx + dx, uy - 1, FISH_H if u * f > 0.1 else FISH_L)

        # 5d. 半透冰白尖锐獠牙（沿下颌与上颌整圈向内弯曲排列，清晰框住暗黑口腔！）
        TOOTH_HI = (242, 252, 255, 255)
        TOOTH_TR = (176, 232, 248, 255)
        n_low = max(5, int(round(7 * s)))
        for ti in range(n_low):
            ang = math.radians(15 + (ti / max(1, n_low - 1)) * 150)  # 沿下颌弧线分布
            bx_t = mx + int(round(math.cos(ang) * m_rx * 0.96))
            by_t = my + int(round(math.sin(ang) * m_ry * 0.96))
            # 牙齿向口腔内上方尖锐伸出（前中牙最长！）
            center_boost = math.sin((ti + 0.5) / n_low * math.pi)
            t_len_px = max(2, int(round((2.6 + center_boost * 2.8) * s)))
            for dz in range(t_len_px):
                inward_x = int(round(-math.cos(ang) * dz * 0.35))
                put(img, bx_t + inward_x, by_t - dz, TOOTH_HI if dz >= t_len_px - 2 else TOOTH_TR)

        n_up = max(4, int(round(6 * s)))
        for ti in range(n_up):
            ang = math.radians(200 + (ti / max(1, n_up - 1)) * 140)  # 沿上颌弧线分布
            bx_t = mx + int(round(math.cos(ang) * m_rx * 0.92))
            by_t = my + int(round(math.sin(ang) * m_ry * 0.92))
            center_boost = math.sin((ti + 0.5) / n_up * math.pi)
            t_len_px = max(2, int(round((2.0 + center_boost * 2.0) * s)))
            for dz in range(t_len_px):
                inward_x = int(round(-math.cos(ang) * dz * 0.3))
                put(img, bx_t + inward_x, by_t + dz, TOOTH_HI if dz == t_len_px - 1 else TOOTH_TR)

        # 6. 3/4 立体双眼（近侧明亮幽光大眼 + 远侧眉骨微露眼，瞬间确立前向 3/4 视角！）
        # 近侧大眼
        ex1 = cx + f * int(round(3.5 * s))
        ey1 = cy - int(round(5.0 * s))
        er1 = max(2, int(round(2.6 * s)))
        for dy in range(-er1, er1 + 1):
            for dx in range(-er1, er1 + 1):
                if dx * dx + dy * dy <= er1 * er1 + 0.2:
                    if dx == f * (er1 // 2) and dy == 0:
                        c = (14, 16, 28, 255)
                    elif dx == -f and dy == -1:
                        c = PAL["snow"]
                    else:
                        c = LURE_Y if dy > 0 else LURE_G
                    put(img, ex1 + dx, ey1 + dy, c)
        # 远侧微露眼（位于口角远侧眉骨处）
        if s >= 0.7:
            ex2 = cx + f * int(round(13.5 * s))
            ey2 = cy - int(round(3.5 * s))
            er2 = max(1, int(round(1.8 * s)))
            for dy in range(-er2, er2 + 1):
                for dx in range(-er2, er2 + 1):
                    if dx * dx + dy * dy <= er2 * er2 + 0.2:
                        c = (14, 16, 28, 255) if (dx == f and dy == 0) else LURE_G
                        put(img, ex2 + dx, ey2 + dy, c)

        # 7. 近侧半透荧光青胸鳍（从近侧颊后向后下方扇形展开）
        px0 = cx - f * int(round(2.5 * s))
        py0 = cy + int(round(3.0 * s))
        p_len = max(4, int(round(8.5 * s)))
        for k in range(p_len):
            u = k / max(1, p_len - 1)
            fh = max(1, int(round(math.sin(u * math.pi) * 4.0 * s)))
            for dy in range(-fh, fh + 1):
                put(img, px0 - f * k, py0 + int(round(u * 2.5 * s)) + dy, FIN_L if dy <= 0 else FIN_D)

        # 8. 额前细长弯弓钓竿（Illicium）高高拱向前方，发光诱饵（Esca）正好垂悬在巨口正前方！
        lx0, ly0 = cx + f * int(round(7.5 * s)), cy - int(round(9.0 * s))
        lx1, ly1 = cx + f * int(round(23.5 * s)), cy + int(round(2.0 * s))
        l_steps = max(18, int(round(34 * s)))
        for i in range(l_steps):
            u = i / max(1, l_steps - 1)
            # 高拱弧形钓竿向前弯曲垂落至巨口正前方
            arch = math.sin(u * math.pi) * 14.5 * s
            fwd = math.sin(u * math.pi) * 4.0 * s
            px = int(round(lx0 + (lx1 - lx0) * u + f * fwd))
            py = int(round(ly0 + (ly1 - ly0) * u - arch))
            put(img, px, py, LURE_Y if u > 0.76 else FISH_H)
            put(img, px, py + 1, FISH_M if u < 0.76 else LURE_O)

        # 璀璨发光生物灯笼诱饵（正好垂挂在大张的獠牙巨口正前方！）
        lr = max(3, int(round(4.6 * s)))
        lure_cy = ly1 + int(round(2.5 * s))
        for dy in range(-lr - 2, lr + 3):
            for dx in range(-lr - 2, lr + 3):
                d = math.hypot(dx, dy)
                if d <= lr:
                    c = LURE_C if d < lr * 0.48 else (LURE_Y if d < lr * 0.82 else LURE_O)
                    put(img, lx1 + dx, lure_cy + dy, c)
                elif d <= lr + 1.8 and (dx + dy) % 2 == 0:
                    put(img, lx1 + dx, lure_cy + dy, LURE_G)
        # 诱饵下垂的 3 条微光触丝
        for fx_off, flen in ((-2, 3), (0, 4), (2, 3)):
            for dz in range(1, max(2, int(round(flen * s)))):
                put(img, lx1 + fx_off, lure_cy + lr + dz, LURE_G if dz % 2 == 1 else LURE_Y)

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
                    "glows": [{"dx": -22, "dy": -4, "color": "#fff4b0"}, {"dx": -14, "dy": 14, "color": "#ffe488"}, {"dx": 20, "dy": 16, "color": "#ffe488"}],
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
        # 强化木筏吃水倒影与双层白色浮水涟漪浪花，告别原木板生硬浮贴感
        draw_water_shadow_and_foam(img, cx, cy + 3, rx + 5, ry + 3)
        draw_iso_box(img, cx, cy, rx, ry, 4, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], cx + cy)
        # 吃水线前缘细腻白浪泡沫
        for dx in range(-rx, rx + 1, 2):
            v_bot = int(round(ry * (1 - abs(dx) / max(1, rx))))
            put(img, cx + dx, cy + v_bot + 1, PAL["snow"] if (dx % 4 == 0) else PAL["water_p"])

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
    for im_st in (s1, s2, s3, s4):
        add_biome_bottom_underglow(im_st, "water", strength=0.28)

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
