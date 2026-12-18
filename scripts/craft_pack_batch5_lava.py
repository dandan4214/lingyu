"""
灵屿 · 第五批精选扩充（熔岩地貌 lava × 4 套高精雕奇观）
1. 龙蛋孵化巢（dragon-egg-hatchery）
2. 达洛尔硫磺彩泉（dallol-sulfur-springs）
3. 玄武岩巨人堤道（basalt-giants-causeway）
4. 熔岩矿车轨道矿坑（lava-minecart-foundry）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    PAL,
    draw_brazier,
    draw_crystal,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_sparkle,
    draw_thick_seg,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

OBS_TOP = (PAL["obs_l"], PAL["obs_m"])
OBS_L = (PAL["obs_m"], PAL["obs_d"])
OBS_R = (PAL["obs_d"], (24, 20, 30, 255))
STONE_TOP = (PAL["stone_l"], PAL["stone_m"])
STONE_L = (PAL["stone_m"], PAL["stone_d"])
STONE_R = (PAL["stone_d"], (58, 60, 68, 255))
WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])

BASALT_XD = (26, 21, 28, 255)
BASALT_D = (42, 35, 44, 255)
BASALT_M = (66, 56, 68, 255)
BASALT_L = (96, 82, 98, 255)
BASALT_H = (132, 116, 134, 255)


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _draw_obsidian_spire(img: Image.Image, bx: int, by: int, h: int, w: int, lean: int = 0) -> None:
    """锯齿黑曜石尖柱（带紫灰棱面高光与底部熔岩微光）"""
    for dz in range(h):
        t = dz / max(1, h - 1)
        ox = int(round(lean * t))
        hw = max(0, int(round(w * (1.0 - t * 0.88))))
        for dx in range(-hw, hw + 1):
            if dz < 3 and abs(dx) <= 1:
                c = PAL["lava_m"] if dz == 0 else PAL["lava_d"]
            elif dx < 0:
                c = PAL["obs_h"] if (dx == -hw and t > 0.3) else PAL["obs_l"]
            elif dx == 0:
                c = PAL["obs_m"] if t < 0.7 else PAL["obs_h"]
            else:
                c = PAL["obs_d"] if dx < hw else BASALT_XD
            put(img, bx + ox + dx, by - dz, c)


# =============================================================================
# 1. LAVA: 龙蛋孵化巢 (dragon-egg-hatchery)
# =============================================================================
def craft_dragon_egg_hatchery(pub: Path) -> dict:
    """岩浆：龙蛋孵化巢：黑曜石巢穴 → 发光龙蛋 → 裂壳破光 → 幼龙破壳喷火"""
    W, H = 156, 132
    CX, CY = 78, 88

    DRG_XD = (96, 14, 24, 255)
    DRG_D = (154, 22, 34, 255)
    DRG_M = (208, 38, 44, 255)
    DRG_L = (244, 76, 62, 255)
    DRG_H = (255, 148, 108, 255)

    BLY_D = (184, 122, 24, 255)
    BLY_M = (238, 184, 52, 255)
    BLY_H = (255, 240, 152, 255)

    MEM_D = (210, 74, 22, 255)
    MEM_M = (248, 134, 34, 255)
    MEM_L = (255, 194, 72, 255)
    MEM_H = (255, 238, 142, 255)

    def _fill_poly(img: Image.Image, pts: list[tuple[float, float]], color_fn) -> None:
        """实心扫描线多边形填充（彻底杜绝龙翼膜梳齿状透明缝隙！）"""
        ys = [p[1] for p in pts]
        y_min = int(math.floor(min(ys)))
        y_max = int(math.ceil(max(ys)))
        n = len(pts)
        for y in range(y_min, y_max + 1):
            xs: list[float] = []
            for i in range(n):
                x0, y0 = pts[i]
                x1, y1 = pts[(i + 1) % n]
                if (y0 <= y < y1) or (y1 <= y < y0):
                    t = (y - y0) / (y1 - y0)
                    xs.append(x0 + t * (x1 - x0))
            xs.sort()
            for j in range(0, len(xs) - 1, 2):
                for x in range(int(math.floor(xs[j])), int(math.ceil(xs[j + 1])) + 1):
                    c = color_fn(x, y)
                    if c is not None:
                        put(img, x, y, c)

    def draw_nest_ring(img: Image.Image, cx: int, cy: int, rx: int, ry: int, ember_lvl: int = 1) -> None:
        # 接地暗影与外溢余烬裂隙
        draw_ground_shadow(img, cx, cy + 4, rx + 6, ry + 4, BASALT_XD, BASALT_D)
        if ember_lvl >= 1:
            for ang_deg in (25, 150, 210, 330):
                rad = math.radians(ang_deg)
                x0 = cx + int(round(math.cos(rad) * (rx - 2)))
                y0 = cy + int(round(math.sin(rad) * (ry - 1)))
                x1 = cx + int(round(math.cos(rad) * (rx + 7 + ember_lvl * 2)))
                y1 = cy + int(round(math.sin(rad) * (ry + 4 + ember_lvl)))
                draw_line(img, x0, y0, x1, y1, PAL["lava_l"] if ember_lvl >= 3 else PAL["lava_m"])

        # 外圈锯齿黑曜石筑巢石环（后半环）
        for deg in range(180, 361, 14):
            rad = math.radians(deg)
            bx = cx + int(round(math.cos(rad) * rx))
            by = cy + int(round(math.sin(rad) * ry))
            bh = 7 + int(hash2(deg, rx, 11) * 6)
            _draw_obsidian_spire(img, bx, by + 2, bh, 4, lean=int(math.cos(rad) * 2))

        # 巢穴内部滚烫灰烬与炽橙岩浆床
        def bed_fn(x: int, y: int, nx: float, ny: float) -> RGBA:
            d2 = nx * nx + ny * ny
            n = hash2(x, y, 17)
            if d2 < 0.42:
                return PAL["lava_h"] if (ember_lvl >= 3 and n > 0.55) else (PAL["lava_l"] if n > 0.35 else PAL["lava_m"])
            if d2 < 0.78:
                return PAL["lava_m"] if n > 0.45 else PAL["lava_d"]
            return BASALT_M if ny < 0 else BASALT_D

        _ellipse(img, cx, cy, rx - 3, ry - 2, bed_fn)

        # 前半环黑曜石石块（略低，露出巢内龙蛋）
        for deg in range(15, 170, 16):
            rad = math.radians(deg)
            bx = cx + int(round(math.cos(rad) * rx))
            by = cy + int(round(math.sin(rad) * ry))
            bh = 5 + int(hash2(deg, rx, 23) * 4)
            _draw_obsidian_spire(img, bx, by + 3, bh, 4, lean=int(math.cos(rad) * 2))

    def draw_dragon_egg(
        img: Image.Image,
        cx: int,
        by: int,
        rx: int,
        ry: int,
        pal4: tuple[RGBA, RGBA, RGBA, RGBA],
        cracked: bool = False,
        shattered: bool = False,
    ) -> None:
        """3D 龙鳞纹发光龙蛋（支持裂壳破光与破壳残壳）"""
        cy = by - ry + 2
        for dy in range(-ry, ry + 1):
            t_v = (dy + ry) / max(1, 2 * ry)  # 0=top, 1=bottom
            if shattered and t_v < 0.46:
                continue
            # 蛋形顶部略尖
            taper = 0.72 + 0.34 * math.sin(t_v * math.pi * 0.88 + 0.12)
            row_rx = max(1, int(round(rx * taper * math.sqrt(max(0.0, 1.0 - (dy / max(1, ry)) ** 2)))))
            for dx in range(-row_rx, row_rx + 1):
                nx = dx / max(1, rx)
                ny = dy / max(1, ry)
                if shattered and t_v < 0.54 and ((dx + dy) % 3 == 0):
                    continue
                # 熔岩鳞纹脉络
                vein = abs((dx * 2 + dy * 3) % 7) == 0
                light = -nx * 0.55 - ny * 0.5
                if cracked and abs(dx - int(math.sin(dy * 0.5) * 2)) <= 1 and -ry * 0.7 < dy < ry * 0.4:
                    c = PAL["snow"] if abs(dx - int(math.sin(dy * 0.5) * 2)) == 0 else PAL["gold_h"]
                elif cracked and abs(dy + 2 - abs(dx) // 2) <= 1 and abs(dx) < row_rx - 1:
                    c = PAL["gold_h"]
                elif vein and light > -0.3:
                    c = PAL["lava_h"] if light > 0.2 else PAL["lava_l"]
                elif light > 0.45:
                    c = pal4[3]
                elif light > 0.08:
                    c = pal4[2]
                elif light > -0.32:
                    c = pal4[1]
                else:
                    c = pal4[0]
                put(img, cx + dx, cy + dy, c)
        # 裂壳时露出破壳小龙吻、金瞳与小龙爪
        if cracked:
            # 破壳缝中探出的小红龙吻与亮金眼
            for dx in (-2, -1, 0, 1):
                put(img, cx + dx, cy - 5, DRG_L if dx < 0 else DRG_M)
                put(img, cx + dx, cy - 4, DRG_M if dx < 1 else DRG_D)
            put(img, cx - 1, cy - 5, PAL["gold_h"])
            put(img, cx + 1, cy - 5, PAL["snow"])
            for sx in (-4, 4):
                put(img, cx + sx, cy - 2, DRG_L)
                put(img, cx + sx, cy - 3, BLY_H)
                put(img, cx + sx + (1 if sx > 0 else -1), cy - 2, DRG_M)
            draw_sparkle(img, cx, cy - ry - 2, PAL["snow"], PAL["gold_h"])

    def draw_baby_dragon(img: Image.Image, cx: int, by: int) -> None:
        """
        1× 与 2× 视角皆一眼可辨的破壳喷火红金幼龙：
        - 宽大清晰的展翅蝙蝠状龙翼（实心炽橙发光翼膜 + 深绯红翼骨 + 扇贝下缘）
        - 放大高辨识度龙首（双根上翘金角 + 凌厉金白龙瞳 + 立体长吻 + 张口喷出炽白金橙烈焰弧！）
        - 饱满绯红鳞躯 + 明亮金腹鳞甲 + 紧抓蛋壳利爪 + 盘绕蛋壳的带刺长龙尾！
        """
        # 1. 右后展翼（向右上宽大舒展的实心蝙蝠翼膜 + 扇贝弧下缘 + 绯红翼骨）
        rw_poly = [
            (cx + 4, by - 14),   # 肩关节
            (cx + 18, by - 36),  # 翼肘高点
            (cx + 38, by - 31),  # 外翼尖
            (cx + 31, by - 25),  # 扇贝凹1
            (cx + 33, by - 17),  # 中翼指尖
            (cx + 25, by - 16),  # 扇贝凹2
            (cx + 23, by - 11),  # 内翼指尖
            (cx + 14, by - 12),  # 扇贝凹3
            (cx + 6, by - 9),    # 翼根连躯干
        ]
        _fill_poly(
            img,
            rw_poly,
            lambda x, y: MEM_H
            if (by - y > 22 and x < cx + 28)
            else (MEM_L if (by - y > 16) else (MEM_M if (x + y) % 3 != 0 else MEM_D)),
        )
        # 右翼深绯红粗壮翼骨与辐射指骨 + 金色翼爪
        draw_thick_seg(img, cx + 4, by - 14, cx + 18, by - 36, 1.8, 1.3, (DRG_XD, DRG_D, DRG_M, DRG_L))
        draw_thick_seg(img, cx + 18, by - 36, cx + 38, by - 31, 1.3, 0.8, (DRG_XD, DRG_D, DRG_M, DRG_L))
        draw_line(img, cx + 18, by - 35, cx + 33, by - 17, DRG_D)
        draw_line(img, cx + 18, by - 34, cx + 23, by - 11, DRG_D)
        put(img, cx + 18, by - 37, BLY_H)
        put(img, cx + 19, by - 38, BLY_H)

        # 2. 左展翼（向左上高高扬起，与龙颈清晰分离）
        lw_poly = [
            (cx - 2, by - 15),   # 左肩
            (cx - 14, by - 39),  # 左翼肘高点
            (cx - 32, by - 34),  # 左外翼尖
            (cx - 25, by - 27),  # 扇贝凹1
            (cx - 26, by - 20),  # 左中指尖
            (cx - 19, by - 19),  # 扇贝凹2
            (cx - 16, by - 14),  # 左内指尖
            (cx - 9, by - 14),   # 扇贝凹3
            (cx - 4, by - 10),   # 左翼根
        ]
        _fill_poly(
            img,
            lw_poly,
            lambda x, y: MEM_H
            if (by - y > 24 and x > cx - 24)
            else (MEM_L if (by - y > 18) else (MEM_M if (x + y) % 3 != 0 else MEM_D)),
        )
        draw_thick_seg(img, cx - 2, by - 15, cx - 14, by - 39, 1.8, 1.3, (DRG_XD, DRG_D, DRG_M, DRG_L))
        draw_thick_seg(img, cx - 14, by - 39, cx - 32, by - 34, 1.3, 0.8, (DRG_XD, DRG_D, DRG_M, DRG_L))
        draw_line(img, cx - 14, by - 38, cx - 26, by - 20, DRG_D)
        draw_line(img, cx - 14, by - 37, cx - 16, by - 14, DRG_D)
        put(img, cx - 14, by - 40, BLY_H)
        put(img, cx - 15, by - 41, BLY_H)

        # 3. 盘绕破壳蛋周边的带刺长龙尾（向右下方伸出再上扬卷起）
        tail_pts = [
            (cx + 6, by - 4, 2.8),
            (cx + 16, by, 2.3),
            (cx + 25, by - 3, 1.9),
            (cx + 30, by - 10, 1.5),
            (cx + 26, by - 16, 1.1),
        ]
        for i in range(len(tail_pts) - 1):
            x0, y0, r0 = tail_pts[i]
            x1, y1, r1 = tail_pts[i + 1]
            draw_thick_seg(img, x0, y0, x1, y1, r0, r1, (DRG_XD, DRG_D, DRG_M, DRG_L))
        # 龙尾背部的金色尖刺
        for sx, sy in ((cx + 14, by - 2), (cx + 22, by - 5), (cx + 28, by - 9), (cx + 28, by - 14)):
            put(img, sx, sy, BLY_H)
            put(img, sx, sy - 1, BLY_M)
        # 尾尖锋利金红矛刺
        for dx, dy, col in ((0, 0, DRG_L), (-1, -1, DRG_H), (1, -1, DRG_M), (0, -2, BLY_H), (-1, -2, BLY_H)):
            put(img, cx + 25 + dx, by - 17 + dy, col)

        # 4. 饱满挺拔的幼龙躯干 + 分节明亮金腹鳞甲（稳稳立于破蛋口，零缝隙）
        def body_fn(x: int, y: int, nx: float, ny: float) -> RGBA:
            # 胸前金色腹鳞（带清晰的水平节纹）
            if -0.52 <= nx <= 0.22 and ny > -0.45:
                if (y - by) % 3 == 0:
                    return BLY_D
                return BLY_H if nx < -0.10 else BLY_M
            light = -nx * 0.55 - ny * 0.45
            if light > 0.48:
                return DRG_H
            if light > 0.15:
                return DRG_L
            if light > -0.25:
                return DRG_M
            if light > -0.58:
                return DRG_D
            return DRG_XD

        _ellipse(img, cx, by - 9, 9.2, 10.2, body_fn)

        # 紧抓蛋壳边缘的两只强壮带爪前足
        for side in (-1, 1):
            fx = cx + side * 6
            draw_thick_seg(img, fx, by - 5, fx + side * 3, by, 2.0, 1.5, (DRG_XD, DRG_D, DRG_M, DRG_L))
            # 三根亮金小爪指
            put(img, fx + side * 2, by + 1, BLY_H)
            put(img, fx + side * 3, by + 2, BLY_H)
            put(img, fx + side * 4, by + 1, BLY_M)

        # 5. 强健 S 形昂起龙颈 + 背部金棘
        draw_thick_seg(img, cx - 1, by - 16, cx - 4, by - 25, 4.0, 3.2, (DRG_XD, DRG_D, DRG_M, DRG_L))
        # 颈前金色喉鳞
        for dz in range(7):
            put(img, cx - 4 - (dz // 3), by - 17 - dz, BLY_H if dz % 2 == 0 else BLY_M)
        # 颈背金色背棘
        for dx, dy in ((2, -19), (1, -22), (0, -25)):
            put(img, cx + dx, by + dy, BLY_H)
            put(img, cx + dx + 1, by + dy, BLY_M)

        # 6. 放大高辨识度幼龙头部（朝左前昂首喷火！）
        hx, hy = cx - 6, by - 28
        _ellipse(
            img,
            hx,
            hy,
            7.2,
            5.4,
            lambda x, y, nx, ny: DRG_H
            if (-nx - ny) > 0.72
            else (DRG_L if ny < -0.1 else (DRG_M if ny < 0.45 else DRG_D)),
        )
        # 粗壮突出的上龙吻 + 鼻孔
        draw_thick_seg(img, hx - 4, hy - 1, hx - 12, hy, 2.8, 2.0, (DRG_D, DRG_M, DRG_L, DRG_H))
        put(img, hx - 11, hy - 1, DRG_XD)  # 鼻孔
        put(img, hx - 12, hy - 2, DRG_H)   # 鼻尖高光
        # 清晰张开的下颚（与上吻间露出炽亮喉腔与尖牙！）
        draw_thick_seg(img, hx - 3, hy + 3, hx - 10, hy + 6, 1.8, 1.2, (DRG_XD, DRG_D, DRG_M, DRG_L))
        # 口腔内炽白金火光 + 白色小尖牙
        for mx in range(-9, -3):
            put(img, hx + mx, hy + 2, PAL["gold_h"] if mx < -5 else PAL["lava_l"])
            put(img, hx + mx, hy + 3, PAL["snow"] if mx < -6 else PAL["gold_h"])
        put(img, hx - 10, hy + 1, PAL["snow"])  # 上尖牙
        put(img, hx - 8, hy + 1, PAL["snow"])
        put(img, hx - 9, hy + 4, PAL["snow"])   # 下尖牙

        # 凌厉的深红眉棱 + 炽亮琥珀金白龙瞳（一眼聚焦！）
        for bx_o in (-5, -4, -3, -2):
            put(img, hx + bx_o, hy - 3, DRG_XD)
        put(img, hx - 4, hy - 2, PAL["snow"])
        put(img, hx - 3, hy - 2, PAL["gold_h"])
        put(img, hx - 4, hy - 1, PAL["gold_h"])
        put(img, hx - 3, hy - 1, DRG_XD)  # 竖瞳

        # 两根醒目向后上方优雅弯翘的粗金色龙角！
        draw_thick_seg(img, hx + 2, hy - 4, hx + 10, hy - 12, 1.6, 0.7, (BLY_D, BLY_M, BLY_H, PAL["snow"]))
        draw_thick_seg(img, hx - 2, hy - 4, hx + 5, hy - 13, 1.5, 0.7, (BLY_D, BLY_M, BLY_H, PAL["snow"]))
        # 颊侧下颌小金刺
        put(img, hx + 3, hy + 2, BLY_M)
        put(img, hx + 4, hy + 2, BLY_H)

        # 7. 从张开的龙口喷薄而出的炽热白金橙弧形龙息烈焰（双遍绘制：先外焰后炽白内芯，避免后圈盖住亮芯！）
        # Pass 1: 炽橙红动态外焰包络 + 尾端火舌分叉
        for s in range(34):
            u = s / 33.0
            fx = (hx - 12) - u * 34.0
            fy = (hy + 2) + u * 4.5 - math.sin(u * math.pi) * 7.0
            # 前段收窄、中段膨胀、尾端随火舌收尖
            fr = 1.6 + 4.2 * math.sin(u * math.pi * 0.90 + 0.10) * (1.0 - 0.18 * u)
            ir = max(1, int(math.ceil(fr)))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    d = math.hypot(dx, dy) / max(0.5, fr)
                    jag = (hash2(int(fx) + dx, int(fy) + dy, 709) - 0.5) * (0.45 * u)
                    if d + jag <= 1.0:
                        c = PAL["lava_l"] if d < 0.72 else PAL["lava_m"]
                        put(img, int(round(fx)) + dx, int(round(fy)) + dy, c)
        # Pass 2: 耀眼金黄中焰 + 龙口喷出的炽白高热火芯
        for s in range(28):
            u = s / 27.0
            fx = (hx - 12) - u * 27.0
            fy = (hy + 2) + u * 3.5 - math.sin(u * math.pi * 0.92) * 5.8
            fr_y = (1.3 + 2.5 * math.sin(u * math.pi * 0.85 + 0.15)) * (1.0 - 0.35 * u)
            ir = max(1, int(math.ceil(fr_y)))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    d = math.hypot(dx, dy) / max(0.5, fr_y)
                    if d <= 1.0:
                        c = PAL["snow"] if (d < 0.45 and u < 0.62) else PAL["gold_h"]
                        put(img, int(round(fx)) + dx, int(round(fy)) + dy, c)
        # 烈焰前端飞溅的炽亮火花与火舌尖
        for ex, ey, col in (
            (-45, -1, PAL["gold_h"]),
            (-47, -4, PAL["lava_l"]),
            (-43, 4, PAL["lava_l"]),
            (-38, -8, PAL["gold_h"]),
            (-50, 1, PAL["lava_m"]),
        ):
            put(img, hx + ex, hy + ey, col)

    EGG_RUBY = (DRG_XD, DRG_D, DRG_M, DRG_H)
    EGG_AMBER = (PAL["lava_d"], PAL["lava_m"], PAL["lava_l"], PAL["gold_h"])
    EGG_OBS = (PAL["obs_d"], PAL["obs_m"], PAL["obs_l"], PAL["lava_h"])

    # S1: 黑曜石巢穴
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_nest_ring(s1, CX, CY + 4, 24, 11, ember_lvl=1)

    # S2: 发光龙蛋
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_obsidian_spire(s2, CX - 28, CY - 2, 18, 5, -2)
    _draw_obsidian_spire(s2, CX + 30, CY, 16, 5, 2)
    draw_nest_ring(s2, CX, CY + 4, 30, 14, ember_lvl=2)
    draw_dragon_egg(s2, CX - 12, CY + 3, 7, 10, EGG_AMBER)
    draw_dragon_egg(s2, CX + 13, CY + 4, 6, 9, EGG_OBS)
    draw_dragon_egg(s2, CX, CY + 5, 9, 13, EGG_RUBY)

    # S3: 裂壳破光
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_obsidian_spire(s3, CX - 34, CY - 4, 28, 7, -4)
    _draw_obsidian_spire(s3, CX - 18, CY - 12, 24, 6, -2)
    _draw_obsidian_spire(s3, CX + 28, CY - 8, 26, 6, 3)
    draw_nest_ring(s3, CX, CY + 4, 35, 16, ember_lvl=3)
    draw_dragon_egg(s3, CX - 15, CY + 3, 7, 10, EGG_AMBER)
    draw_dragon_egg(s3, CX + 16, CY + 4, 7, 10, EGG_OBS)
    draw_dragon_egg(s3, CX, CY + 6, 11, 15, EGG_RUBY, cracked=True)

    # S4: 幼龙破壳喷火
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 黑曜石龙角尖岩分列巢穴左右外侧（给中央展翼幼龙与龙息留出绝对干净的剪影背景！）
    _draw_obsidian_spire(s4, CX - 48, CY + 2, 32, 7, -5)
    _draw_obsidian_spire(s4, CX - 38, CY - 8, 22, 6, -3)
    _draw_obsidian_spire(s4, CX + 40, CY - 6, 30, 7, 4)
    _draw_obsidian_spire(s4, CX + 49, CY + 6, 20, 6, 5)
    draw_nest_ring(s4, CX, CY + 6, 40, 18, ember_lvl=4)
    # 两侧未孵化的发光龙蛋
    draw_dragon_egg(s4, CX - 20, CY + 7, 7, 10, EGG_AMBER)
    draw_dragon_egg(s4, CX + 22, CY + 8, 7, 10, EGG_OBS)
    # 中央破开的大龙蛋残壳 + 破壳展翼喷火幼龙！
    draw_dragon_egg(s4, CX + 2, CY + 9, 12, 14, EGG_RUBY, shattered=True)
    draw_baby_dragon(s4, CX + 2, CY + 2)
    draw_sparkle(s4, CX - 36, CY - 22, PAL["snow"], PAL["gold_h"])

    base = "/assets/landmarks/lava/dragon-egg-hatchery"
    return save_landmark(
        pub / "lava/dragon-egg-hatchery",
        [s1, s2, s3, s4],
        {
            "id": "dragon-egg-hatchery",
            "name": "龙蛋孵化巢",
            "subtitle": "黑曜石巢穴 → 发光龙蛋 → 裂壳破光 → 幼龙破壳喷火",
            "theme": "lava",
            "medium": "lava",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.35,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "黑曜石巢穴", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "发光龙蛋", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 0, "dy": -4, "color": "#ff9838"}]},
                {"stage": 3, "label": "裂壳破光", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 0, "dy": -8, "color": "#ffe278"}]},
                {
                    "stage": 4,
                    "label": "幼龙破壳喷火",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -22, "dy": -20, "color": "#ffdf78"},
                        {"dx": 2, "dy": -4, "color": "#ff8828"},
                    ],
                    "animFx": [
                        {"type": "lava_bubbles", "dx": 0, "dy": 14, "rx": 40, "ry": 13, "count": 8},
                        {"type": "fireflies", "dx": -6, "dy": -18, "rx": 44, "ry": 24, "count": 14, "color": "#ff9e38"},
                        {"type": "chimney_smoke", "dx": -28, "dy": -24, "seed": 501},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 2. LAVA: 达洛尔硫磺彩泉 (dallol-sulfur-springs)
# =============================================================================
def craft_dallol_sulfur_springs(pub: Path) -> dict:
    """岩浆：达洛尔硫磺彩泉：硫磺黄斑 → 硫磺小丘 → 彩泉梯池 → 彩色盐柱群"""
    W, H = 172, 136
    CX, CY = 86, 90

    SUL_D = (176, 144, 22, 255)
    SUL_M = (224, 196, 36, 255)
    SUL_L = (248, 228, 68, 255)
    SUL_H = (255, 248, 156, 255)

    LIME_D = (84, 152, 34, 255)
    LIME_M = (132, 202, 48, 255)
    LIME_L = (186, 238, 72, 255)
    LIME_H = (228, 252, 144, 255)

    TEAL_D = (30, 122, 120, 255)
    TEAL_M = (48, 174, 164, 255)
    TEAL_L = (88, 218, 202, 255)
    TEAL_H = (172, 248, 238, 255)

    OCH_D = (138, 72, 28, 255)
    OCH_M = (192, 114, 42, 255)
    OCH_L = (228, 162, 72, 255)
    SALT_M = (224, 216, 194, 255)
    SALT_W = (248, 244, 228, 255)

    def draw_basalt_crust(img: Image.Image, cx: int, cy: int, rx: int, ry: int, seed: int) -> None:
        """锯齿羽化玄武岩表层底床（贴合熔岩原生底色，无厚饼干壁）"""
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                jag = (hash2(dx // 2, dy // 2, seed) - 0.5) * 0.24
                if d + jag <= 0.96:
                    if d > 0.78 and hash2(dx, dy, seed + 5) < 0.45:
                        continue
                    c = BASALT_M if (dx < 0 and dy < 0 and hash2(dx, dy, seed + 2) > 0.5) else (BASALT_D if d < 0.72 else BASALT_XD)
                    put(img, cx + dx, cy + dy, c)

    def draw_terraced_pool(
        img: Image.Image,
        cx: int,
        cy: int,
        rx: int,
        ry: int,
        rim_pal: tuple[RGBA, RGBA, RGBA],
        water_pal: tuple[RGBA, RGBA, RGBA, RGBA],
        step_h: int = 4,
    ) -> None:
        """达洛尔阶梯盐壳彩泉池（外围白/黄盐壳裙边 + 内凹鲜艳酸液泉水）"""
        # 阶梯盐壳侧壁
        for dz in range(step_h, 0, -1):
            for dx in range(-rx - 2, rx + 3):
                nx = dx / max(1, rx + 2)
                if abs(nx) <= 1.0:
                    arc_y = int(round(math.sqrt(max(0.0, 1.0 - nx * nx)) * (ry + 1)))
                    c = rim_pal[0] if dx > 2 else (rim_pal[1] if dz % 2 == 0 else rim_pal[2])
                    put(img, cx + dx, cy + arc_y + dz, c)
        # 顶面盐壳环与彩泉水面
        for dy in range(-ry - 2, ry + 3):
            for dx in range(-rx - 2, rx + 3):
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                scallop = (hash2(dx // 2, dy // 2, cx + cy) - 0.5) * 0.12
                if d + scallop <= 1.14:
                    if d + scallop > 0.84:
                        c = rim_pal[2] if (dx + dy) < 0 else (rim_pal[1] if dy < 2 else rim_pal[0])
                    elif d > 0.68:
                        c = water_pal[0]
                    elif dx < 0 and dy < 0 and (dx + dy) % 3 == 0:
                        c = water_pal[3]
                    elif (dx * 3 + dy * 5) % 7 == 0:
                        c = water_pal[1]
                    else:
                        c = water_pal[2]
                    put(img, cx + dx, cy + dy, c)

    def draw_salt_chimney(
        img: Image.Image,
        cx: int,
        by: int,
        h: int,
        base_r: int,
        pal4: tuple[RGBA, RGBA, RGBA, RGBA],
        vent_c: RGBA,
    ) -> None:
        """达洛尔热液彩色盐柱/硫磺烟囱（带层状盐结晶环与冒烟酸性喷口）"""
        for dz in range(h):
            t = dz / max(1, h - 1)
            # 顶部微收或微扩成蘑菇盐帽
            flare = 1.18 if t > 0.84 else (1.0 - t * 0.48)
            hw = max(2, int(round(base_r * flare)))
            band = (dz % 4 == 0)
            for dx in range(-hw, hw + 1):
                nx = dx / max(1, hw)
                if band and nx < 0.2:
                    c = pal4[3]
                elif nx < -0.35:
                    c = pal4[3]
                elif nx < 0.15:
                    c = pal4[2]
                elif nx < 0.65:
                    c = pal4[1]
                else:
                    c = pal4[0]
                put(img, cx + dx, by - dz, c)
        # 顶面酸性小火山口
        _ellipse(img, cx, by - h, max(2, base_r * 0.65), max(1, base_r * 0.3), lambda x, y, nx, ny: vent_c if (nx * nx + ny * ny) < 0.55 else pal4[3])

    # S1: 硫磺黄斑
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_basalt_crust(s1, CX, CY + 4, 28, 12, 61)
    draw_terraced_pool(s1, CX - 4, CY + 3, 13, 6, (OCH_M, SUL_M, SALT_W), (SUL_D, SUL_M, SUL_L, SUL_H), step_h=2)
    draw_terraced_pool(s1, CX + 14, CY + 7, 7, 3, (SUL_D, SUL_L, SALT_W), (LIME_D, LIME_M, LIME_L, LIME_H), step_h=1)

    # S2: 硫磺小丘
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_basalt_crust(s2, CX, CY + 6, 40, 17, 62)
    draw_terraced_pool(s2, CX + 8, CY + 8, 18, 8, (SUL_D, SALT_M, SALT_W), (LIME_D, LIME_M, LIME_L, LIME_H), step_h=3)
    draw_terraced_pool(s2, CX - 14, CY + 4, 14, 6, (OCH_M, SUL_M, SUL_H), (SUL_D, SUL_M, SUL_L, SUL_H), step_h=3)
    draw_salt_chimney(s2, CX - 22, CY - 2, 16, 6, (OCH_D, OCH_M, SUL_M, SALT_W), SUL_H)
    draw_salt_chimney(s2, CX + 22, CY + 1, 12, 5, (SUL_D, SUL_M, SUL_L, SALT_W), LIME_H)

    # S3: 彩泉梯池
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_basalt_crust(s3, CX, CY + 8, 52, 22, 63)
    # 三层错落彩泉（绿松石蓝 + 荧光酸绿 + 亮硫磺黄）
    draw_terraced_pool(s3, CX - 18, CY - 4, 18, 8, (OCH_M, SUL_L, SALT_W), (TEAL_D, TEAL_M, TEAL_L, TEAL_H), step_h=4)
    draw_terraced_pool(s3, CX + 14, CY + 2, 21, 9, (SUL_D, SALT_M, SALT_W), (LIME_D, LIME_M, LIME_L, LIME_H), step_h=4)
    draw_terraced_pool(s3, CX - 4, CY + 14, 19, 8, (OCH_D, OCH_L, SALT_W), (SUL_D, SUL_M, SUL_L, SUL_H), step_h=3)
    draw_salt_chimney(s3, CX - 34, CY - 6, 22, 7, (OCH_D, OCH_M, OCH_L, SALT_W), SUL_H)
    draw_salt_chimney(s3, CX + 28, CY - 10, 18, 6, (TEAL_D, SALT_M, SALT_W, TEAL_H), TEAL_H)
    draw_salt_chimney(s3, CX + 36, CY + 6, 13, 5, (SUL_D, SUL_M, SUL_L, SUL_H), LIME_H)

    # S4: 彩色盐柱群
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_basalt_crust(s4, CX, CY + 10, 66, 27, 64)
    # 4 座高低错落的多色梯田彩泉（绿松石 + 酸绿 + 硫黄 + 琥珀盐池）
    draw_terraced_pool(s4, CX - 24, CY - 8, 22, 9, (OCH_M, SUL_L, SALT_W), (TEAL_D, TEAL_M, TEAL_L, TEAL_H), step_h=5)
    draw_terraced_pool(s4, CX + 20, CY - 4, 22, 9, (SUL_D, SALT_M, SALT_W), (LIME_D, LIME_M, LIME_L, LIME_H), step_h=5)
    draw_terraced_pool(s4, CX - 10, CY + 12, 24, 10, (OCH_D, OCH_L, SALT_W), (SUL_D, SUL_M, SUL_L, SUL_H), step_h=4)
    draw_terraced_pool(s4, CX + 26, CY + 14, 17, 7, (OCH_M, SALT_M, SALT_W), (TEAL_D, TEAL_M, TEAL_L, TEAL_H), step_h=3)
    # 6 座标志性达洛尔彩色盐晶/硫磺烟囱群（高耸错落，色彩斑斓）
    draw_salt_chimney(s4, CX - 42, CY - 4, 34, 9, (OCH_D, OCH_M, OCH_L, SALT_W), SUL_H)
    draw_salt_chimney(s4, CX - 26, CY - 16, 40, 8, (SUL_D, SUL_M, SUL_L, SALT_W), LIME_H)
    draw_salt_chimney(s4, CX + 2, CY - 18, 32, 7, (TEAL_D, SALT_M, SALT_W, TEAL_H), TEAL_H)
    draw_salt_chimney(s4, CX + 34, CY - 12, 28, 7, (OCH_D, OCH_M, SUL_L, SALT_W), SUL_H)
    draw_salt_chimney(s4, CX + 48, CY + 4, 20, 6, (SUL_D, SUL_M, SUL_L, SUL_H), LIME_H)
    draw_salt_chimney(s4, CX - 46, CY + 12, 16, 5, (OCH_D, SALT_M, SALT_W, SUL_H), SUL_H)
    # 矿脉发光晶点与盐壳高光
    for sx, sy, col in ((-34, -22, SUL_H), (-12, 10, LIME_H), (18, -6, TEAL_H), (34, -18, SUL_H)):
        draw_sparkle(s4, CX + sx, CY + sy, SALT_W, col)

    base = "/assets/landmarks/lava/dallol-sulfur-springs"
    return save_landmark(
        pub / "lava/dallol-sulfur-springs",
        [s1, s2, s3, s4],
        {
            "id": "dallol-sulfur-springs",
            "name": "达洛尔硫磺彩泉",
            "subtitle": "硫磺黄斑 → 硫磺小丘 → 彩泉梯池 → 彩色盐柱群",
            "theme": "lava",
            "medium": "lava",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.37,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "硫磺黄斑", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "硫磺小丘", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 8, "dy": 6, "color": "#ccf25c"}]},
                {"stage": 3, "label": "彩泉梯池", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -18, "dy": -4, "color": "#6ce6d6"}, {"dx": 14, "dy": 2, "color": "#ccf25c"}]},
                {
                    "stage": 4,
                    "label": "彩色盐柱群",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -24, "dy": -10, "color": "#6ce6d6"},
                        {"dx": 20, "dy": -4, "color": "#ccf25c"},
                        {"dx": -10, "dy": 12, "color": "#fff068"},
                    ],
                    "animFx": [
                        {"type": "lava_bubbles", "dx": -4, "dy": 6, "rx": 46, "ry": 16, "count": 10},
                        {"type": "chimney_smoke", "dx": -26, "dy": -36, "seed": 502},
                        {"type": "fireflies", "dx": 4, "dy": -14, "rx": 52, "ry": 22, "count": 14, "color": "#e8f664"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. LAVA: 玄武岩巨人堤道 (basalt-giants-causeway)
# =============================================================================
def craft_basalt_giants_causeway(pub: Path) -> dict:
    """岩浆：玄武岩巨人堤道：六棱石面 → 石柱初升 → 阶梯柱阵 → 熔岩穿缝堤道"""
    W, H = 176, 136
    CX, CY = 88, 92

    def draw_hex_column(
        img: Image.Image,
        cx: int,
        by: int,
        rx: int,
        ry: int,
        h: int,
        ember_base: bool = False,
        lava_top: bool = False,
        seed: int = 1,
    ) -> None:
        """
        严格等距立体六棱柱（Giant's Causeway 玄武岩柱）：
        - 顶面扁平六边形（左上受光高光棱边）
        - 前左 / 前中 / 前右 3 个清晰立面，带垂直柱脊与水平冷却横纹
        """
        # 六边形顶面半宽映射：dy in [-ry, ry]
        def hex_half_w(dy: int) -> int:
            ay = abs(dy) / max(1, ry)
            if ay <= 0.45:
                return rx
            return max(0, int(round(rx * (1.0 - (ay - 0.45) / 0.55))))

        # 3 个可见竖直立面（从底部往上画到顶面前缘）
        for dx in range(-rx, rx + 1):
            ax = abs(dx) / max(1, rx)
            # 前缘底部轮廓（六边形下缘）
            if ax <= 0.5:
                v_bot = ry
            else:
                v_bot = int(round(ry * (1.0 - (ax - 0.5) / 0.5 * 0.55)))
            for dz in range(h):
                py = by + v_bot - dz
                crack = (dz > 2 and (dz + seed * 3) % 9 == 0)
                if ember_base and dz <= 1:
                    c = PAL["lava_l"] if dz == 0 else PAL["lava_m"]
                elif dx < -rx * 0.45:
                    # 左侧受光面
                    c = BASALT_M if crack else (BASALT_H if dx == -rx + 1 else BASALT_L)
                elif dx <= rx * 0.45:
                    # 正前中面
                    c = BASALT_D if crack else (BASALT_L if dx == -int(rx * 0.45) else BASALT_M)
                else:
                    # 右侧背光暗面
                    c = BASALT_XD if (crack or dx == rx) else BASALT_D
                put(img, cx + dx, py, c)

        # 顶面六边形
        ty = by - h
        for dy in range(-ry, ry + 1):
            hw = hex_half_w(dy)
            for dx in range(-hw, hw + 1):
                is_rim = (abs(dx) >= hw - 1 or abs(dy) == ry)
                if lava_top and not is_rim and (dx * dx + dy * dy * 3) < (rx * rx * 0.55):
                    c = PAL["lava_h"] if (dx < 0 and dy <= 0) else PAL["lava_l"]
                elif is_rim and (dx <= 0 or dy < 0):
                    c = BASALT_H
                elif is_rim:
                    c = BASALT_D
                else:
                    n = hash2(dx, dy, seed + 7)
                    c = BASALT_L if (dx < 0 and n > 0.3) else (BASALT_M if n > 0.2 else BASALT_D)
                put(img, cx + dx, ty + dy, c)

    def draw_lava_cascade_stepped(img: Image.Image, steps: list[tuple[int, int, int, int]]) -> None:
        """沿玄武岩柱缝隙阶梯式垂落并铺展的炽热熔岩瀑流（每段为 (x0, y0, x1, y1)）"""
        for x0, y0, x1, y1 in steps:
            draw_thick_seg(img, x0, y0, x1, y1, 2.6, 2.3, (PAL["lava_d"], PAL["lava_m"], PAL["lava_l"], PAL["lava_h"]))
            # 拐角溅起的炽金熔岩液滴
            put(img, x1, y1, PAL["lava_h"])
            put(img, x1 - 1, y1, PAL["snow"])

    # 六棱柱网格布局生成器（按 y 从后到前画家算法排序！）
    # (gx, gy, h, ember_base, lava_top)
    def render_columns(img: Image.Image, cols: list[tuple[int, int, int, bool, bool]], rx: int = 8, ry: int = 5) -> None:
        # 先计算屏幕坐标并按 y 排序，确保遮挡 100% 正确
        items = []
        for idx, (ox, oy, h, eb, lt) in enumerate(cols):
            items.append((CY + oy, CX + ox, h, eb, lt, idx + 1))
        items.sort(key=lambda t: t[0])
        for by, cx, h, eb, lt, sd in items:
            draw_hex_column(img, cx, by, rx, ry, h, ember_base=eb, lava_top=lt, seed=sd)

    # S1: 六棱石面
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    s1_cols = [
        (-16, -2, 6, True, False),
        (0, -6, 7, True, False),
        (16, -2, 5, True, False),
        (-8, 5, 5, True, False),
        (8, 5, 6, True, False),
        (0, 12, 4, True, False),
    ]
    render_columns(s1, s1_cols, rx=8, ry=5)

    # S2: 石柱初升
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    s2_cols = [
        (-28, -8, 24, False, False),
        (-14, -12, 28, False, False),
        (0, -14, 20, False, False),
        (-20, 0, 16, True, False),
        (-6, -2, 22, False, False),
        (8, -4, 15, True, False),
        (22, -2, 11, True, False),
        (-12, 8, 10, True, False),
        (2, 8, 12, True, False),
        (16, 8, 7, True, False),
        (8, 15, 5, True, False),
    ]
    render_columns(s2, s2_cols, rx=8, ry=5)

    # S3: 阶梯柱阵
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    s3_cols = [
        (-42, -10, 44, False, False),
        (-28, -16, 50, False, False),
        (-14, -20, 42, False, False),
        (0, -18, 34, False, False),
        (14, -14, 24, False, False),
        (-34, -2, 34, False, False),
        (-20, -6, 38, False, False),
        (-6, -8, 30, False, False),
        (8, -6, 22, False, False),
        (22, -4, 16, True, False),
        (36, 0, 10, True, False),
        (-26, 8, 20, True, False),
        (-12, 6, 24, True, False),
        (2, 6, 16, True, False),
        (16, 8, 12, True, False),
        (30, 10, 7, True, False),
        (-4, 15, 10, True, False),
        (10, 16, 8, True, False),
    ]
    render_columns(s3, s3_cols, rx=8, ry=5)

    # S4: 熔岩穿缝堤道（壮观阶梯六棱柱崖 + 炽热熔岩瀑布穿缝直泻汇入前右岩浆池！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 右前底部炽热熔岩汇聚池
    _ellipse(
        s4,
        CX + 26,
        CY + 14,
        30,
        13,
        lambda x, y, nx, ny: PAL["lava_h"]
        if (nx * nx + ny * ny) < 0.35
        else (PAL["lava_l"] if (nx * nx + ny * ny) < 0.72 else PAL["lava_m"]),
    )
    # 后排高崖六棱柱（部分顶部蓄满发光熔岩）
    s4_back = [
        (-52, -8, 48, False, False),
        (-38, -14, 58, False, False),
        (-24, -18, 54, False, True),
        (-10, -20, 48, False, True),
        (4, -18, 42, False, False),
        (18, -14, 30, False, False),
        (32, -10, 20, True, False),
        (-44, 0, 38, False, False),
        (-30, -4, 44, False, False),
        (-16, -6, 36, False, True),
        (-2, -6, 28, False, True),
        (12, -4, 20, True, False),
        (26, -2, 13, True, False),
    ]
    render_columns(s4, s4_back, rx=8, ry=5)

    # 穿缝阶梯奔涌而下的两条炽金熔岩瀑流（贴合石柱垂直落差与平台拐折！）
    draw_lava_cascade_stepped(
        s4,
        [
            (CX - 22, CY - 70, CX - 16, CY - 62),
            (CX - 16, CY - 62, CX - 16, CY - 42),
            (CX - 16, CY - 42, CX - 6, CY - 34),
            (CX - 6, CY - 34, CX - 6, CY - 16),
            (CX - 6, CY - 16, CX + 6, CY - 8),
            (CX + 6, CY - 8, CX + 6, CY + 4),
            (CX + 6, CY + 4, CX + 18, CY + 12),
        ],
    )
    draw_lava_cascade_stepped(
        s4,
        [
            (CX - 8, CY - 64, CX - 2, CY - 56),
            (CX - 2, CY - 56, CX - 2, CY - 34),
            (CX - 2, CY - 34, CX + 10, CY - 26),
            (CX + 10, CY - 26, CX + 10, CY - 8),
            (CX + 10, CY - 8, CX + 24, CY + 8),
        ],
    )

    # 前排错落低柱与踏脚石（压住熔岩流两侧形成真正“穿缝”立体遮挡！）
    s4_front = [
        (-36, 10, 24, True, False),
        (-22, 8, 28, True, False),
        (-8, 10, 18, True, False),
        (44, 2, 14, True, False),
        (-14, 18, 12, True, False),
        (2, 18, 10, True, False),
        (40, 14, 7, True, False),
    ]
    render_columns(s4, s4_front, rx=8, ry=5)
    # 熔岩池高光火花
    draw_sparkle(s4, CX + 22, CY + 12, PAL["snow"], PAL["lava_h"])
    draw_sparkle(s4, CX + 4, CY - 14, PAL["snow"], PAL["gold_h"])

    base = "/assets/landmarks/lava/basalt-giants-causeway"
    return save_landmark(
        pub / "lava/basalt-giants-causeway",
        [s1, s2, s3, s4],
        {
            "id": "basalt-giants-causeway",
            "name": "玄武岩巨人堤道",
            "subtitle": "六棱石面 → 石柱初升 → 阶梯柱阵 → 熔岩穿缝堤道",
            "theme": "lava",
            "medium": "lava",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.37,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "六棱石面", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "石柱初升", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "阶梯柱阵", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 14, "dy": 6, "color": "#ff8828"}]},
                {
                    "stage": 4,
                    "label": "熔岩穿缝堤道",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -10, "dy": -34, "color": "#ffdf78"},
                        {"dx": 22, "dy": 12, "color": "#ff9e38"},
                    ],
                    "animFx": [
                        {"type": "lava_cascade", "dx": 4, "dy": -24, "height": 34, "width": 6},
                        {"type": "lava_bubbles", "dx": 24, "dy": 14, "rx": 24, "ry": 10, "count": 8},
                        {"type": "fireflies", "dx": -4, "dy": -20, "rx": 52, "ry": 26, "count": 14, "color": "#ffaa38"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 4. LAVA: 熔岩矿车轨道矿坑 (lava-minecart-foundry)
# =============================================================================
def craft_lava_minecart_foundry(pub: Path) -> dict:
    """岩浆：熔岩矿车轨道矿坑：黑曜矿洞口 → 铁轨铺设 → 炽矿矿车 → 熔岩栈桥矿坑"""
    W, H = 168, 136
    CX, CY = 84, 92

    IRON_D = (52, 54, 62, 255)
    IRON_M = (88, 92, 104, 255)
    IRON_L = (138, 144, 158, 255)
    IRON_H = (196, 202, 214, 255)

    def draw_mine_portal(img: Image.Image, cx: int, by: int, scale: float = 1.0) -> None:
        """锯齿层叠火山岩山体 + 厚重原木门框矿洞口 + 发光矿道深处"""
        rx = int(round(20 * scale))
        ry = int(round(10 * scale))
        h = int(round(22 * scale))
        # 有机阶梯火山岩山体（后高前低、两侧自然岩肩，拒绝死板单方块！）
        draw_iso_box(img, cx - int(round(4 * scale)), by - int(round(2 * scale)), int(round(15 * scale)), int(round(8 * scale)), int(round(27 * scale)), OBS_TOP, OBS_L, OBS_R, BASALT_XD, 70)
        draw_iso_box(img, cx, by, rx, ry, h, OBS_TOP, OBS_L, OBS_R, BASALT_XD, 71)
        draw_iso_box(img, cx - int(round(14 * scale)), by + int(round(3 * scale)), int(round(9 * scale)), int(round(5 * scale)), int(round(12 * scale)), OBS_TOP, OBS_L, OBS_R, BASALT_XD, 72)
        # 岩顶错落嶙峋尖岩峰
        for ox, oy, sh, sw in ((-12, -26, 13, 6), (-3, -28, 16, 7), (7, -23, 11, 5), (-16, -13, 9, 4)):
            _draw_obsidian_spire(img, cx + int(round(ox * scale)), by + int(round(oy * scale)) + 4, int(round(sh * scale)), max(3, int(round(sw * scale))))

        # 朝向右前方的矿洞口（等距右立面开洞）
        px = cx + int(round(7 * scale))
        py = by + int(round(3 * scale))
        pw = int(round(10 * scale))
        ph = int(round(13 * scale))
        # 深邃矿洞内黑影 + 远处微弱炽金矿脉光
        for dz in range(ph):
            for dx in range(-pw // 2, pw // 2 + 1):
                sx = px + dx
                sy = py - dz - dx // 2
                if dz < ph - 2 and abs(dx) < pw // 2:
                    c = PAL["lava_h"] if (dz == 3 and dx == 0) else (PAL["lava_m"] if (dz in (2, 3, 4) and abs(dx) <= 1) else (18, 14, 22, 255))
                    put(img, sx, sy, c)
        # 粗壮木框立柱与顶梁
        for side in (-pw // 2, pw // 2):
            for dz in range(ph + 1):
                put(img, px + side, py - dz - side // 2, PAL["wood_l"] if side < 0 else PAL["wood_m"])
                put(img, px + side + 1, py - dz - side // 2, PAL["wood_d"])
        draw_line(img, px - pw // 2 - 1, py - ph + pw // 4, px + pw // 2 + 1, py - ph - pw // 4, PAL["wood_h"])
        draw_line(img, px - pw // 2 - 1, py - ph + pw // 4 + 1, px + pw // 2 + 1, py - ph - pw // 4 + 1, PAL["wood_d"])
        # 洞口顶梁挂灯
        put(img, px, py - ph + 2, PAL["gold_h"])
        put(img, px, py - ph + 3, PAL["snow"])

    def draw_iso_rail(img: Image.Image, x0: int, y0: int, steps: int) -> None:
        """严格 2:1 等距铁轨（向右下 +2, +1 延伸，带深木枕木与双钢轨）"""
        for i in range(steps):
            cx = x0 + i * 2
            cy = y0 + i
            # 每隔 3 步画一根垂直于轨道的木枕木（方向 +2, -1）
            if i % 3 == 0:
                draw_line(img, cx - 5, cy + 2, cx + 5, cy - 2, PAL["wood_m"])
                draw_line(img, cx - 5, cy + 3, cx + 5, cy - 1, PAL["wood_d"])
        # 双条金属铁轨
        draw_line(img, x0 - 3, y0 + 1, x0 + (steps - 1) * 2 - 3, y0 + (steps - 1) + 1, IRON_H)
        draw_line(img, x0 - 3, y0 + 2, x0 + (steps - 1) * 2 - 3, y0 + (steps - 1) + 2, IRON_D)
        draw_line(img, x0 + 3, y0 - 1, x0 + (steps - 1) * 2 + 3, y0 + (steps - 1) - 1, IRON_L)
        draw_line(img, x0 + 3, y0, x0 + (steps - 1) * 2 + 3, y0 + (steps - 1), IRON_D)

    def draw_minecart(img: Image.Image, cx: int, by: int, glowing_ore: bool = True) -> None:
        """3/4 等距钢铁矿车 + 满载发光熔岩金矿晶簇"""
        # 车底铁轮
        for wx, wy in ((-5, 1), (1, 4), (5, 0)):
            put(img, cx + wx, by + wy, IRON_D)
            put(img, cx + wx + 1, by + wy, IRON_L)
        # 铆钉钢车斗
        draw_iso_box(img, cx, by, 7, 4, 6, (IRON_M, IRON_D), (IRON_L, IRON_M), (IRON_M, IRON_D), IRON_D, 77)
        # 满载炽金熔岩矿晶
        if glowing_ore:
            for ox, oy, oh in ((-3, -6, 6), (0, -7, 8), (3, -6, 5), (-1, -5, 5)):
                draw_crystal(img, cx + ox, by + oy, oh, 2, (PAL["lava_d"], PAL["lava_m"], PAL["lava_l"], PAL["gold_h"]))

    def draw_lantern_post(img: Image.Image, bx: int, by: int, h: int = 15) -> None:
        for dz in range(h):
            put(img, bx, by - dz, PAL["wood_m"])
            put(img, bx + 1, by - dz, PAL["wood_d"])
        for dx in range(1, 5):
            put(img, bx + dx, by - h + 1, PAL["wood_h"])
        put(img, bx + 4, by - h + 2, IRON_D)
        put(img, bx + 4, by - h + 3, PAL["gold_h"])
        put(img, bx + 4, by - h + 4, PAL["snow"])

    def draw_trestle_bridge(img: Image.Image, x0: int, y0: int, steps: int) -> None:
        """跨越熔岩裂谷的石墩木栈桥"""
        # 石砌桥墩（两座稳固桥墩扎根于裂谷两侧）
        for p_idx in (4, 14):
            px = x0 + p_idx * 2
            py = y0 + p_idx + 2
            draw_iso_box(img, px, py + 12, 5, 3, 12, STONE_TOP, STONE_L, STONE_R, BASALT_XD, 80 + p_idx)
        # 栈桥厚木甲板（比铁轨稍宽）
        for i in range(steps):
            cx = x0 + i * 2
            cy = y0 + i
            draw_line(img, cx - 6, cy + 3, cx + 6, cy - 3, PAL["wood_l"])
            draw_line(img, cx - 6, cy + 4, cx + 6, cy - 2, PAL["wood_d"])
        draw_iso_rail(img, x0, y0, steps)

    def draw_forge_chimney(img: Image.Image, cx: int, by: int) -> None:
        """右侧石砌熔炉烟囱"""
        draw_iso_box(img, cx, by, 10, 5, 13, STONE_TOP, STONE_L, STONE_R, BASALT_XD, 88)
        # 炉口炽红火光
        for dz in range(4):
            for dx in range(-2, 3):
                put(img, cx - 4 + dx, by - 2 - dz, PAL["lava_h"] if dz < 2 else PAL["lava_l"])
        # 向上收窄的烟囱筒（压入炉顶 3px 零缝隙）
        draw_iso_box(img, cx + 1, by - 11, 5, 3, 18, STONE_TOP, STONE_L, STONE_R, BASALT_XD, 89)
        # 烟囱铁箍
        draw_line(img, cx - 4, by - 25, cx + 6, by - 25, IRON_M)

    def draw_crane_hoist(img: Image.Image, cx: int, by: int) -> None:
        """木制矿井吊臂与吊起的炽矿铁桶"""
        draw_thick_seg(img, cx, by, cx, by - 24, 1.5, 1.2, (PAL["wood_d"], PAL["wood_m"], PAL["wood_l"], PAL["wood_h"]))
        draw_thick_seg(img, cx, by - 22, cx - 12, by - 26, 1.3, 1.0, (PAL["wood_d"], PAL["wood_m"], PAL["wood_l"], PAL["wood_h"]))
        draw_line(img, cx, by - 14, cx - 7, by - 23, PAL["wood_d"])
        # 吊绳与炽矿桶
        draw_line(img, cx - 11, by - 25, cx - 11, by - 13, IRON_L)
        draw_iso_box(img, cx - 11, by - 10, 4, 2, 4, (PAL["lava_h"], PAL["lava_l"]), (IRON_L, IRON_M), (IRON_M, IRON_D), IRON_D, 92)

    # S1: 黑曜矿洞口
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s1, CX - 6, CY + 4, 24, 11, BASALT_XD)
    draw_mine_portal(s1, CX - 8, CY + 2, 0.92)
    draw_iso_box(s1, CX + 16, CY + 8, 4, 2, 4, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 72)

    # S2: 铁轨铺设
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s2, CX, CY + 6, 36, 15, BASALT_XD)
    draw_mine_portal(s2, CX - 18, CY - 2, 1.0)
    draw_iso_rail(s2, CX - 4, CY + 2, 22)
    draw_iso_box(s2, CX + 2, CY + 14, 5, 3, 5, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 73)
    draw_lantern_post(s2, CX + 20, CY + 6, 13)

    # S3: 炽矿矿车
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s3, CX, CY + 8, 46, 18, BASALT_XD)
    draw_mine_portal(s3, CX - 24, CY - 6, 1.1)
    draw_iso_rail(s3, CX - 8, CY - 1, 28)
    draw_minecart(s3, CX + 12, CY + 8, glowing_ore=True)
    draw_lantern_post(s3, CX + 26, CY + 4, 15)
    draw_iso_box(s3, CX - 16, CY + 14, 5, 3, 5, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 74)
    draw_crystal(s3, CX - 26, CY + 14, 7, 3, (PAL["lava_d"], PAL["lava_m"], PAL["lava_l"], PAL["gold_h"]))

    # S4: 熔岩栈桥矿坑
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s4, CX, CY + 10, 58, 23, BASALT_XD)
    # 贯穿矿坑底部的炽热熔岩裂谷！
    for i in range(-28, 36):
        rx_c = CX + i
        ry_c = CY + 16 - i // 3
        for dy in range(-5, 6):
            c = PAL["lava_h"] if abs(dy) <= 1 else (PAL["lava_l"] if abs(dy) <= 3 else PAL["lava_m"])
            put(s4, rx_c, ry_c + dy, c)
    # 后左：宏伟加固黑曜矿洞
    draw_mine_portal(s4, CX - 34, CY - 10, 1.2)
    # 跨越熔岩裂谷的石墩栈桥与 2:1 铁轨
    draw_trestle_bridge(s4, CX - 14, CY - 4, 26)
    # 两辆满载炽金矿石的矿车（一辆正在栈桥上驶出，一辆抵达前右卸矿台）
    draw_minecart(s4, CX - 2, CY + 1, glowing_ore=True)
    draw_minecart(s4, CX + 22, CY + 13, glowing_ore=True)
    # 右侧熔炉烟囱 + 吊臂起重机 + 矿灯与火盆
    draw_forge_chimney(s4, CX + 34, CY - 2)
    draw_crane_hoist(s4, CX + 14, CY - 8)
    draw_lantern_post(s4, CX - 24, CY + 16, 15)
    draw_brazier(s4, CX + 44, CY + 12, lit=True)

    base = "/assets/landmarks/lava/lava-minecart-foundry"
    return save_landmark(
        pub / "lava/lava-minecart-foundry",
        [s1, s2, s3, s4],
        {
            "id": "lava-minecart-foundry",
            "name": "熔岩矿车轨道矿坑",
            "subtitle": "黑曜矿洞口 → 铁轨铺设 → 炽矿矿车 → 熔岩栈桥矿坑",
            "theme": "lava",
            "medium": "lava",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "黑曜矿洞口", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "铁轨铺设", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 24, "dy": -4, "color": "#ffe28a"}]},
                {"stage": 3, "label": "炽矿矿车", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 12, "dy": 2, "color": "#ffbc48"}, {"dx": 30, "dy": -8, "color": "#ffe28a"}]},
                {
                    "stage": 4,
                    "label": "熔岩栈桥矿坑",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -2, "dy": -5, "color": "#ffdf78"},
                        {"dx": 22, "dy": 7, "color": "#ffdf78"},
                        {"dx": 30, "dy": -6, "color": "#ff8828"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 35, "dy": -34, "seed": 504},
                        {"type": "lava_bubbles", "dx": 2, "dy": 14, "rx": 34, "ry": 11, "count": 9},
                        {"type": "fireflies", "dx": 0, "dy": -14, "rx": 48, "ry": 24, "count": 12, "color": "#ffbc48"},
                    ],
                },
            ],
        },
    )


def build_pack_batch5_lava(pub: Path) -> list[dict]:
    return [
        craft_dragon_egg_hatchery(pub),
        craft_dallol_sulfur_springs(pub),
        craft_basalt_giants_causeway(pub),
        craft_lava_minecart_foundry(pub),
    ]
