#!/usr/bin/env python3
"""
灵屿 · 进阶模块化随机散件库（scatterProps）
生成独立的微缩像素散件 PNG（存放在 public/assets/landmarks/props/），
由 DioramaRenderer 按每块地皮的 tileSeed 在整块地皮上独立随机撒布、
自动水平翻转、参与 2.5D 深度排序与水下折射透视，并严格遵守生长位置锁定不变量！
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import PAL, draw_line, draw_sparkle, put

RGBA = tuple[int, int, int, int]


def _save_prop(out_dir: Path, pid: str, img: Image.Image) -> str:
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{pid}.png"
    img.save(path)
    return f"/assets/landmarks/props/{pid}.png"


def _draw_small_anemone(body_d: RGBA, body_m: RGBA, body_l: RGBA, tip: RGBA) -> Image.Image:
    im = Image.new("RGBA", (32, 30), (0, 0, 0, 0))
    cx, cy = 16, 24
    # 礁石底托
    for dy in range(-2, 3):
        for dx in range(-6, 7):
            if dx * dx / 36 + dy * dy / 6 <= 1.0:
                put(im, cx + dx, cy + dy, (46, 56, 74, 255) if dy > 0 else (66, 80, 102, 255))
    # 柔软肉质基柱
    for dy in range(-6, 1):
        hw = 3 + (1 if dy > -2 else 0)
        for dx in range(-hw, hw + 1):
            put(im, cx + dx, cy + dy, body_l if dx < 0 else (body_m if dx <= 1 else body_d))
    # 弯曲柔软触手簇 + 荧光尖端
    angles = (-2.4, -2.0, -1.65, -1.35, -1.0, -0.65, -1.85, -1.15)
    lengths = (9, 12, 13, 12, 11, 8, 10, 10)
    for idx, (ang, ln) in enumerate(zip(angles, lengths)):
        ox = -2 + (idx % 5)
        for s in range(1, ln + 1):
            t = s / ln
            bend = math.sin(t * math.pi) * (2.2 if ang < -1.55 else -2.2)
            tx = int(round(cx + ox + math.cos(ang) * s + bend))
            ty = int(round(cy - 5 + math.sin(ang) * s))
            c = tip if s >= ln - 1 else (body_l if s > ln * 0.55 else body_m)
            put(im, tx, ty, c)
            if s < ln - 2:
                put(im, tx + 1, ty, body_d if idx % 2 else body_m)
    return im


def _draw_clownfish_pair() -> Image.Image:
    im = Image.new("RGBA", (26, 22), (0, 0, 0, 0))
    OR_H = (255, 160, 62, 255)
    OR_M = (238, 110, 34, 255)
    WH = (252, 252, 255, 255)
    DK = (36, 28, 34, 255)

    def fish(fx: int, fy: int, facing: int) -> None:
        for dx in range(-4, 5):
            span = 2 if abs(dx) <= 2 else 1
            for dy in range(-span, span + 1):
                c = WH if dx in (-1, 2) else (OR_H if dy < 0 else OR_M)
                put(im, fx + dx * facing, fy + dy, c)
        # 尾鳍
        put(im, fx - 5 * facing, fy - 1, OR_M)
        put(im, fx - 5 * facing, fy + 1, OR_M)
        put(im, fx - 6 * facing, fy - 1, DK)
        put(im, fx - 6 * facing, fy + 1, DK)
        # 眼
        put(im, fx + 3 * facing, fy - 1, DK)

    fish(10, 12, 1)
    fish(18, 17, -1)
    return im


def _draw_small_seahorse(hi: RGBA, mid: RGBA, dark: RGBA) -> Image.Image:
    im = Image.new("RGBA", (24, 30), (0, 0, 0, 0))
    cx, cy = 12, 24
    # 弯曲 S 形躯干 + 卷尾
    pts = [
        (0, -16), (2, -16), (4, -15),  # 吻部
        (-1, -15), (-2, -13), (-1, -11), (1, -9), (1, -7), (0, -5), (-1, -3), (-1, -1), (0, 1), (2, 1), (2, -1),
    ]
    for px, py in pts:
        put(im, cx + px, cy + py, hi if px <= 0 else mid)
        put(im, cx + px + 1, cy + py, mid if py < -4 else dark)
    # 腹鳍/背鳍微光
    put(im, cx - 3, cy - 9, hi)
    put(im, cx - 3, cy - 8, hi)
    put(im, cx + 1, cy - 15, (28, 26, 36, 255))
    return im


def _draw_seagrass_tuft(tall: bool) -> Image.Image:
    im = Image.new("RGBA", (26, 34), (0, 0, 0, 0))
    cx, cy = 13, 29
    blades = [(-5, 16, -0.25), (-2, 22 if tall else 14, 0.15), (1, 19 if tall else 13, -0.18), (4, 14, 0.25)]
    for ox, h, bend in blades:
        for s in range(h):
            t = s / max(1, h - 1)
            bx = int(round(cx + ox + math.sin(t * math.pi * 1.1) * bend * 8))
            by = cy - s
            c = (114, 212, 140, 255) if t > 0.7 else ((66, 164, 108, 255) if t > 0.3 else (36, 112, 82, 255))
            put(im, bx, by, c)
            if s < h * 0.55:
                put(im, bx + 1, by, (36, 112, 82, 255))
    return im


def _draw_small_jelly(bell_h: RGBA, bell_m: RGBA, tent: RGBA) -> Image.Image:
    im = Image.new("RGBA", (24, 28), (0, 0, 0, 0))
    cx, cy = 12, 14
    for dy in range(-5, 2):
        for dx in range(-6, 7):
            if dx * dx / 36 + (dy + 1) ** 2 / 20 <= 1.0 and dy <= 1:
                c = bell_h if dy < -2 else bell_m
                put(im, cx + dx, cy + dy, c)
    for tx in (-4, -1, 2, 4):
        for s in range(1, 11):
            wx = int(round(math.sin(s * 0.7 + tx) * 1.1))
            put(im, cx + tx + wx, cy + 1 + s, tent if s < 7 else bell_m)
    return im


def _draw_kelp_stalk(tall: bool) -> Image.Image:
    im = Image.new("RGBA", (24, 42), (0, 0, 0, 0))
    cx, cy = 12, 34
    h = 30 if tall else 20
    for s in range(-4, h):
        wx = int(round(math.sin(s * 0.28) * 2.5))
        y = cy - s
        c = (94, 188, 104, 255) if s > h * 0.65 else ((52, 138, 82, 255) if s > 0 else (30, 88, 66, 255))
        put(im, cx + wx, y, c)
        if s % 4 == 0 and s > 2:
            side = 1 if (s // 4) % 2 == 0 else -1
            put(im, cx + wx + side, y, c)
            put(im, cx + wx + side * 2, y - 1, (124, 212, 126, 255))
    return im


def _draw_small_lanternfish() -> Image.Image:
    im = Image.new("RGBA", (26, 22), (0, 0, 0, 0))
    cx, cy = 13, 13
    for dy in range(-3, 4):
        for dx in range(-5, 5):
            if dx * dx / 25 + dy * dy / 10 <= 1.0:
                put(im, cx + dx, cy + dy, (86, 116, 178, 255) if dy < 0 else (46, 62, 108, 255))
    put(im, cx + 5, cy - 1, (64, 92, 148, 255))
    put(im, cx + 5, cy + 1, (64, 92, 148, 255))
    # 额前发光诱饵
    draw_line(im, cx - 3, cy - 3, cx - 7, cy - 5, (126, 198, 240, 255))
    draw_sparkle(im, cx - 8, cy - 3, (255, 254, 224, 255), (126, 238, 255, 255))
    return im


def _draw_small_coral(c_hi: RGBA, c_mid: RGBA, c_d: RGBA) -> Image.Image:
    im = Image.new("RGBA", (28, 26), (0, 0, 0, 0))
    cx, cy = 14, 21
    branches = [(-5, 11), (-2, 14), (1, 13), (4, 10)]
    for ox, h in branches:
        for s in range(h):
            tx = cx + ox + int(round(math.sin(s * 0.4 + ox) * 1.2))
            ty = cy - s
            put(im, tx, ty, c_hi if s > h - 3 else c_mid)
            put(im, tx + 1, ty, c_d)
    return im


def _draw_dandelion_prop(is_puff: bool) -> Image.Image:
    im = Image.new("RGBA", (24, 34), (0, 0, 0, 0))
    cx, cy = 12, 29
    for s in range(18):
        put(im, cx + int(round(math.sin(s * 0.2) * 1.2)), cy - s, (88, 152, 64, 255))
    put(im, cx - 2, cy - 1, (64, 122, 48, 255))
    put(im, cx + 2, cy - 1, (64, 122, 48, 255))
    hy = cy - 19
    r = 5 if is_puff else 4
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            d = math.hypot(dx, dy)
            if d <= r:
                if is_puff:
                    c = (255, 255, 255, 255) if d < r * 0.65 else (228, 240, 248, 255)
                else:
                    c = (255, 232, 92, 255) if d < r * 0.6 else (238, 184, 42, 255)
                put(im, cx + dx, hy + dy, c)
    return im


def _draw_grazing_sheep() -> Image.Image:
    im = Image.new("RGBA", (24, 20), (0, 0, 0, 0))
    cx, cy = 12, 15
    # 蓬松羊毛身体
    for dy in range(-4, 2):
        for dx in range(-5, 6):
            if dx * dx / 25 + (dy + 1) ** 2 / 10 <= 1.0:
                put(im, cx + dx, cy + dy, (252, 250, 244, 255) if dy < -1 else (224, 218, 208, 255))
    # 黑脸小头与四肢
    for dy in range(-2, 1):
        for dx in range(4, 7):
            put(im, cx + dx, cy + dy, (52, 46, 48, 255))
    for lx in (-3, -1, 2, 4):
        put(im, cx + lx, cy + 2, (58, 50, 52, 255))
        put(im, cx + lx, cy + 3, (58, 50, 52, 255))
    return im


def _draw_vine_trellis() -> Image.Image:
    im = Image.new("RGBA", (30, 24), (0, 0, 0, 0))
    cx, cy = 15, 19
    for px in (-8, 0, 8):
        draw_line(im, cx + px, cy + 1, cx + px, cy - 8, (116, 82, 54, 255))
    for x in range(-9, 10):
        for y in range(-9, -2):
            if (x * 7 + y * 13) % 5 != 0:
                put(im, cx + x, cy + y, (84, 148, 62, 255) if y < -6 else (58, 114, 46, 255))
    # 紫葡萄串
    for gx in (-6, -2, 3, 7):
        put(im, cx + gx, cy - 4, (132, 62, 156, 255))
        put(im, cx + gx + 1, cy - 4, (164, 88, 190, 255))
        put(im, cx + gx, cy - 3, (112, 48, 134, 255))
    return im


def _draw_glow_shroom(cap_h: RGBA, cap_m: RGBA) -> Image.Image:
    im = Image.new("RGBA", (22, 26), (0, 0, 0, 0))
    cx, cy = 11, 21
    for s in range(9):
        put(im, cx, cy - s, (214, 206, 224, 255))
        put(im, cx + 1, cy - s, (168, 156, 186, 255))
    for dy in range(-5, 1):
        for dx in range(-6, 7):
            if dx * dx / 36 + (dy + 1) ** 2 / 18 <= 1.0 and dy <= 0:
                put(im, cx + dx, cy - 8 + dy, cap_h if dy < -2 else cap_m)
    put(im, cx - 2, cy - 11, (255, 252, 232, 255))
    put(im, cx + 2, cy - 10, (255, 252, 232, 255))
    return im


def _draw_mini_penguin(sliding: bool) -> Image.Image:
    im = Image.new("RGBA", (22, 24), (0, 0, 0, 0))
    cx, cy = 11, 19
    if sliding:
        for dx in range(-5, 6):
            for dy in range(-2, 2):
                if dx * dx / 25 + dy * dy / 4 <= 1.0:
                    put(im, cx + dx, cy + dy, (34, 40, 56, 255) if dy < 0 else (244, 248, 255, 255))
        put(im, cx + 5, cy - 1, (255, 168, 52, 255))
    else:
        for dy in range(-9, 1):
            hw = 2 if dy < -6 else 3
            for dx in range(-hw, hw + 1):
                c = (248, 250, 255, 255) if (dx >= 0 and dy > -6) else (34, 40, 56, 255)
                put(im, cx + dx, cy + dy, c)
        put(im, cx + 1, cy - 6, (255, 188, 66, 255))
        put(im, cx + 3, cy - 8, (255, 144, 42, 255))
        put(im, cx - 1, cy + 1, (255, 144, 42, 255))
        put(im, cx + 1, cy + 1, (255, 144, 42, 255))
    return im


def _draw_mini_cactus() -> Image.Image:
    im = Image.new("RGBA", (22, 28), (0, 0, 0, 0))
    cx, cy = 11, 23
    for s in range(14):
        for dx in (-2, -1, 0, 1):
            put(im, cx + dx, cy - s, (108, 164, 78, 255) if dx < 0 else (72, 124, 56, 255))
    # 左臂
    for dx in (-5, -4, -3):
        put(im, cx + dx, cy - 7, (84, 142, 64, 255))
    for s in range(7, 12):
        put(im, cx - 5, cy - s, (108, 164, 78, 255))
        put(im, cx - 4, cy - s, (72, 124, 56, 255))
    # 顶花
    put(im, cx - 1, cy - 14, (255, 128, 152, 255))
    put(im, cx, cy - 15, (255, 220, 108, 255))
    return im


def _draw_crimson_crystal() -> Image.Image:
    im = Image.new("RGBA", (22, 28), (0, 0, 0, 0))
    cx, cy = 11, 23
    for s in range(14):
        hw = max(0, 3 - s // 4)
        for dx in range(-hw, hw + 1):
            c = (255, 196, 138, 255) if s > 10 else ((242, 92, 62, 255) if dx <= 0 else (164, 38, 42, 255))
            put(im, cx + dx, cy - s, c)
    return im


def _draw_star_mote() -> Image.Image:
    im = Image.new("RGBA", (20, 24), (0, 0, 0, 0))
    cx, cy = 10, 16
    for dy in range(-4, 5):
        hw = 4 - abs(dy)
        for dx in range(-hw, hw + 1):
            c = (255, 252, 224, 255) if abs(dx) + abs(dy) <= 1 else ((166, 228, 255, 255) if dx <= 0 else (106, 152, 238, 255))
            put(im, cx + dx, cy - 4 + dy, c)
    return im


def build_scatter_props(pub: Path) -> dict[str, list[dict]]:
    """生成全 8 地貌模块化随机散件 PNG，并返回 landmark_id -> scatterProps 列表映射。"""
    out = pub / "props"

    p_anem_pink = _save_prop(out, "anemone_pink", _draw_small_anemone((168, 56, 98, 255), (224, 98, 144, 255), (248, 154, 188, 255), (255, 238, 248, 255)))
    p_anem_aqua = _save_prop(out, "anemone_aqua", _draw_small_anemone((34, 132, 136, 255), (68, 196, 192, 255), (128, 236, 224, 255), (224, 255, 252, 255)))
    p_anem_gold = _save_prop(out, "anemone_gold", _draw_small_anemone((176, 92, 34, 255), (236, 146, 56, 255), (255, 198, 96, 255), (255, 248, 196, 255)))
    p_clown = _save_prop(out, "clownfish_pair", _draw_clownfish_pair())

    p_sh_gold = _save_prop(out, "seahorse_gold", _draw_small_seahorse((255, 224, 114, 255), (240, 162, 56, 255), (178, 102, 34, 255)))
    p_sh_coral = _save_prop(out, "seahorse_coral", _draw_small_seahorse((255, 178, 196, 255), (236, 112, 144, 255), (168, 62, 94, 255)))
    p_grass_tall = _save_prop(out, "seagrass_tall", _draw_seagrass_tuft(True))
    p_grass_short = _save_prop(out, "seagrass_short", _draw_seagrass_tuft(False))

    p_jelly_cyan = _save_prop(out, "jelly_cyan", _draw_small_jelly((224, 252, 255, 255), (126, 218, 252, 255), (168, 238, 255, 255)))
    p_jelly_lilac = _save_prop(out, "jelly_lilac", _draw_small_jelly((246, 224, 255, 255), (196, 132, 244, 255), (220, 176, 255, 255)))

    p_kelp_tall = _save_prop(out, "kelp_tall", _draw_kelp_stalk(True))
    p_kelp_short = _save_prop(out, "kelp_short", _draw_kelp_stalk(False))

    p_lantern = _save_prop(out, "lanternfish_small", _draw_small_lanternfish())
    p_coral_pink = _save_prop(out, "coral_pink", _draw_small_coral((255, 168, 186, 255), (236, 108, 134, 255), (164, 58, 86, 255)))
    p_coral_teal = _save_prop(out, "coral_teal", _draw_small_coral((148, 248, 226, 255), (76, 198, 178, 255), (42, 132, 124, 255)))

    p_dand_puff = _save_prop(out, "dandelion_puff", _draw_dandelion_prop(True))
    p_dand_gold = _save_prop(out, "dandelion_gold", _draw_dandelion_prop(False))
    p_sheep = _save_prop(out, "grazing_sheep", _draw_grazing_sheep())
    p_vine = _save_prop(out, "vine_trellis", _draw_vine_trellis())

    p_shroom_purp = _save_prop(out, "shroom_purple", _draw_glow_shroom((228, 168, 255, 255), (146, 86, 206, 255)))
    p_shroom_cyan = _save_prop(out, "shroom_cyan", _draw_glow_shroom((156, 250, 222, 255), (74, 188, 164, 255)))

    p_peng_stand = _save_prop(out, "penguin_stand", _draw_mini_penguin(False))
    p_peng_slide = _save_prop(out, "penguin_slide", _draw_mini_penguin(True))

    p_cactus = _save_prop(out, "mini_cactus", _draw_mini_cactus())
    p_crystal = _save_prop(out, "crimson_crystal", _draw_crimson_crystal())
    p_star = _save_prop(out, "star_mote", _draw_star_mote())

    return {
        "anemone-clownfish-city": [
            {"id": "anem_pink", "src": p_anem_pink, "anchorX": 16, "anchorY": 24, "minStage": 2, "countMin": 2, "countMax": 3, "inheritWaterLayer": True, "flex": 0.4},
            {"id": "anem_aqua", "src": p_anem_aqua, "anchorX": 16, "anchorY": 24, "minStage": 2, "countMin": 1, "countMax": 2, "inheritWaterLayer": True, "flex": 0.4},
            {"id": "anem_gold", "src": p_anem_gold, "anchorX": 16, "anchorY": 24, "minStage": 3, "countMin": 1, "countMax": 2, "inheritWaterLayer": True, "flex": 0.4},
            {"id": "clown_pair", "src": p_clown, "anchorX": 13, "anchorY": 16, "minStage": 3, "countMin": 2, "countMax": 3, "inheritWaterLayer": True, "flex": 0.55},
        ],
        "seahorse-seagrass-meadow": [
            {"id": "grass_tall", "src": p_grass_tall, "anchorX": 13, "anchorY": 29, "minStage": 1, "countMin": 3, "countMax": 4, "inheritWaterLayer": True, "flex": 0.5},
            {"id": "grass_short", "src": p_grass_short, "anchorX": 13, "anchorY": 29, "minStage": 2, "countMin": 2, "countMax": 3, "inheritWaterLayer": True, "flex": 0.45},
            {"id": "sh_gold", "src": p_sh_gold, "anchorX": 12, "anchorY": 24, "minStage": 3, "countMin": 1, "countMax": 2, "inheritWaterLayer": True, "flex": 0.35},
            {"id": "sh_coral", "src": p_sh_coral, "anchorX": 12, "anchorY": 24, "minStage": 3, "countMin": 1, "countMax": 2, "inheritWaterLayer": True, "flex": 0.35},
        ],
        "crystal-jellyfish-bell": [
            {"id": "jelly_cyan", "src": p_jelly_cyan, "anchorX": 12, "anchorY": 18, "minStage": 2, "countMin": 3, "countMax": 4, "inheritWaterLayer": True, "flex": 0.5},
            {"id": "jelly_lilac", "src": p_jelly_lilac, "anchorX": 12, "anchorY": 18, "minStage": 3, "countMin": 2, "countMax": 3, "inheritWaterLayer": True, "flex": 0.5},
        ],
        "kelp-forest-sanctuary": [
            {"id": "kelp_tall", "src": p_kelp_tall, "anchorX": 12, "anchorY": 34, "minStage": 1, "countMin": 3, "countMax": 5, "inheritWaterLayer": True, "flex": 0.55},
            {"id": "kelp_short", "src": p_kelp_short, "anchorX": 12, "anchorY": 34, "minStage": 2, "countMin": 3, "countMax": 4, "inheritWaterLayer": True, "flex": 0.45},
        ],
        "abyssal-anglerfish-trench": [
            {"id": "lantern_small", "src": p_lantern, "anchorX": 13, "anchorY": 15, "minStage": 2, "countMin": 3, "countMax": 5, "inheritWaterLayer": True, "flex": 0.45},
        ],
        "leviathan-coral-reef": [
            {"id": "coral_pink", "src": p_coral_pink, "anchorX": 14, "anchorY": 21, "minStage": 2, "countMin": 2, "countMax": 4, "inheritWaterLayer": True, "flex": 0.15},
            {"id": "coral_teal", "src": p_coral_teal, "anchorX": 14, "anchorY": 21, "minStage": 3, "countMin": 2, "countMax": 3, "inheritWaterLayer": True, "flex": 0.15},
        ],
        "giant-dandelion-meadow": [
            {"id": "dand_gold", "src": p_dand_gold, "anchorX": 12, "anchorY": 29, "minStage": 2, "countMin": 2, "countMax": 4, "flex": 0.48},
            {"id": "dand_puff", "src": p_dand_puff, "anchorX": 12, "anchorY": 29, "minStage": 3, "countMin": 3, "countMax": 4, "flex": 0.52},
        ],
        "red-barn-sheep-pasture": [
            {"id": "grazing_sheep", "src": p_sheep, "anchorX": 12, "anchorY": 16, "minStage": 3, "countMin": 4, "countMax": 6, "flex": 0.08},
        ],
        "tuscan-vineyard-winery": [
            {"id": "vine_trellis", "src": p_vine, "anchorX": 15, "anchorY": 19, "minStage": 2, "countMin": 4, "countMax": 6, "flex": 0.12},
        ],
        "giant-glow-mushroom": [
            {"id": "shroom_purple", "src": p_shroom_purp, "anchorX": 11, "anchorY": 21, "minStage": 2, "countMin": 3, "countMax": 4, "flex": 0.2},
            {"id": "shroom_cyan", "src": p_shroom_cyan, "anchorX": 11, "anchorY": 21, "minStage": 3, "countMin": 2, "countMax": 4, "flex": 0.2},
        ],
        "emperor-penguin-colony": [
            {"id": "penguin_stand", "src": p_peng_stand, "anchorX": 11, "anchorY": 19, "minStage": 2, "countMin": 3, "countMax": 5, "flex": 0.06},
            {"id": "penguin_slide", "src": p_peng_slide, "anchorX": 11, "anchorY": 19, "minStage": 3, "countMin": 2, "countMax": 3, "flex": 0.08},
        ],
        "cactus-bloom-valley": [
            {"id": "mini_cactus", "src": p_cactus, "anchorX": 11, "anchorY": 23, "minStage": 2, "countMin": 4, "countMax": 6, "flex": 0.12},
        ],
        "crimson-obsidian-geode-forest": [
            {"id": "crimson_crystal", "src": p_crystal, "anchorX": 11, "anchorY": 23, "minStage": 2, "countMin": 4, "countMax": 6, "flex": 0.04},
        ],
        "celestial-constellation-whale": [
            {"id": "star_mote", "src": p_star, "anchorX": 10, "anchorY": 16, "minStage": 2, "countMin": 4, "countMax": 6, "flex": 0.45},
        ],
    }
