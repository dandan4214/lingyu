"""
灵屿 · 全 8 大地貌可复用像素奇观引擎（Landmark Pixel Crafting Engine）
将沙漠样板验证通过的美术规范彻底固化为可复用框架：
1. 8 大地貌母调色板严格对齐 apps/web/src/renderer/palettes.ts（无死黑硬边、与原图层色温高度融合）；
2. 统一 2:1 等距底面菱形中心锚点 (CX, CY) 与去死板底座原则（groundShadow: 'soft' | 'diamond' | 'none'）；
3. 丰富可复用的等距像素原语（有机岩台、错缝砖石、青瓷/冰晶/朱红屋顶、拱门、垂柳/竹林/松树/蘑菇/仙人掌、水池、灯笼、炊烟/星轨/热气球/飘云 animFx）；
4. 内置逐地貌审图总览表生成器（render_biome_sheet），确保每做完一个地貌都能铺在真实地皮主色上肉眼审查。
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from PIL import Image

RGBA = tuple[int, int, int, int]

# 8 大地貌真实底色（用于审图总览图背景，直接取自 MEDIUM_REGISTRY[m].top[0]）
BIOME_BG: dict[str, RGBA] = {
    "sand": (222, 184, 120, 255),
    "land": (111, 160, 78, 255),
    "coast": (216, 196, 147, 255),
    "water": (77, 155, 184, 255),
    "lava": (44, 37, 43, 255),
    "swamp": (75, 94, 76, 255),
    "ice": (183, 220, 232, 255),
    "starlight": (44, 54, 99, 255),
}

# 通用无黑边色板库（覆盖 8 大地貌的石材、木构、植被、水冰、熔岩、荧光、星辉）
PAL = {
    # 沙漠暖金沙
    "shad_d": (98, 70, 40, 255),
    "shad": (122, 90, 50, 255),
    "sand_d": (148, 111, 63, 255),
    "sand_m": (176, 136, 78, 255),
    "sand_l": (204, 162, 98, 255),
    "sand_h": (224, 186, 124, 255),
    "sand_p": (242, 214, 162, 255),
    # 砂岩/红岩/木质
    "rock_d": (118, 78, 48, 255),
    "rock_m": (152, 102, 64, 255),
    "rock_l": (184, 128, 82, 255),
    "rock_h": (210, 158, 108, 255),
    "wood_d": (74, 44, 28, 255),
    "wood_m": (110, 68, 40, 255),
    "wood_l": (147, 98, 58, 255),
    "wood_h": (184, 133, 79, 255),
    # 黄金/暖灯/琥珀
    "gold_d": (168, 111, 20, 255),
    "gold_m": (212, 155, 34, 255),
    "gold_l": (239, 194, 71, 255),
    "gold_h": (255, 242, 172, 255),
    # 植被绿（陆地/竹林/棕榈/松林）
    "leaf_d": (42, 82, 46, 255),
    "leaf_m": (62, 114, 58, 255),
    "leaf_l": (92, 148, 68, 255),
    "leaf_h": (130, 184, 92, 255),
    "leaf_p": (176, 218, 132, 255),
    "pine_d": (28, 62, 50, 255),
    "pine_m": (44, 90, 72, 255),
    "pine_l": (68, 124, 98, 255),
    # 碧水/青瓷/冰晶
    "water_d": (48, 114, 142, 255),
    "water_m": (74, 150, 178, 255),
    "water_l": (104, 184, 210, 255),
    "water_h": (150, 212, 236, 255),
    "water_p": (212, 242, 252, 255),
    "ice_d": (78, 134, 168, 255),
    "ice_m": (118, 178, 212, 255),
    "ice_l": (168, 218, 240, 255),
    "ice_h": (220, 244, 254, 255),
    "snow": (246, 251, 255, 255),
    # 象牙白/灰石/黑曜石
    "ivory_d": (184, 174, 152, 255),
    "ivory_m": (216, 206, 184, 255),
    "ivory_h": (244, 238, 222, 255),
    "stone_d": (86, 90, 98, 255),
    "stone_m": (122, 126, 136, 255),
    "stone_l": (164, 168, 178, 255),
    "stone_h": (208, 212, 220, 255),
    "obs_d": (36, 30, 44, 255),
    "obs_m": (58, 48, 72, 255),
    "obs_l": (86, 72, 108, 255),
    "obs_h": (122, 104, 150, 255),
    # 朱红/樱粉/布幔
    "cloth_d": (146, 58, 44, 255),
    "cloth_m": (190, 84, 62, 255),
    "cloth_h": (226, 120, 90, 255),
    "sakura_d": (176, 94, 118, 255),
    "sakura_m": (218, 134, 158, 255),
    "sakura_h": (246, 192, 206, 255),
    "sakura_p": (255, 236, 242, 255),
    # 岩浆炽橙
    "lava_d": (140, 38, 24, 255),
    "lava_m": (212, 74, 30, 255),
    "lava_l": (246, 134, 44, 255),
    "lava_h": (255, 220, 118, 255),
    # 毒沼紫/荧光青/星海靛蓝
    "shroom_d": (78, 44, 110, 255),
    "shroom_m": (118, 66, 162, 255),
    "shroom_l": (164, 98, 214, 255),
    "shroom_h": (212, 152, 248, 255),
    "shroom_p": (244, 216, 255, 255),
    "neon_g": (132, 242, 168, 255),
    "tech_m": (116, 234, 255, 255),
    "tech_h": (222, 254, 255, 255),
    "star_d": (52, 68, 128, 255),
    "star_m": (84, 110, 194, 255),
    "star_l": (132, 162, 242, 255),
    "star_h": (190, 214, 255, 255),
    "star_p": (238, 246, 255, 255),
}


def hash2(x: int, y: int, seed: int = 1) -> float:
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def put(img: Image.Image, x: int, y: int, c: RGBA) -> None:
    w, h = img.size
    if 0 <= x < w and 0 <= y < h:
        img.putpixel((x, y), c)


def draw_line(img: Image.Image, x0: int, y0: int, x1: int, y1: int, c: RGBA) -> None:
    steps = max(1, int(math.hypot(x1 - x0, y1 - y0)))
    for i in range(steps + 1):
        u = i / steps
        put(img, int(round(x0 + (x1 - x0) * u)), int(round(y0 + (y1 - y0) * u)), c)


def draw_soft_root(img: Image.Image, cx: int, cy: int, rx: int, ry: int, col_in: RGBA, col_out: RGBA) -> None:
    for dy in range(-ry, ry + 1):
        for dx in range(-rx, rx + 1):
            d = math.hypot(dx / max(1, rx), dy / max(1, ry))
            if d <= 0.88 and hash2(dx, dy, cx + cy) > 0.56:
                put(img, cx + dx, cy + dy, col_in if d < 0.5 else col_out)


def draw_iso_box(
    img: Image.Image,
    cx: int,
    cy: int,
    rx: int,
    ry: int,
    h: int,
    top_p: tuple[RGBA, RGBA],
    left_p: tuple[RGBA, RGBA],
    right_p: tuple[RGBA, RGBA],
    mortar: RGBA,
    seed: int = 1,
) -> None:
    """通用 2:1 等距立体块（支持砖石/木构/黑曜石/冰晶/象牙白任意色板）"""
    for dx in range(-rx, rx + 1):
        v_bot = int(round(ry * (1 - abs(dx) / max(1, rx))))
        for h_i in range(h):
            py = cy + v_bot - h_i
            if dx < 0:
                joint = (h_i % 3 == 0) or ((dx + (h_i // 3) * 3) % 5 == 0)
                c = left_p[1] if joint else (left_p[0] if hash2(dx, h_i, seed) > 0.28 else left_p[1])
            elif dx > 0:
                joint = (h_i % 3 == 0) or ((dx + (h_i // 3) * 3) % 5 == 0)
                c = mortar if (joint and h_i % 3 == 0) else (right_p[0] if hash2(dx, h_i, seed + 3) > 0.35 else right_p[1])
            else:
                c = top_p[0] if h_i % 2 == 0 else left_p[0]
            put(img, cx + dx, py, c)
    ty = cy - h
    for dy in range(-ry, ry + 1):
        span = int(round(rx * (1 - abs(dy) / max(1, ry))))
        for dx in range(-span, span + 1):
            n = hash2(dx, dy, seed + 11)
            c = top_p[0] if (dx <= 0 and dy <= 0 and n > 0.25) else (top_p[1] if n > 0.35 else top_p[0])
            put(img, cx + dx, ty + dy, c)


def draw_dome(
    img: Image.Image,
    cx: int,
    by: int,
    rx: int,
    ry: int,
    pal4: tuple[RGBA, RGBA, RGBA, RGBA],
    rim: RGBA | None = None,
    finial: RGBA | None = None,
) -> None:
    """通用立体圆顶/玻璃穹顶/蘑菇伞盖（pal4 = dark, mid, light, hi），底部自带等距前弧裙边，彻底消除与建筑主体的缝隙！"""
    skirt = max(2, min(5, rx // 3))
    for dy in range(-ry, skirt + 1):
        for dx in range(-rx, rx + 1):
            if dy <= 0:
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                if d > 1.0:
                    continue
            else:
                # 底部等距弧形裙边向下包覆下层建筑顶面，彻底告别盖帽漂浮缝隙
                max_skirt = int(round(math.sqrt(max(0.0, 1.0 - (dx / max(1, rx)) ** 2)) * skirt))
                if dy > max_skirt:
                    continue
            rib = abs(dx) % max(2, rx // 3) == 0
            light = (-dx / max(1, rx)) * 0.55 + (-dy / max(1, ry)) * 0.5
            if light > 0.52:
                c = pal4[3] if not rib else pal4[2]
            elif light > 0.14:
                c = pal4[2] if not rib else pal4[1]
            elif light > -0.22:
                c = pal4[1]
            else:
                c = pal4[0]
            put(img, cx + dx, by + dy, c)
    if rim:
        for dx in range(-rx, rx + 1):
            arc = int(round(math.sqrt(max(0.0, 1.0 - (dx / max(1, rx)) ** 2)) * skirt))
            put(img, cx + dx, by + arc, rim)
    if finial:
        put(img, cx, by - ry - 1, finial)
        put(img, cx, by - ry - 2, PAL["gold_h"])


def draw_gable_roof(
    img: Image.Image,
    cx: int,
    by: int,
    rx: int,
    ry: int,
    h: int,
    c_l: RGBA,
    c_r: RGBA,
    c_hi: RGBA,
    upturn: bool = False,
) -> None:
    """绘制等距坡屋顶/东方飞檐屋顶/北欧雪屋顶"""
    for i in range(h):
        t = i / max(1, h - 1)
        cur_rx = max(1, int(round(rx * (1 - t * 0.88))))
        cur_ry = max(1, int(round(ry * (1 - t * 0.88))))
        lift = 1 if (upturn and i == 0) else 0
        for dy in range(-cur_ry, cur_ry + 1):
            span = max(0, int(round(cur_rx * (1 - abs(dy) / max(1, cur_ry)))))
            for dx in range(-span, span + 1):
                c = c_hi if (dx == 0 or (dx < 0 and dy < 0 and i == h - 1)) else (c_l if dx < 0 else c_r)
                eave = -lift if (upturn and abs(dx) >= span - 1) else 0
                put(img, cx + dx, by - i + dy + eave, c)


def draw_pool(
    img: Image.Image,
    cx: int,
    cy: int,
    rx: int,
    ry: int,
    w_pal: tuple[RGBA, RGBA, RGBA, RGBA],
    rim_l: RGBA | None = None,
    rim_d: RGBA | None = None,
) -> None:
    for dy in range(-ry - 1, ry + 2):
        for dx in range(-rx - 1, rx + 2):
            d = math.hypot(dx / max(1, rx), dy / max(1, ry))
            if rim_l and rim_d and 0.92 < d <= 1.12:
                put(img, cx + dx, cy + dy, rim_l if dy < 0 else rim_d)
            elif d <= 0.92:
                if d > 0.72:
                    c = w_pal[0]
                elif dx < -rx * 0.1 and dy < 0:
                    c = w_pal[3] if (dx + dy) % 3 == 0 else w_pal[2]
                else:
                    c = w_pal[2] if (dx * 3 + dy * 5) % 7 != 0 else w_pal[1]
                put(img, cx + dx, cy + dy, c)


def draw_canopy(
    img: Image.Image,
    cx: int,
    cy: int,
    rx: int,
    ry: int,
    pal5: tuple[RGBA, RGBA, RGBA, RGBA, RGBA],
    seed: int = 7,
) -> None:
    for dy in range(-ry, ry + 1):
        for dx in range(-rx, rx + 1):
            d = math.hypot(dx / max(1, rx), dy / max(1, ry))
            scallop = (hash2(dx // 2, dy // 2, seed) - 0.5) * 0.2
            if d + scallop > 1.0:
                continue
            light = (-dx / max(1, rx)) * 0.45 + (-dy / max(1, ry)) * 0.62 + (hash2(dx, dy, seed + 3) - 0.5) * 0.32
            idx = 4 if light > 0.58 else (3 if light > 0.28 else (2 if light > 0.0 else (1 if light > -0.28 else 0)))
            put(img, cx + dx, cy + dy, pal5[idx])


def draw_crystal(
    img: Image.Image,
    cx: int,
    by: int,
    h: int,
    w: int,
    pal4: tuple[RGBA, RGBA, RGBA, RGBA],
) -> None:
    """绘制多面棱柱发光水晶/冰棱/紫晶"""
    for dy in range(h):
        t = dy / max(1, h - 1)
        hw = max(0, int(round(w * (1.0 if t < 0.72 else (1 - (t - 0.72) / 0.3)))))
        for dx in range(-hw, hw + 1):
            c = pal4[3] if (dx <= 0 and t > 0.55) else (pal4[2] if dx < 0 else (pal4[1] if dx == 0 else pal4[0]))
            put(img, cx + dx, by - dy, c)


def draw_willow(
    img: Image.Image,
    cx: int,
    start_y: int,
    rx: int,
    count: int,
    max_len: int,
    c_top: RGBA,
    c_mid: RGBA,
    c_tip: RGBA,
    seed: int = 11,
) -> None:
    for i in range(count):
        u = (i / max(1, count - 1)) * 2 - 1
        if abs(u) < 0.14:
            continue
        sx = cx + int(round(u * rx * 0.85))
        sy = start_y - int(round((1 - u * u) * 2))
        ln = max(4, int(round(max_len * (0.55 + 0.45 * hash2(i, seed, 5)) * (1 - 0.22 * abs(u)))))
        for dy in range(ln):
            ox = int(round(math.sin(dy * 0.45 + i) * 0.9))
            c = c_top if dy < ln * 0.35 else (c_mid if dy < ln - 2 else c_tip)
            put(img, sx + ox, sy + dy, c)


def draw_sparkle(img: Image.Image, cx: int, cy: int, c_core: RGBA, c_arm: RGBA) -> None:
    put(img, cx, cy, c_core)
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        put(img, cx + dx, cy + dy, c_arm)


def draw_brazier(img: Image.Image, cx: int, by: int, lit: bool = True, flame_c: RGBA | None = None) -> None:
    for dy in range(3):
        put(img, cx - 1, by - dy, PAL["stone_m"])
        put(img, cx, by - dy, PAL["stone_l"])
        put(img, cx + 1, by - dy, PAL["stone_d"])
    if lit:
        fc = flame_c or PAL["gold_h"]
        put(img, cx - 1, by - 3, PAL["gold_m"])
        put(img, cx, by - 3, fc)
        put(img, cx + 1, by - 3, PAL["gold_m"])
        put(img, cx, by - 4, fc)


def draw_banner(img: Image.Image, x: int, y: int, length: int = 8, height: int = 3, pal3: tuple[RGBA, RGBA, RGBA] | None = None) -> None:
    p = pal3 or (PAL["cloth_h"], PAL["cloth_m"], PAL["cloth_d"])
    for i in range(length):
        wave = int(round(math.sin(i * 0.75) * 1.0))
        hc = max(1, height - (i // max(2, length // 2)))
        for dy in range(hc):
            put(img, x + i, y + dy + wave, p[0] if dy == 0 else (p[1] if dy < hc - 1 else p[2]))


def draw_ground_shadow(
    img: Image.Image,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    col_in: RGBA,
    col_out: RGBA | None = None,
) -> None:
    """真实贴地接触暗影（用于肢体落点、建筑基座、岩石与巨兽底部，彻底告别浮在表面的贴图感！）"""
    out_c = col_out or col_in
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            d2 = nx * nx + ny * ny
            if d2 <= 1.0:
                if d2 < 0.45:
                    put(img, x, y, col_in)
                elif (x + y) % 2 == 0:
                    put(img, x, y, out_c)


def draw_water_shadow_and_foam(
    img: Image.Image,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    shad_col: RGBA = (38, 102, 132, 255),
) -> None:
    """真实海面水下投影 + 吃水白浪圈（供滨海/纯水域涉水生物与船只直接融入真实海水，拒绝假封闭水洼！）"""
    draw_ground_shadow(img, cx + 2, cy + 3, rx * 0.94, ry * 0.85, shad_col, shad_col)
    for deg in range(0, 360, 12):
        rad = math.radians(deg)
        wx = int(round(cx + math.cos(rad) * (rx + 2)))
        wy = int(round(cy + math.sin(rad) * (ry + 1.5)))
        put(img, wx, wy, PAL["water_p"] if deg % 24 == 0 else PAL["water_h"])


def draw_thick_seg(
    img: Image.Image,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    r0: float,
    r1: float,
    pal4: tuple[RGBA, RGBA, RGBA, RGBA],
) -> None:
    """粗细渐变的立体无描边圆管节肢（用于蟹腿、兽肢、触腕、树根、管道）"""
    steps = max(4, int(math.hypot(x1 - x0, y1 - y0) * 1.6))
    for i in range(steps + 1):
        u = i / steps
        px = x0 + (x1 - x0) * u
        py = y0 + (y1 - y0) * u
        r = r0 * (1.0 - u) + r1 * u
        ir = max(1, int(math.ceil(r)))
        for dy in range(-ir, ir + 1):
            for dx in range(-ir, ir + 1):
                if dx * dx + dy * dy <= r * r + 0.15:
                    light = (-dx - dy) / max(1.0, r)
                    c = pal4[3] if light > 0.55 else (pal4[2] if light > 0.05 else (pal4[1] if light > -0.55 else pal4[0]))
                    put(img, int(round(px)) + dx, int(round(py)) + dy, c)


def draw_3d_tapered_tube(
    img: Image.Image,
    pts: list[tuple[float, float, float]],
    pal5: tuple[RGBA, RGBA, RGBA, RGBA, RGBA],
    ring_freq: float = 0.0,
) -> None:
    """
    连续 3D 参数化弯曲体积扫描（pts 为 [(x, y, r), ...]）：
    彻底取代 2D 圆片硬叠，用于海螺壳、巨鲸身躯、巨鳄/巨蜥尾、中空腐木隧道等有机立体结构！
    pal5 = (xd, d, m, l, h)
    """
    if len(pts) < 2:
        return
    dense: list[tuple[float, float, float]] = []
    for i in range(len(pts) - 1):
        x0, y0, r0 = pts[i]
        x1, y1, r1 = pts[i + 1]
        steps = max(4, int(math.hypot(x1 - x0, y1 - y0) * 1.6))
        for s in range(steps):
            u = s / steps
            dense.append((x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, r0 + (r1 - r0) * u))
    dense.append(pts[-1])
    total = max(1, len(dense) - 1)
    for idx, (ax, ay, base_r) in enumerate(dense):
        t = idx / total
        mod = 1.0 + (0.08 * math.sin(t * math.pi * ring_freq) if ring_freq > 0 else 0.0)
        r = max(1.2, base_r * mod)
        band = ring_freq > 0 and math.sin(t * math.pi * ring_freq) < -0.45
        ir = int(math.ceil(r))
        for dy in range(-ir, ir + 1):
            for dx in range(-ir, ir + 1):
                if (dx / r) ** 2 + (dy / (r * 0.9)) ** 2 <= 1.0:
                    nx, ny = dx / r, dy / (r * 0.9)
                    light = -nx * 0.45 - ny * 0.72
                    if band and ny > -0.5:
                        c = pal5[0] if light < -0.15 else pal5[1]
                    elif light > 0.52:
                        c = pal5[4]
                    elif light > 0.12:
                        c = pal5[3]
                    elif light > -0.28:
                        c = pal5[2]
                    elif light > -0.62:
                        c = pal5[1]
                    else:
                        c = pal5[0]
                    put(img, int(round(ax)) + dx, int(round(ay)) + dy, c)


class IsoGrid21:
    """严格 2:1 等距整数格网器：保证多格盐田、木排、栈道、工坊 100% 共享边界零重合！"""

    def __init__(self, cx: int, cy: int, cell_rx: int = 15, cell_ry: int = 8) -> None:
        self.cx = cx
        self.cy = cy
        self.rx = cell_rx
        self.ry = cell_ry

    def cell_xy(self, gu: int, gv: int) -> tuple[int, int]:
        return self.cx + (gu - gv) * self.rx, self.cy + (gu + gv) * self.ry


def save_landmark(
    out_dir: Path,
    images: list[Image.Image],
    meta: dict,
    extra_frames: dict[str, Image.Image] | None = None,
) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate(images, start=1):
        im.save(out_dir / f"stage_{idx}.png")
    if extra_frames:
        for fname, im in extra_frames.items():
            im.save(out_dir / fname)
    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


def render_biome_sheet(
    pub_root: Path,
    theme_dir: str,
    ids: list[str],
    medium: str,
    out_png: Path,
    cell: int = 124,
) -> None:
    """将指定地貌的 N×4 奇观铺在真实地皮主色上，供人工/AI 逐张肉眼审图"""
    bg = BIOME_BG.get(medium, (180, 180, 180, 255))
    sheet = Image.new("RGBA", (cell * 4, cell * len(ids)), bg)
    for r, lid in enumerate(ids):
        for c in range(4):
            p = pub_root / theme_dir / lid / f"stage_{c + 1}.png"
            if not p.exists():
                continue
            im = Image.open(p).convert("RGBA")
            ox = c * cell + (cell - im.width) // 2
            oy = r * cell + (cell - im.height) // 2
            sheet.alpha_composite(im, (ox, oy))
    out_png.parent.mkdir(parents=True, exist_ok=True)
    sheet.resize((sheet.width * 2, sheet.height * 2), Image.Resampling.NEAREST).save(out_png)
