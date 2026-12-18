#!/usr/bin/env python3
"""
灵屿奇观「统一画风 · 连续 4 阶形态演进」像素精绘管线
核心原则：
1. 100% 统一画风：同一奇观的 ①→②→③→④ 全部由同一套有机像素着色语言绘制（噪声岩层、错缝砖石、
   多层抖动叶冠、暖蜂蜜金沙无黑边色板），彻底消除阶段间的画风断崖与拼贴割裂。
2. 100% 连续累积生长：每一阶都在前一阶的同一 2:1 等距底面中心 (CX, CY) 上自然拔高、扩建、繁茂，
   形成真实可信的进化序列：
   - 塔法龙血树圣丘：① 岩缝萌芽 → ② 幼树抽枝 → ③ 参天古树 → ④ 圣树林境
   - 黄金大金字塔：  ① 古沙界碑 → ② 阶梯祭坛 → ③ 黄金金字塔 → ④ 太阳神殿
   - 月牙绿洲圣殿：  ① 荒漠泉眼 → ② 棕榈泉驿 → ③ 月牙圣殿 → ④ 星海椰林园林
3. 100% 实质性落地：anchorY 精准锁定 2:1 底面菱形中心（而非最底角尖端），配合底部 2px 沙砾融合裙边，
   与渲染引擎的 Chebyshev 菱形整平基台严丝合缝咬合。
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from PIL import Image

RGBA = tuple[int, int, int, int]

# 严格对齐 apps/web/src/renderer/palettes.ts 中流沙地貌（MEDIUM_REGISTRY.sand & PALETTES）
C_SHAD_D: RGBA = (98, 70, 40, 255)
C_SHAD: RGBA = (122, 90, 50, 255)
C_SAND_D: RGBA = (148, 111, 63, 255)
C_SAND_M: RGBA = (176, 136, 78, 255)
C_SAND_L: RGBA = (204, 162, 98, 255)
C_SAND_H: RGBA = (224, 186, 124, 255)
C_SAND_P: RGBA = (242, 214, 162, 255)

# 温和砂岩红赭（与金沙自然过渡，不刺眼）
C_ROCK_D: RGBA = (118, 78, 48, 255)
C_ROCK_M: RGBA = (152, 102, 64, 255)
C_ROCK_L: RGBA = (184, 128, 82, 255)
C_ROCK_H: RGBA = (210, 158, 108, 255)

# 黄金与琥珀发光
C_GOLD_D: RGBA = (168, 111, 20, 255)
C_GOLD_M: RGBA = (212, 155, 34, 255)
C_GOLD_L: RGBA = (239, 194, 71, 255)
C_GOLD_H: RGBA = (255, 242, 172, 255)

# 龙血树 & 棕榈 5 阶柔和鼠尾草绿
C_LEAF_D: RGBA = (46, 84, 48, 255)
C_LEAF_M: RGBA = (66, 114, 58, 255)
C_LEAF_L: RGBA = (94, 148, 68, 255)
C_LEAF_H: RGBA = (130, 182, 90, 255)
C_LEAF_P: RGBA = (174, 214, 126, 255)

# 绿洲碧水与青瓷穹顶
C_WATER_D: RGBA = (52, 118, 144, 255)
C_WATER_M: RGBA = (74, 150, 178, 255)
C_WATER_L: RGBA = (102, 182, 208, 255)
C_WATER_H: RGBA = (146, 208, 234, 255)
C_WATER_P: RGBA = (206, 238, 250, 255)

# 暖象牙石壁
C_IVORY_D: RGBA = (184, 172, 148, 255)
C_IVORY_M: RGBA = (216, 204, 178, 255)
C_IVORY_H: RGBA = (242, 234, 214, 255)

# 风之旅人/沙贝风暖朱红布幔 & 沙漠仙人掌粉金花朵（高辨识度点缀色，柔和不刺眼）
C_CLOTH_D: RGBA = (146, 62, 46, 255)
C_CLOTH_M: RGBA = (188, 86, 64, 255)
C_CLOTH_H: RGBA = (224, 122, 92, 255)
C_BLOOM_M: RGBA = (224, 128, 146, 255)
C_BLOOM_H: RGBA = (252, 198, 204, 255)
C_BLOOM_P: RGBA = (255, 238, 240, 255)


def hash2(x: int, y: int, seed: int = 1) -> float:
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def put(img: Image.Image, x: int, y: int, c: RGBA) -> None:
    w, h = img.size
    if 0 <= x < w and 0 <= y < h:
        img.putpixel((x, y), c)


def draw_sand_skirt(img: Image.Image, cx: int, cy: int, rx: int, ry: int, seed: int = 7) -> None:
    """在建筑/岩台底面周围绘制自然半埋沙砾边缘，让底座真正融入流沙地表"""
    for dy in range(-ry - 1, ry + 3):
        for dx in range(-rx - 2, rx + 3):
            d = abs(dx) / max(1, rx + 1.5) + abs(dy) / max(1, ry + 1.5)
            if 0.82 <= d <= 1.06:
                if hash2(dx, dy, seed) < (1.08 - d) * 3.2:
                    c = C_SAND_L if dx < 0 else C_SAND_M
                    put(img, cx + dx, cy + dy, c)


def draw_iso_masonry_tier(
    img: Image.Image,
    cx: int,
    cy: int,
    rx: int,
    ry: int,
    height: int,
    seed: int = 1,
    gold: bool = False,
    ivory: bool = False,
) -> None:
    """
    绘制精致的 2:1 等距砖石阶梯层：
    (cx, cy) 为该层**底面菱形中心**（front = cy + ry, back = cy - ry, left = cx - rx, right = cx + rx）
    """
    if gold:
        top_pal = (C_GOLD_H, C_GOLD_L)
        left_pal = (C_GOLD_L, C_GOLD_M)
        right_pal = (C_GOLD_M, C_GOLD_D)
        mortar = C_GOLD_D
    elif ivory:
        top_pal = (C_IVORY_H, C_IVORY_M)
        left_pal = (C_IVORY_M, C_IVORY_D)
        right_pal = (C_IVORY_D, C_SAND_M)
        mortar = C_SAND_D
    else:
        top_pal = (C_SAND_P, C_SAND_H)
        left_pal = (C_SAND_H, C_SAND_L)
        right_pal = (C_SAND_M, C_SAND_D)
        mortar = C_SHAD

    # 先画左右两个前立面（从底部 V 形线向上堆叠 height 像素）
    for dx in range(-rx, rx + 1):
        v_bot = int(round(ry * (1 - abs(dx) / max(1, rx))))
        for h_i in range(height):
            py = cy + v_bot - h_i
            if dx < 0:
                is_joint = (h_i % 3 == 0) or ((dx + (h_i // 3) * 3) % 5 == 0)
                c = left_pal[1] if is_joint else (left_pal[0] if hash2(dx, h_i, seed) > 0.28 else left_pal[1])
            elif dx > 0:
                is_joint = (h_i % 3 == 0) or ((dx + (h_i // 3) * 3) % 5 == 0)
                c = mortar if (is_joint and h_i % 3 == 0) else (right_pal[0] if hash2(dx, h_i, seed + 3) > 0.35 else right_pal[1])
            else:
                # 中心受光棱线
                c = top_pal[0] if h_i % 2 == 0 else left_pal[0]
            put(img, cx + dx, py, c)

    # 再画顶面菱形（位于 cy - height）
    ty = cy - height
    for dy in range(-ry, ry + 1):
        span = int(round(rx * (1 - abs(dy) / max(1, ry))))
        for dx in range(-span, span + 1):
            n = hash2(dx, dy, seed + 11)
            if dx <= 0 and dy <= 0:
                c = top_pal[0] if n > 0.25 else top_pal[1]
            elif dx > 0 and dy > 0:
                c = left_pal[1] if n > 0.55 else top_pal[1]
            else:
                c = top_pal[1] if n > 0.3 else top_pal[0]
            put(img, cx + dx, ty + dy, c)


def draw_organic_mesa(
    img: Image.Image,
    cx: int,
    cy: int,
    rx: int,
    ry: int,
    height: int,
    seed: int = 19,
) -> None:
    """
    绘制自然风化的等距多层砂岩台地（用于塔法龙血树圣丘的 4 阶统一底座）：
    有机锯齿轮廓 + 水平岩层纹理 + 左上暖阳高光 + 右下柔和暖影，完全无死黑硬边！
    """
    draw_sand_skirt(img, cx, cy, rx, ry, seed)

    # 由底向上逐层雕塑，边缘带自然侵蚀凹凸
    for h_i in range(height):
        t = h_i / max(1, height)
        # 阶梯收窄（自然台地感）
        step_shrink = 1.0 - 0.22 * (math.floor(t * 3) / 3.0) - 0.06 * t
        cur_rx = max(6, int(round(rx * step_shrink)))
        cur_ry = max(3, int(round(ry * step_shrink)))
        layer_y = cy - h_i
        strata = (h_i // 3) % 2

        for dy in range(-cur_ry, cur_ry + 1):
            for dx in range(-cur_rx, cur_rx + 1):
                # 有机圆角菱形（比死板正方形更像真实岩石）
                d_dia = abs(dx) / max(1, cur_rx) + abs(dy) / max(1, cur_ry)
                d_ell = math.hypot(dx / max(1, cur_rx), dy / max(1, cur_ry))
                d = d_dia * 0.58 + d_ell * 0.42
                ang_noise = (hash2(dx // 2, dy // 2, seed + (h_i // 4) * 7) - 0.5) * 0.14
                if d + ang_noise > 1.0:
                    continue

                is_top = h_i >= height - 2 or d < 0.76
                if is_top and h_i == height - 1:
                    # 顶部暖沙岩平台
                    n = hash2(dx, dy, seed + 41)
                    if dx < -cur_rx * 0.15:
                        c = C_SAND_P if n > 0.55 else C_ROCK_H
                    elif dx > cur_rx * 0.25:
                        c = C_ROCK_M if n > 0.45 else C_ROCK_L
                    else:
                        c = C_ROCK_H if n > 0.4 else C_ROCK_L
                else:
                    # 侧面水平岩层风化纹理
                    n = hash2(dx, h_i, seed + 5)
                    if dx < -2:
                        c = C_ROCK_H if (strata == 0 and n > 0.3) else C_ROCK_L
                    elif dx < cur_rx * 0.25:
                        c = C_ROCK_L if (strata == 0 and n > 0.4) else C_ROCK_M
                    else:
                        c = C_ROCK_D if (strata == 1 or n < 0.45) else C_SHAD
                put(img, cx + dx, layer_y + dy, c)


def draw_brazier(img: Image.Image, cx: int, by: int, lit: bool = True) -> None:
    for dy in range(3):
        put(img, cx - 1, by - dy, C_SAND_M)
        put(img, cx, by - dy, C_SAND_L)
        put(img, cx + 1, by - dy, C_SHAD)
    if lit:
        put(img, cx - 1, by - 3, C_GOLD_M)
        put(img, cx, by - 3, C_GOLD_H)
        put(img, cx + 1, by - 3, C_GOLD_M)
        put(img, cx, by - 4, C_GOLD_H)
        put(img, cx, by - 5, C_GOLD_L)


def draw_obelisk(img: Image.Image, cx: int, cy: int, h: int, gold_top: bool = True) -> None:
    draw_iso_masonry_tier(img, cx, cy, 4, 2, 2, seed=cx + cy)
    for dy in range(h):
        w = 2 if dy < h - 3 else 1
        for dx in range(-w, w + 1):
            c = C_SAND_P if dx < 0 else (C_SAND_H if dx == 0 else C_SAND_D)
            if gold_top and dy >= h - 3:
                c = C_GOLD_H if dx <= 0 else C_GOLD_M
            put(img, cx + dx, cy - 2 - dy, c)
    if gold_top:
        put(img, cx, cy - 2 - h, C_GOLD_H)


def draw_crystal_cluster(img: Image.Image, cx: int, by: int, scale: int = 1) -> None:
    h1 = 4 + scale * 2
    h2 = 3 + scale
    for dy in range(h1):
        put(img, cx, by - dy, C_GOLD_H if dy >= h1 - 2 else C_GOLD_L)
        if dy < h1 - 1:
            put(img, cx + 1, by - dy, C_GOLD_M)
    for dy in range(h2):
        put(img, cx - 2, by + 1 - dy, C_GOLD_L if dy >= h2 - 1 else C_GOLD_M)
        put(img, cx + 2, by + 1 - dy, C_GOLD_D if dy == 0 else C_GOLD_L)


def draw_lush_canopy(img: Image.Image, cx: int, cy: int, rx: int, ry: int, seed: int = 3) -> None:
    """绘制有机的多层像素叶冠（饱满蘑菇伞廓 + 分团像素叶簇 + 顶亮底暗，无扁平锯齿）"""
    # 先画深色伞底暗部
    for dy in range(-ry, ry + 1):
        for dx in range(-rx, rx + 1):
            # 上饱满、下微拱的经典龙血树伞冠廓形
            eff_ry = ry if dy <= 0 else max(2, int(ry * 0.55))
            d = math.hypot(dx / max(1, rx), dy / max(1, eff_ry))
            scallop = (hash2(dx // 2, dy // 2, seed) - 0.5) * 0.18
            if d + scallop > 1.0:
                continue
            if dy > 0:
                c = C_LEAF_D
            else:
                # 多团高光抖动（左上暖光、右下深翠）
                light = (-dx / max(1, rx)) * 0.45 + (-dy / max(1, ry)) * 0.65 + (hash2(dx, dy, seed + 5) - 0.5) * 0.35
                if light > 0.62:
                    c = C_LEAF_P
                elif light > 0.32:
                    c = C_LEAF_H
                elif light > 0.02:
                    c = C_LEAF_L
                elif light > -0.25:
                    c = C_LEAF_M
                else:
                    c = C_LEAF_D
            put(img, cx + dx, cy + dy, c)


def draw_willow_strands(
    img: Image.Image,
    cx: int,
    canopy_bot_y: int,
    rx: int,
    count: int = 9,
    max_len: int = 13,
    glow_tips: bool = False,
    seed: int = 41,
) -> None:
    """绘制龙血树伞冠下方轻盈垂落的丝柳/发光气根藤蔓（美化剪影与治愈氛围）"""
    for i in range(count):
        u = (i / max(1, count - 1)) * 2 - 1  # -1..+1
        # 避开正中心树干区域，集中在左右两侧优雅垂落
        if abs(u) < 0.16:
            continue
        sx = cx + int(round(u * rx * 0.86))
        # 弧形伞底起垂点
        sy = canopy_bot_y - int(round((1 - u * u) * 2))
        strand_len = max(4, int(round(max_len * (0.55 + 0.45 * hash2(i, seed, 7)) * (1 - 0.25 * abs(u)))))
        sway_dir = 1 if i % 2 == 0 else -1
        for dy in range(strand_len):
            ox = int(round(math.sin(dy * 0.42 + i) * 0.9)) + (sway_dir if dy > strand_len * 0.65 else 0)
            if dy < strand_len * 0.35:
                c = C_LEAF_M
            elif dy < strand_len * 0.78:
                c = C_LEAF_L if dy % 2 == 0 else C_LEAF_H
            else:
                c = C_GOLD_H if (glow_tips and dy == strand_len - 1) else C_LEAF_P
            put(img, sx + ox, sy + dy, c)


def draw_dragonblood_tree(
    img: Image.Image,
    cx: int,
    by: int,
    trunk_h: int,
    trunk_w: int,
    crown_rx: int,
    crown_ry: int,
    num_branches: int,
    seed: int = 11,
    with_shrine: bool = False,
    willow_len: int = 0,
    willow_glow: bool = False,
) -> None:
    """绘制统一画风的龙血树（盘根 + 扭曲粗干 + 扇形分枝 + 饱满伞冠 + 轻盈垂柳丝绦）"""
    # 抓地树根
    root_span = trunk_w + 5
    for r_i in range(-root_span, root_span + 1):
        if abs(r_i) <= trunk_w:
            continue
        t = (abs(r_i) - trunk_w) / max(1, root_span - trunk_w)
        ry_off = int(round(t * 2))
        put(img, cx + r_i, by + ry_off, C_ROCK_L if r_i < 0 else C_SHAD)
        if t < 0.65:
            put(img, cx + r_i, by + ry_off - 1, C_ROCK_M if r_i < 0 else C_ROCK_D)

    # 主树干（微弯 + 纹理）
    for dy in range(trunk_h):
        t = dy / max(1, trunk_h)
        ox = int(round(math.sin(t * 2.4 + seed) * 1.4))
        hw = max(1, int(round(trunk_w * (1.15 - 0.35 * t))))
        for dx in range(-hw, hw + 1):
            if dx < 0:
                c = C_ROCK_H if (dx == -hw and dy % 2 == 0) else C_ROCK_L
            elif dx == 0:
                c = C_ROCK_M if hash2(dx, dy, seed) > 0.35 else C_ROCK_L
            else:
                c = C_SHAD if dx == hw else C_ROCK_D
            put(img, cx + ox + dx, by - dy, c)

    # 向上扇形张开的龙血树伞骨枝干
    top_y = by - trunk_h + 2
    branch_top_y = top_y - max(5, crown_ry + 2)
    for b in range(num_branches):
        u_b = (b / max(1, num_branches - 1)) * 2 - 1  # -1..+1
        tip_x = cx + int(round(u_b * crown_rx * 0.84))
        tip_y = branch_top_y + int(round(abs(u_b) * 3))
        steps = max(8, int(math.hypot(tip_x - cx, tip_y - top_y)))
        for s in range(steps + 1):
            f = s / steps
            px = cx + int(round((tip_x - cx) * f))
            py = top_y + int(round((tip_y - top_y) * math.sqrt(f)))
            c = C_ROCK_L if u_b < 0 else (C_ROCK_M if f < 0.6 else C_SHAD)
            put(img, px, py, c)
            if f < 0.55 and trunk_w >= 2:
                put(img, px + (1 if u_b < 0 else -1), py, C_ROCK_D)

    # 饱满多层伞状叶冠
    canopy_cy = branch_top_y - 2
    draw_lush_canopy(img, cx, canopy_cy, crown_rx, crown_ry, seed=seed + 31)

    # 伞冠边缘自然垂落丝柳与微光露珠
    if willow_len > 0:
        draw_willow_strands(
            img,
            cx,
            canopy_cy + max(2, int(crown_ry * 0.45)),
            crown_rx,
            count=max(6, crown_rx // 3),
            max_len=willow_len,
            glow_tips=willow_glow,
            seed=seed + 71,
        )

    # 可选：树根处温暖小石龛
    if with_shrine:
        for dy in range(6):
            for dx in range(-3, 4):
                if dy == 5 and abs(dx) == 3:
                    continue
                if abs(dx) <= 1 and 1 <= dy <= 3:
                    c = C_GOLD_H if (dx == 0 and dy == 2) else (C_GOLD_M if dy == 1 else C_SHAD_D)
                else:
                    c = C_SAND_H if dx < 0 else C_SAND_D
                put(img, cx + dx, by + 1 - dy, c)


def draw_palm(img: Image.Image, cx: int, by: int, lean: int = -1, height: int = 16) -> None:
    tx, ty = cx, by
    for i in range(height):
        t = i / max(1, height)
        tx = cx + int(round(lean * (t * t) * 7))
        ty = by - i
        put(img, tx, ty, C_SAND_D if i % 2 == 0 else C_SHAD)
        put(img, tx - 1, ty, C_SAND_M)
    fronds = [(-9, -2), (-7, 2), (-5, -5), (0, -6), (5, -5), (9, -2), (7, 2), (4, 4), (-4, 4)]
    for fx, fy in fronds:
        steps = max(abs(fx), abs(fy))
        for s in range(1, steps + 1):
            u = s / steps
            px = tx + int(round(fx * u))
            py = ty + int(round(fy * u + u * u * 2.1))
            c = C_LEAF_H if (fy < 0 and s < steps - 1) else (C_LEAF_L if u < 0.72 else C_LEAF_D)
            put(img, px, py, c)
    put(img, tx, ty + 1, C_ROCK_D)
    put(img, tx + 1, ty + 1, C_SHAD)


def draw_celadon_dome(img: Image.Image, cx: int, by: int, rx: int, ry: int, gold_finial: bool = True) -> None:
    """绘制青瓷洋葱穹顶（用于月牙绿洲圣殿 2/3/4 阶统一建筑风格）"""
    for dy in range(-ry, 2):
        for dx in range(-rx, rx + 1):
            d = math.hypot(dx / max(1, rx), dy / max(1, ry))
            if d > 1.0:
                continue
            # 肋条花纹 + 左上受光
            rib = abs(dx) % max(2, rx // 3) == 0
            light = (-dx / max(1, rx)) * 0.55 + (-dy / max(1, ry)) * 0.5
            if light > 0.55:
                c = C_WATER_H if not rib else C_WATER_L
            elif light > 0.15:
                c = C_WATER_L if not rib else C_WATER_M
            elif light > -0.2:
                c = C_WATER_M
            else:
                c = C_WATER_D
            put(img, cx + dx, by + dy, c)
    # 穹顶底座金边
    for dx in range(-rx, rx + 1):
        put(img, cx + dx, by + 1, C_GOLD_L if dx <= 0 else C_GOLD_D)
    if gold_finial:
        put(img, cx, by - ry - 1, C_GOLD_L)
        put(img, cx, by - ry - 2, C_GOLD_H)
        put(img, cx, by - ry - 3, C_GOLD_L)


def draw_iso_pool(img: Image.Image, cx: int, cy: int, rx: int, ry: int, crescent: bool = False) -> None:
    """绘制嵌地碧蓝绿洲池"""
    for dy in range(-ry - 1, ry + 2):
        for dx in range(-rx - 1, rx + 2):
            d = math.hypot(dx / max(1, rx), dy / max(1, ry))
            if crescent:
                # 右上咬出一块月牙内湾
                d_bite = math.hypot((dx - rx * 0.42) / max(1, rx * 0.55), (dy + ry * 0.28) / max(1, ry * 0.55))
                if d_bite < 0.85:
                    continue
            if d <= 1.12 and d > 0.92:
                # 池边浅沙石围栏
                put(img, cx + dx, cy + dy, C_SAND_H if dy < 0 else C_SAND_D)
            elif d <= 0.92:
                if d > 0.72:
                    c = C_WATER_D
                elif dx < -rx * 0.1 and dy < 0:
                    c = C_WATER_H if (dx + dy) % 3 == 0 else C_WATER_L
                else:
                    c = C_WATER_L if (dx * 3 + dy * 5) % 7 != 0 else C_WATER_M
                put(img, cx + dx, cy + dy, c)


def draw_star_sparkle(img: Image.Image, cx: int, cy: int, col: RGBA = C_GOLD_H) -> None:
    put(img, cx, cy, col)
    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        put(img, cx + dx, cy + dy, C_GOLD_L if col == C_GOLD_H else C_WATER_P)


# ============================================================================
# 1. 塔法龙血树圣丘：岩缝萌芽 → 幼树抽枝 → 参天古树 → 圣树林境
#    4 阶共享同一底面中心 (CX=50, CY=72)，同一有机风化岩台 + 同一龙血树绘制风格！
# ============================================================================
def craft_dragonblood_mesa(out_dir: Path) -> dict:
    W = H = 100
    CX, CY = 50, 74

    # ① 岩缝萌芽：低矮风化砂岩小丘 + 破岩双叶嫩芽 + 1 粒初生琥珀晶石
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_organic_mesa(s1, CX, CY, rx=20, ry=10, height=7, seed=19)
    # 顶部土壤裂隙
    for dx in range(-3, 4):
        for dy in range(-1, 2):
            if abs(dx) + abs(dy) <= 3:
                put(s1, CX + dx, CY - 7 + dy, C_SHAD_D)
    # 嫩绿双叶幼芽
    by1 = CY - 8
    for dy in range(5):
        put(s1, CX, by1 - dy, C_LEAF_L if dy > 1 else C_LEAF_M)
    for dx, dy, col in [
        (-1, -4, C_LEAF_H), (-2, -5, C_LEAF_P), (-3, -5, C_LEAF_L), (-2, -4, C_LEAF_M),
        (1, -4, C_LEAF_L), (2, -5, C_LEAF_H), (3, -4, C_LEAF_M), (0, -5, C_LEAF_P), (0, -6, C_LEAF_H),
    ]:
        put(s1, CX + dx, by1 + dy, col)
    draw_crystal_cluster(s1, CX + 9, CY - 4, scale=0)

    # ② 幼树抽枝：岩台增厚扩展 + 盘根抽枝幼树（初垂细丝柳）+ 两侧初生琥珀晶簇
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_organic_mesa(s2, CX, CY, rx=24, ry=12, height=11, seed=19)
    draw_dragonblood_tree(
        s2, CX, CY - 11, trunk_h=14, trunk_w=2, crown_rx=17, crown_ry=6, num_branches=5,
        seed=11, with_shrine=False, willow_len=6, willow_glow=False,
    )
    draw_crystal_cluster(s2, CX - 12, CY - 5, scale=0)
    draw_crystal_cluster(s2, CX + 12, CY - 4, scale=0)

    # ③ 参天古树：完整多层雕塑岩台 + 古祠暖灯 + 参天垂柳龙血巨树 + 晶簇
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_organic_mesa(s3, CX, CY, rx=30, ry=15, height=15, seed=19)
    draw_dragonblood_tree(
        s3, CX, CY - 15, trunk_h=22, trunk_w=4, crown_rx=32, crown_ry=12, num_branches=9,
        seed=11, with_shrine=True, willow_len=14, willow_glow=True,
    )
    draw_crystal_cluster(s3, CX - 18, CY - 7, scale=1)
    draw_crystal_cluster(s3, CX + 17, CY - 6, scale=1)
    draw_crystal_cluster(s3, CX - 8, CY - 1, scale=0)

    # ④ 圣树林境：在 ③ 基础上左右生出两棵带垂丝的伴生龙血树幼树（成林！）+ 璀璨晶簇 + 树冠星辉
    s4 = s3.copy()
    draw_dragonblood_tree(
        s4, CX - 26, CY - 2, trunk_h=10, trunk_w=1, crown_rx=11, crown_ry=4, num_branches=5,
        seed=23, with_shrine=False, willow_len=6, willow_glow=True,
    )
    draw_dragonblood_tree(
        s4, CX + 26, CY, trunk_h=9, trunk_w=1, crown_rx=10, crown_ry=4, num_branches=5,
        seed=37, with_shrine=False, willow_len=5, willow_glow=True,
    )
    draw_crystal_cluster(s4, CX - 15, CY + 3, scale=1)
    draw_crystal_cluster(s4, CX + 15, CY + 4, scale=1)
    # 额外非对称点缀：沙漠红石块、伴生幼龙血树与发光沙地灌木
    draw_dragonblood_tree(s4, CX + 30, CY + 8, trunk_h=12, trunk_w=2, crown_rx=11, crown_ry=5, num_branches=4, seed=91, willow_len=7)
    draw_crystal_cluster(s4, CX - 32, CY + 6, scale=1)
    draw_lush_canopy(s4, CX - 22, CY + 12, 7, 4, seed=92)
    draw_lush_canopy(s4, CX + 18, CY + 14, 6, 3, seed=93)
    draw_star_sparkle(s4, CX, CY - 61, C_GOLD_H)
    draw_star_sparkle(s4, CX - 23, CY - 42, C_WATER_P)
    draw_star_sparkle(s4, CX + 24, CY - 40, C_GOLD_H)

    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate((s1, s2, s3, s4), start=1):
        im.save(out_dir / f"stage_{idx}.png")

    base_url = "/assets/landmarks/desert/dragonblood-mesa"
    meta = {
        "id": "dragonblood-mesa",
        "name": "塔法龙血树圣丘",
        "subtitle": "岩缝萌芽 → 幼树抽枝 → 参天古树 → 圣树林境",
        "theme": "desert",
        "medium": "sand",
        "category": "nature",
        "logicalWidth": W,
        "logicalHeight": H,
        "anchorX": CX,
        "anchorY": CY,
        "footprintRadius": 0.28,
        "sourceTag": "unified-4stage-organic",
        "stages": [
            {"stage": 1, "label": "岩缝萌芽", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
            {
                "stage": 2,
                "label": "幼树抽枝",
                "minRichness": 0.28,
                "src": f"{base_url}/stage_2.png",
                "glows": [{"dx": -13, "dy": -9, "color": "#efc247"}],
            },
            {
                "stage": 3,
                "label": "参天古树",
                "minRichness": 0.58,
                "src": f"{base_url}/stage_3.png",
                "glows": [
                    {"dx": 0, "dy": -19, "color": "#fff0a0"},
                    {"dx": -19, "dy": -12, "color": "#efc247"},
                    {"dx": 18, "dy": -10, "color": "#efc247"},
                ],
            },
            {
                "stage": 4,
                "label": "圣树林境",
                "minRichness": 0.82,
                "src": f"{base_url}/stage_4.png",
                "glows": [
                    {"dx": 0, "dy": -62, "color": "#fff0a0"},
                    {"dx": 0, "dy": -19, "color": "#fff0a0"},
                    {"dx": -16, "dy": -2, "color": "#efc247"},
                    {"dx": 16, "dy": -1, "color": "#efc247"},
                    {"dx": -22, "dy": -44, "color": "#c2e8fa"},
                ],
                "animFx": [
                    {"type": "fireflies", "dx": 0, "dy": -30, "rx": 32, "ry": 18, "count": 8, "color": "#fff0a0"},
                ],
            },
        ],
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


# ============================================================================
# 2. 黄金大金字塔：古沙界碑 → 阶梯祭坛 → 黄金金字塔 → 太阳神殿
#    4 阶共享同一底面中心 (CX=50, CY=72)，同一砖石砌筑着色语言！
# ============================================================================
def craft_great_pyramid(out_dir: Path) -> dict:
    W = H = 100
    CX, CY = 50, 74

    # ① 古沙界碑：沙埋方石基台 + 四角界石 + 中央黄金顶方尖碑
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s1, CX, CY, 22, 11, seed=31)
    draw_iso_masonry_tier(s1, CX, CY, 20, 10, 3, seed=1)
    for sx, sy in ((CX - 12, CY - 3), (CX + 12, CY - 3), (CX, CY + 3), (CX, CY - 9)):
        draw_iso_masonry_tier(s1, sx, sy, 2, 1, 2, seed=sx)
    draw_obelisk(s1, CX, CY - 3, h=15, gold_top=True)

    # ② 阶梯祭坛：四层平顶阶梯石台 + 祭坛石门 + 顶坛圣火
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s2, CX, CY, 30, 15, seed=31)
    draw_iso_masonry_tier(s2, CX, CY, 28, 14, 5, seed=1)
    draw_iso_masonry_tier(s2, CX, CY - 5, 22, 11, 5, seed=2)
    draw_iso_masonry_tier(s2, CX, CY - 10, 16, 8, 5, seed=3)
    draw_iso_masonry_tier(s2, CX, CY - 15, 10, 5, 4, seed=4)
    # 祭坛右前石门
    draw_iso_masonry_tier(s2, CX + 11, CY + 5, 5, 3, 7, seed=9)
    for dy in range(5):
        for dx in range(-1, 2):
            put(s2, CX + 11 + dx, CY + 6 - dy, C_SHAD_D)
    draw_brazier(s2, CX, CY - 20, lit=True)
    draw_brazier(s2, CX + 6, CY + 9, lit=False)
    draw_brazier(s2, CX + 17, CY + 4, lit=False)

    # ③ 黄金金字塔：9 层宏伟阶梯金字塔 + 璀璨黄金顶 + 雕花门廊 + 双圣火盆
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s3, CX, CY, 40, 20, seed=31)
    tiers = 9
    cur_y = CY
    for i in range(tiers):
        rx = max(3, int(round(38 - i * 4.1)))
        ry = max(2, int(round(rx * 0.5)))
        h = 4 if i < 7 else 5
        is_gold = i >= 7
        draw_iso_masonry_tier(s3, CX, cur_y, rx, ry, h, seed=i + 1, gold=is_gold)
        cur_y -= h
    # 黄金尖顶
    for dy in range(4):
        for dx in range(-(3 - dy), 4 - dy):
            put(s3, CX + dx, cur_y - dy, C_GOLD_H if dx <= 0 else C_GOLD_M)
    # 右前宏伟神庙入口门廊
    draw_iso_masonry_tier(s3, CX + 14, CY + 8, 6, 3, 9, seed=15)
    for dy in range(6):
        for dx in range(-2, 3):
            put(s3, CX + 14 + dx, CY + 9 - dy, C_SHAD_D)
    draw_brazier(s3, CX + 8, CY + 13, lit=True)
    draw_brazier(s3, CX + 21, CY + 6, lit=True)

    # ④ 太阳神殿：在 ③ 基础上新增左侧同画风守护副金字塔 + 右侧双黄金方尖碑 + 圣火神道 + 日冕星芒
    s4 = s3.copy()
    # 左侧守护副金字塔（完全一致的砖石质感）
    sub_cx, sub_cy = CX - 30, CY + 9
    draw_sand_skirt(s4, sub_cx, sub_cy, 13, 6, seed=77)
    sy_cur = sub_cy
    for i in range(4):
        srx = max(2, 12 - i * 3)
        sry = max(1, srx // 2)
        draw_iso_masonry_tier(s4, sub_cx, sy_cur, srx, sry, 3, seed=40 + i, gold=(i == 3))
        sy_cur -= 3
    put(s4, sub_cx, sy_cur - 1, C_GOLD_H)
    # 右侧黄金方尖碑
    draw_obelisk(s4, CX + 34, CY + 4, h=14, gold_top=True)
    # 前方神道圣火
    draw_brazier(s4, CX - 6, CY + 17, lit=True)
    draw_brazier(s4, CX + 27, CY + 10, lit=True)
    # 塔尖日冕星芒
    draw_star_sparkle(s4, CX, cur_y - 6, C_GOLD_H)
    draw_star_sparkle(s4, CX - 12, cur_y + 4, C_WATER_P)
    draw_star_sparkle(s4, CX + 12, cur_y + 4, C_GOLD_H)

    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate((s1, s2, s3, s4), start=1):
        im.save(out_dir / f"stage_{idx}.png")

    base_url = "/assets/landmarks/desert/great-pyramid"
    meta = {
        "id": "great-pyramid",
        "name": "黄金大金字塔",
        "subtitle": "古沙界碑 → 阶梯祭坛 → 黄金金字塔 → 太阳神殿",
        "theme": "desert",
        "medium": "sand",
        "category": "wonder",
        "logicalWidth": W,
        "logicalHeight": H,
        "anchorX": CX,
        "anchorY": CY,
        "footprintRadius": 0.25,
        "sourceTag": "unified-4stage-organic",
        "stages": [
            {"stage": 1, "label": "古沙界碑", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
            {
                "stage": 2,
                "label": "阶梯祭坛",
                "minRichness": 0.28,
                "src": f"{base_url}/stage_2.png",
                "glows": [{"dx": 0, "dy": -24, "color": "#efc247"}],
            },
            {
                "stage": 3,
                "label": "黄金金字塔",
                "minRichness": 0.58,
                "src": f"{base_url}/stage_3.png",
                "glows": [
                    {"dx": 8, "dy": 8, "color": "#efc247"},
                    {"dx": 21, "dy": 1, "color": "#efc247"},
                ],
            },
            {
                "stage": 4,
                "label": "太阳神殿",
                "minRichness": 0.82,
                "src": f"{base_url}/stage_4.png",
                "glows": [
                    {"dx": 0, "dy": -45, "color": "#fff0a0"},
                    {"dx": -6, "dy": 12, "color": "#efc247"},
                    {"dx": 27, "dy": 5, "color": "#efc247"},
                    {"dx": 34, "dy": -12, "color": "#fff0a0"},
                ],
                "animFx": [
                    {"type": "drifting_clouds", "dx": 0, "dy": -52, "span": 46, "count": 2},
                ],
            },
        ],
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


# ============================================================================
# 3. 月牙绿洲圣殿：荒漠泉眼 → 棕榈泉驿 → 月牙圣殿 → 星海椰林园林
#    4 阶共享同一底面中心 (CX=52, CY=74)，同一青瓷穹顶+象牙石壁+碧蓝月牙池画风！
# ============================================================================
def craft_crescent_oasis(out_dir: Path) -> dict:
    W = H = 104
    CX, CY = 52, 76

    # ① 荒漠泉眼：嵌地碧蓝小泉 + 沙石圈 + 泉边嫩芦苇与陶罐
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s1, CX, CY, 19, 10, seed=55)
    draw_iso_pool(s1, CX, CY, rx=14, ry=7, crescent=False)
    for rx_off, ry_off in ((-13, 0), (-10, -4), (11, -3), (9, 3), (-6, 5)):
        put(s1, CX + rx_off, CY + ry_off, C_LEAF_D)
        put(s1, CX + rx_off, CY + ry_off - 1, C_LEAF_L)
        put(s1, CX + rx_off + 1, CY + ry_off - 2, C_LEAF_H)
        put(s1, CX + rx_off - 1, CY + ry_off - 2, C_LEAF_M)
    draw_iso_masonry_tier(s1, CX + 8, CY - 5, 2, 1, 3, seed=61)

    # ② 棕榈泉驿：拓宽月牙池 + 铺石小庭院 + 2 棵弯干椰枣树 + 单穹顶象牙白驿亭
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s2, CX, CY, 29, 15, seed=55)
    draw_iso_masonry_tier(s2, CX, CY, 27, 14, 3, seed=12)
    draw_iso_pool(s2, CX - 8, CY + 1, rx=12, ry=6, crescent=True)
    # 右后方单穹顶凉亭
    px_c, py_c = CX + 8, CY - 5
    draw_iso_masonry_tier(s2, px_c, py_c, 11, 6, 12, seed=21, ivory=True)
    # 拱门暗影与暖灯
    for dy in range(6):
        for dx in range(-2, 3):
            put(s2, px_c - 4 + dx, py_c + 1 - dy, C_SHAD_D)
    put(s2, px_c - 4, py_c - 3, C_GOLD_H)
    draw_celadon_dome(s2, px_c, py_c - 15, rx=8, ry=6, gold_finial=True)
    draw_palm(s2, CX - 19, CY - 3, lean=-1, height=16)
    draw_palm(s2, CX + 19, CY + 2, lean=1, height=13)

    # ③ 月牙圣殿：宏伟铺石庭院 + 宽阔月牙泉池 + 双青瓷穹顶拱廊圣殿 + 3 棵高大椰枣树
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s3, CX, CY, 40, 20, seed=55)
    draw_iso_masonry_tier(s3, CX, CY, 38, 19, 4, seed=12)
    draw_iso_pool(s3, CX - 11, CY + 3, rx=16, ry=8, crescent=True)
    # 左翼副殿 + 青瓷小穹顶
    draw_iso_masonry_tier(s3, CX - 11, CY - 10, 10, 5, 13, seed=25, ivory=True)
    draw_celadon_dome(s3, CX - 11, CY - 25, rx=7, ry=5, gold_finial=True)
    # 中央主殿 + 拱廊 + 大青瓷穹顶
    draw_iso_masonry_tier(s3, CX + 7, CY - 8, 16, 8, 16, seed=28, ivory=True)
    # 三连拱门与暖金廊灯（居中嵌在主殿左前立面）
    for arch_x in (-6, -2, 2):
        for dy in range(6):
            for dx in range(-1, 2):
                put(s3, CX + 1 + arch_x + dx, CY - 3 - dy, C_SHAD_D)
        put(s3, CX + 1 + arch_x, CY - 7, C_GOLD_H)
    # 屋顶露台女儿墙
    draw_iso_masonry_tier(s3, CX + 7, CY - 24, 12, 6, 3, seed=29, ivory=True)
    draw_celadon_dome(s3, CX + 7, CY - 30, rx=11, ry=9, gold_finial=True)
    # 右前侧观景回廊
    draw_iso_masonry_tier(s3, CX + 22, CY - 1, 9, 5, 10, seed=32, ivory=True)
    for dy in range(5):
        for dx in range(-2, 3):
            put(s3, CX + 22 + dx, CY + 2 - dy, C_SHAD_D)
    put(s3, CX + 22, CY - 2, C_GOLD_H)
    # 3 棵繁茂椰枣树
    draw_palm(s3, CX - 26, CY - 4, lean=-1, height=19)
    draw_palm(s3, CX - 6, CY - 24, lean=-1, height=17)
    draw_palm(s3, CX + 13, CY + 9, lean=1, height=15)

    # ④ 星海椰林园林：在 ③ 基础上长成 5 棵椰林环绕 + 池面漂浮金莲河灯 + 庭院火盆 + 穹顶星辉
    s4 = s3.copy()
    draw_palm(s4, CX - 34, CY + 4, lean=-1, height=15)
    draw_palm(s4, CX + 32, CY + 5, lean=1, height=16)
    # 月牙池面漂浮金莲河灯与星澜水光
    for lx, ly in ((CX - 16, CY + 3), (CX - 7, CY + 6), (CX - 20, CY + 0)):
        put(s4, lx, ly, C_GOLD_H)
        put(s4, lx - 1, ly, C_GOLD_M)
        put(s4, lx + 1, ly, C_GOLD_M)
        put(s4, lx, ly + 1, C_WATER_P)
    draw_brazier(s4, CX + 2, CY + 13, lit=True)
    draw_brazier(s4, CX + 26, CY + 8, lit=True)
    draw_star_sparkle(s4, CX + 7, CY - 44, C_GOLD_H)
    draw_star_sparkle(s4, CX - 11, CY - 34, C_WATER_P)
    draw_star_sparkle(s4, CX + 24, CY - 22, C_GOLD_H)

    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate((s1, s2, s3, s4), start=1):
        im.save(out_dir / f"stage_{idx}.png")

    base_url = "/assets/landmarks/desert/crescent-oasis"
    meta = {
        "id": "crescent-oasis",
        "name": "月牙绿洲圣殿",
        "subtitle": "荒漠泉眼 → 棕榈泉驿 → 月牙圣殿 → 星海椰林园林",
        "theme": "desert",
        "medium": "sand",
        "category": "sanctuary",
        "logicalWidth": W,
        "logicalHeight": H,
        "anchorX": CX,
        "anchorY": CY,
        "footprintRadius": 0.25,
        "sourceTag": "unified-4stage-organic",
        "stages": [
            {
                "stage": 1,
                "label": "荒漠泉眼",
                "minRichness": 0.0,
                "src": f"{base_url}/stage_1.png",
                "glows": [{"dx": -2, "dy": -1, "color": "#c2e8fa"}],
            },
            {
                "stage": 2,
                "label": "棕榈泉驿",
                "minRichness": 0.28,
                "src": f"{base_url}/stage_2.png",
                "glows": [{"dx": 4, "dy": -8, "color": "#efc247"}],
            },
            {
                "stage": 3,
                "label": "月牙圣殿",
                "minRichness": 0.58,
                "src": f"{base_url}/stage_3.png",
                "glows": [
                    {"dx": 4, "dy": -6, "color": "#efc247"},
                    {"dx": 22, "dy": -2, "color": "#efc247"},
                ],
            },
            {
                "stage": 4,
                "label": "星海园林",
                "minRichness": 0.82,
                "src": f"{base_url}/stage_4.png",
                "glows": [
                    {"dx": 7, "dy": -44, "color": "#fff0a0"},
                    {"dx": -16, "dy": 3, "color": "#fff0a0"},
                    {"dx": -7, "dy": 6, "color": "#efc247"},
                    {"dx": 2, "dy": 9, "color": "#efc247"},
                ],
                "animFx": [
                    {"type": "fireflies", "dx": -10, "dy": 0, "rx": 24, "ry": 12, "count": 6, "color": "#c2e8fa"},
                ],
            },
        ],
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


# ============================================================================
# 4. 沙海风帆舟港（《沙贝》+《风之旅人》风）：孤立沙桅 → 沙舟泊岸 → 扬帆沙海港 → 星辉浮沙舰
# ============================================================================
def draw_banner_flag(img: Image.Image, x: int, y: int, length: int = 8, height: int = 4, teal: bool = False) -> None:
    """绘制随风飘扬的《风之旅人》风像素长布幔"""
    c_hi = C_WATER_H if teal else C_CLOTH_H
    c_md = C_WATER_M if teal else C_CLOTH_M
    c_dk = C_WATER_D if teal else C_CLOTH_D
    for i in range(length):
        wave = int(round(math.sin(i * 0.75) * 1.1))
        h_cur = max(1, height - (i // max(2, length // 2)))
        for dy in range(h_cur):
            c = c_hi if dy == 0 else (c_md if dy < h_cur - 1 else c_dk)
            put(img, x + i, y + dy + wave, c)


def draw_sand_boat_hull(img: Image.Image, cx: int, cy: int, length: int = 26, beam: int = 9, depth: int = 6) -> None:
    """绘制 2:1 等距流线木质沙舟船体（斜向停泊于沙丘浪尖）"""
    for h_i in range(depth):
        t_h = h_i / max(1, depth - 1)
        cur_len = int(round(length * (0.72 + 0.28 * t_h)))
        cur_beam = max(3, int(round(beam * (0.65 + 0.35 * t_h))))
        for s in range(-cur_len // 2, cur_len // 2 + 1):
            u = s / max(1, cur_len / 2)  # -1(船尾)..+1(船首)
            # 船首尖翘
            prow_lift = int(round(max(0, u - 0.3) * 5))
            w_here = max(1, int(round(cur_beam * math.sqrt(max(0.0, 1 - u * u * 0.92)))))
            bx = cx + s
            by = cy + int(round(s * 0.42)) - h_i - prow_lift
            for w_i in range(-w_here, w_here + 1):
                px = bx + w_i
                py = by - int(round(w_i * 0.42))
                if h_i == depth - 1 and abs(w_i) < w_here - 1:
                    # 甲板浅木纹
                    c = C_SAND_H if (s + w_i) % 3 != 0 else C_SAND_L
                elif w_i < 0:
                    c = C_ROCK_L if h_i % 2 == 0 else C_ROCK_M
                else:
                    c = C_ROCK_D if h_i < depth - 1 else C_SAND_M
                put(img, px, py, c)


def draw_billowing_sail(img: Image.Image, mx: int, top_y: int, w: int, h: int, red_trim: bool = True) -> None:
    """绘制饱满鼓风的沙舟大帆"""
    # 桅杆
    for dy in range(h + 8):
        put(img, mx, top_y + dy, C_ROCK_D)
        put(img, mx - 1, top_y + dy, C_ROCK_L)
    # 帆布（带弧形鼓风层次）
    for dy in range(h):
        v = dy / max(1, h)
        bulge = int(round(math.sin(v * math.pi) * 4))
        span = max(3, int(round(w * (0.35 + 0.65 * math.sin(v * math.pi * 0.85 + 0.25)))))
        for dx in range(-span // 2, span + bulge):
            px = mx + dx
            py = top_y + 2 + dy
            if red_trim and (dy <= 2 or dy >= h - 3):
                c = C_CLOTH_H if dx < span // 2 else C_CLOTH_M
            elif dx < span * 0.35:
                c = C_IVORY_H
            elif dx < span * 0.72:
                c = C_IVORY_M
            else:
                c = C_IVORY_D
            put(img, px, py, c)


def craft_sand_sailboat_dock(out_dir: Path) -> dict:
    W = H = 104
    CX, CY = 52, 76

    # ① 孤立沙桅：低矮木栈石基 + 斜插桅杆 + 飘动朱红风帆布条 + 木箱
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s1, CX, CY, 19, 10, seed=91)
    draw_iso_masonry_tier(s1, CX, CY, 17, 9, 3, seed=91)
    for dy in range(18):
        ox = dy // 6
        put(s1, CX - 2 + ox, CY - 3 - dy, C_ROCK_M)
        put(s1, CX - 1 + ox, CY - 3 - dy, C_ROCK_D)
    draw_banner_flag(s1, CX + 2, CY - 20, length=11, height=4, teal=False)
    draw_iso_masonry_tier(s1, CX + 7, CY - 2, 3, 2, 3, seed=92)

    # ② 沙舟泊岸：扩建木质泊岸栈桥 + 停泊木质沙舟船体 + 桅杆飘旗 + 码灯
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s2, CX, CY, 29, 15, seed=91)
    draw_iso_masonry_tier(s2, CX - 10, CY - 3, 14, 7, 5, seed=93)
    draw_sand_boat_hull(s2, CX + 6, CY + 2, length=24, beam=7, depth=5)
    for dy in range(18):
        put(s2, CX + 5, CY - 3 - dy, C_ROCK_L)
        put(s2, CX + 6, CY - 3 - dy, C_ROCK_D)
    draw_banner_flag(s2, CX + 7, CY - 20, length=10, height=4, teal=True)
    draw_brazier(s2, CX - 14, CY - 8, lit=True)

    # ③ 扬帆沙海港：完整砂岩码头堡垒 + 宏大沙舟 + 鼓风赤金大帆 + 货物棚与暖灯
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s3, CX, CY, 38, 19, seed=91)
    draw_iso_masonry_tier(s3, CX - 15, CY - 5, 16, 8, 7, seed=94)
    # 码头小瞭望亭 + 红白遮阳棚
    draw_iso_masonry_tier(s3, CX - 18, CY - 12, 8, 4, 8, seed=95, ivory=True)
    for dx in range(-8, 9):
        for dy in range(-4, 1):
            if abs(dx) / 9 + abs(dy) / 5 <= 1.0:
                put(s3, CX - 18 + dx, CY - 21 + dy, C_CLOTH_H if (dx // 2) % 2 == 0 else C_IVORY_H)
    draw_sand_boat_hull(s3, CX + 7, CY + 3, length=32, beam=9, depth=7)
    draw_billowing_sail(s3, CX + 6, CY - 34, w=16, h=24, red_trim=True)
    draw_banner_flag(s3, CX + 7, CY - 37, length=11, height=3, teal=True)
    draw_brazier(s3, CX - 7, CY - 8, lit=True)
    draw_brazier(s3, CX - 24, CY - 2, lit=True)

    # ④ 星辉浮沙舰：在 ③ 基础上增设前副帆 + 船首金翼 + 码头高塔星光航标 + 漂浮星尘
    s4 = s3.copy()
    draw_billowing_sail(s4, CX + 19, CY - 22, w=10, h=15, red_trim=False)
    # 船首金色飞翼饰件
    for i in range(6):
        put(s4, CX + 22 + i, CY + 2 - i // 2, C_GOLD_H)
        put(s4, CX + 22 + i, CY + 3 - i // 2, C_GOLD_M)
    # 码头航标柱 + 星光
    draw_obelisk(s4, CX - 28, CY - 4, h=14, gold_top=True)
    draw_star_sparkle(s4, CX + 6, CY - 40, C_GOLD_H)
    draw_star_sparkle(s4, CX - 28, CY - 22, C_WATER_P)
    draw_star_sparkle(s4, CX + 24, CY - 26, C_GOLD_H)

    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate((s1, s2, s3, s4), start=1):
        im.save(out_dir / f"stage_{idx}.png")

    base_url = "/assets/landmarks/desert/sand-sailboat-dock"
    meta = {
        "id": "sand-sailboat-dock",
        "name": "沙海风帆舟港",
        "subtitle": "孤立沙桅 → 沙舟泊岸 → 扬帆沙海港 → 星辉浮沙舰",
        "theme": "desert",
        "medium": "sand",
        "category": "wonder",
        "logicalWidth": W,
        "logicalHeight": H,
        "anchorX": CX,
        "anchorY": CY,
        "footprintRadius": 0.25,
        "sourceTag": "unified-4stage-organic",
        "stages": [
            {"stage": 1, "label": "孤立沙桅", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
            {
                "stage": 2,
                "label": "沙舟泊岸",
                "minRichness": 0.28,
                "src": f"{base_url}/stage_2.png",
                "glows": [{"dx": -14, "dy": -12, "color": "#efc247"}],
            },
            {
                "stage": 3,
                "label": "扬帆沙海港",
                "minRichness": 0.58,
                "src": f"{base_url}/stage_3.png",
                "glows": [
                    {"dx": -7, "dy": -12, "color": "#efc247"},
                    {"dx": -24, "dy": -6, "color": "#efc247"},
                ],
            },
            {
                "stage": 4,
                "label": "星辉浮沙舰",
                "minRichness": 0.82,
                "src": f"{base_url}/stage_4.png",
                "glows": [
                    {"dx": 6, "dy": -40, "color": "#fff0a0", "isBeacon": True},
                    {"dx": -28, "dy": -22, "color": "#c2e8fa"},
                    {"dx": 24, "dy": -26, "color": "#fff0a0"},
                ],
            },
        ],
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


# ============================================================================
# 5. 三柱星辉回廊（《纪念碑谷》+《星露谷》风）：孤立残柱 → 三柱合围 → 几何拱廊 → 悬浮星棱坛
# ============================================================================
def draw_monument_pillar(img: Image.Image, cx: int, cy: int, h: int, lit_runes: bool = False) -> None:
    """绘制《纪念碑谷》风精致砂岩几何石柱"""
    draw_iso_masonry_tier(img, cx, cy, 5, 3, 3, seed=cx, ivory=True)
    for dy in range(h):
        for dx in range(-3, 4):
            if dx < 0:
                c = C_IVORY_H if dx == -3 else C_IVORY_M
            elif dx == 0:
                c = C_SAND_P
            else:
                c = C_IVORY_D if dx < 3 else C_SAND_M
            if lit_runes and dx == 0 and dy % 4 == 2 and 2 < dy < h - 2:
                c = C_WATER_P
            put(img, cx + dx, cy - 3 - dy, c)
    # 柱顶金帽
    draw_iso_masonry_tier(img, cx, cy - 3 - h, 5, 3, 2, seed=cx + 9, gold=lit_runes, ivory=not lit_runes)


def craft_monument_triad(out_dir: Path) -> dict:
    W = H = 100
    CX, CY = 50, 74

    # ① 孤立残柱：小阶梯石盘 + 1 根独立纪念碑谷风石柱
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s1, CX, CY, 20, 10, seed=101)
    draw_iso_masonry_tier(s1, CX, CY, 18, 9, 3, seed=101, ivory=True)
    draw_monument_pillar(s1, CX, CY - 3, h=16, lit_runes=False)

    # ② 三柱合围：双层阶梯广场 + 三角排布三根几何石柱（《星露谷》三柱祭坛致敬）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s2, CX, CY, 29, 15, seed=101)
    draw_iso_masonry_tier(s2, CX, CY, 27, 14, 4, seed=101, ivory=True)
    draw_iso_masonry_tier(s2, CX, CY - 4, 19, 10, 3, seed=102, ivory=True)
    draw_monument_pillar(s2, CX, CY - 14, h=20, lit_runes=False)
    draw_monument_pillar(s2, CX - 13, CY - 4, h=16, lit_runes=False)
    draw_monument_pillar(s2, CX + 13, CY - 4, h=16, lit_runes=False)

    # ③ 几何拱廊：三柱升华连成《纪念碑谷》风错位拱门石廊 + 中央日晷圆台 + 点亮青蓝符文
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s3, CX, CY, 36, 18, seed=101)
    draw_iso_masonry_tier(s3, CX, CY, 34, 17, 4, seed=101, ivory=True)
    draw_iso_masonry_tier(s3, CX, CY - 4, 24, 12, 4, seed=102, ivory=True)
    # 中心水镜小圆池
    draw_iso_pool(s3, CX, CY - 8, rx=9, ry=4, crescent=False)
    # 后柱 + 左右柱
    draw_monument_pillar(s3, CX, CY - 18, h=28, lit_runes=True)
    draw_monument_pillar(s3, CX - 17, CY - 7, h=22, lit_runes=True)
    draw_monument_pillar(s3, CX + 17, CY - 7, h=22, lit_runes=True)
    # 顶部几何连廊横梁（连接后柱与左右柱）
    for side in (-1, 1):
        for s in range(18):
            u = s / 17
            bx = int(round(CX + side * 17 * u))
            by = int(round((CY - 46) + 14 * u))
            for dy in range(4):
                put(s3, bx, by + dy, C_IVORY_H if dy == 0 else (C_IVORY_M if dy < 3 else C_SAND_M))
    draw_brazier(s3, CX - 10, CY + 5, lit=True)
    draw_brazier(s3, CX + 10, CY + 5, lit=True)

    # ④ 悬浮星棱坛：在 ③ 中央悬浮发光青金双锥星棱晶 + 旋转星环 + 顶部金仪
    s4 = s3.copy()
    # 悬浮双锥菱形星棱晶（居中悬浮于三柱之间）
    pcx, pcy = CX, CY - 30
    for dy in range(-9, 10):
        hw = max(0, 6 - abs(dy) * 6 // 9)
        for dx in range(-hw, hw + 1):
            c = C_WATER_P if dx < 0 else (C_GOLD_H if dx == 0 else C_WATER_L)
            put(s4, pcx + dx, pcy + dy, c)
    # 环绕棱晶的星辉金环
    for deg in range(0, 360, 12):
        rad = math.radians(deg)
        rx_p = int(round(math.cos(rad) * 12))
        ry_p = int(round(math.sin(rad) * 4))
        put(s4, pcx + rx_p, pcy + ry_p, C_GOLD_H if ry_p >= 0 else C_GOLD_L)
    draw_star_sparkle(s4, CX, CY - 53, C_GOLD_H)
    draw_star_sparkle(s4, CX - 17, CY - 36, C_WATER_P)
    draw_star_sparkle(s4, CX + 17, CY - 36, C_WATER_P)

    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate((s1, s2, s3, s4), start=1):
        im.save(out_dir / f"stage_{idx}.png")

    base_url = "/assets/landmarks/desert/monument-triad"
    meta = {
        "id": "monument-triad",
        "name": "三柱星辉回廊",
        "subtitle": "孤立残柱 → 三柱合围 → 几何拱廊 → 悬浮星棱坛",
        "theme": "desert",
        "medium": "sand",
        "category": "wonder",
        "logicalWidth": W,
        "logicalHeight": H,
        "anchorX": CX,
        "anchorY": CY,
        "footprintRadius": 0.24,
        "sourceTag": "unified-4stage-organic",
        "stages": [
            {"stage": 1, "label": "孤立残柱", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
            {"stage": 2, "label": "三柱合围", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
            {
                "stage": 3,
                "label": "几何拱廊",
                "minRichness": 0.58,
                "src": f"{base_url}/stage_3.png",
                "glows": [
                    {"dx": -10, "dy": 1, "color": "#efc247"},
                    {"dx": 10, "dy": 1, "color": "#efc247"},
                    {"dx": 0, "dy": -32, "color": "#c2e8fa"},
                ],
            },
            {
                "stage": 4,
                "label": "悬浮星棱坛",
                "minRichness": 0.82,
                "src": f"{base_url}/stage_4.png",
                "glows": [
                    {"dx": 0, "dy": -30, "color": "#c2e8fa", "isBeacon": True},
                    {"dx": 0, "dy": -53, "color": "#fff0a0"},
                    {"dx": -17, "dy": -36, "color": "#c2e8fa"},
                    {"dx": 17, "dy": -36, "color": "#c2e8fa"},
                ],
            },
        ],
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


# ============================================================================
# 6. 风蚀砂岩古城（《法老王》等距城建风）：泥砖哨塔 → 阶梯土楼 → 穹顶古城 → 灯火商都
# ============================================================================
def draw_warm_window(img: Image.Image, x: int, y: int, lit: bool = True) -> None:
    c = C_GOLD_H if lit else C_SHAD_D
    put(img, x, y, c)
    put(img, x, y + 1, C_GOLD_M if lit else C_SHAD_D)


def craft_sandstone_citadel(out_dir: Path) -> dict:
    W = H = 104
    CX, CY = 52, 76

    # ① 泥砖哨塔：砂岩小基台 + 单座泥砖方塔 + 小旗
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s1, CX, CY, 19, 10, seed=121)
    draw_iso_masonry_tier(s1, CX, CY, 17, 9, 3, seed=121)
    draw_iso_masonry_tier(s1, CX, CY - 3, 8, 4, 15, seed=122)
    draw_warm_window(s1, CX - 3, CY - 12, lit=False)
    draw_warm_window(s1, CX + 3, CY - 12, lit=False)
    draw_banner_flag(s1, CX + 1, CY - 23, length=7, height=3, teal=False)

    # ② 阶梯土楼：扩建台基 + 3 栋错落阶梯平顶土屋 + 集市朱红彩棚
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s2, CX, CY, 29, 15, seed=121)
    draw_iso_masonry_tier(s2, CX, CY, 27, 14, 4, seed=121)
    # 后方主塔楼
    draw_iso_masonry_tier(s2, CX - 2, CY - 8, 11, 6, 18, seed=122)
    draw_warm_window(s2, CX - 5, CY - 19, lit=True)
    draw_warm_window(s2, CX + 2, CY - 19, lit=True)
    # 左侧阶梯民居
    draw_iso_masonry_tier(s2, CX - 14, CY - 1, 9, 5, 11, seed=123, ivory=True)
    draw_warm_window(s2, CX - 16, CY - 6, lit=True)
    # 右前集市彩布遮阳棚
    draw_iso_masonry_tier(s2, CX + 11, CY + 2, 9, 5, 8, seed=124)
    for dx in range(-6, 7):
        for dy in range(-3, 1):
            if abs(dx) / 7 + abs(dy) / 4 <= 1.0:
                put(s2, CX + 11 + dx, CY - 8 + dy, C_CLOTH_H if (dx // 2) % 2 == 0 else C_SAND_P)

    # ③ 穹顶砂岩古城：完整城墙门楼 + 高耸钟塔 + 青瓷小穹顶 + 错落暖窗街巷
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_skirt(s3, CX, CY, 39, 20, seed=121)
    draw_iso_masonry_tier(s3, CX, CY, 37, 19, 5, seed=121)
    # 中心高耸主钟楼 + 金顶
    draw_iso_masonry_tier(s3, CX, CY - 12, 12, 6, 26, seed=122)
    draw_celadon_dome(s3, CX, CY - 41, rx=8, ry=6, gold_finial=True)
    for wy in (-22, -30):
        draw_warm_window(s3, CX - 4, CY + wy, lit=True)
        draw_warm_window(s3, CX + 4, CY + wy, lit=True)
    # 左侧象牙阶梯商楼
    draw_iso_masonry_tier(s3, CX - 18, CY - 4, 12, 6, 15, seed=123, ivory=True)
    draw_warm_window(s3, CX - 22, CY - 11, lit=True)
    draw_warm_window(s3, CX - 14, CY - 11, lit=True)
    # 右侧砂岩长廊屋
    draw_iso_masonry_tier(s3, CX + 17, CY - 3, 12, 6, 14, seed=124)
    draw_warm_window(s3, CX + 13, CY - 10, lit=True)
    draw_warm_window(s3, CX + 21, CY - 10, lit=True)
    # 前方城门与市集彩棚
    draw_iso_masonry_tier(s3, CX, CY + 7, 10, 5, 11, seed=125)
    for dy in range(6):
        for dx in range(-2, 3):
            put(s3, CX + dx, CY + 9 - dy, C_SHAD_D)
    draw_brazier(s3, CX - 7, CY + 12, lit=True)
    draw_brazier(s3, CX + 7, CY + 12, lit=True)
    draw_banner_flag(s3, CX - 18, CY - 24, length=8, height=3, teal=False)
    draw_banner_flag(s3, CX + 18, CY - 22, length=8, height=3, teal=True)

    # ④ 灯火商都：在 ③ 基础上增建左右望楼 + 空中连廊彩旗 + 满城暖灯 + 棕榈点缀
    s4 = s3.copy()
    draw_iso_masonry_tier(s4, CX - 27, CY + 2, 7, 4, 15, seed=126)
    draw_warm_window(s4, CX - 27, CY - 8, lit=True)
    draw_iso_masonry_tier(s4, CX + 27, CY + 2, 7, 4, 15, seed=127)
    draw_warm_window(s4, CX + 27, CY - 8, lit=True)
    # 城墙挂灯串
    for lx in (-18, -10, 10, 18):
        put(s4, CX + lx, CY + 6, C_GOLD_H)
        put(s4, CX + lx, CY + 7, C_GOLD_M)
    draw_palm(s4, CX - 32, CY + 8, lean=-1, height=13)
    draw_star_sparkle(s4, CX, CY - 51, C_GOLD_H)
    draw_star_sparkle(s4, CX - 27, CY - 17, C_GOLD_H)
    draw_star_sparkle(s4, CX + 27, CY - 17, C_WATER_P)

    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate((s1, s2, s3, s4), start=1):
        im.save(out_dir / f"stage_{idx}.png")

    base_url = "/assets/landmarks/desert/sandstone-citadel"
    meta = {
        "id": "sandstone-citadel",
        "name": "风蚀砂岩古城",
        "subtitle": "泥砖哨塔 → 阶梯土楼 → 穹顶古城 → 灯火商都",
        "theme": "desert",
        "medium": "sand",
        "category": "wonder",
        "logicalWidth": W,
        "logicalHeight": H,
        "anchorX": CX,
        "anchorY": CY,
        "footprintRadius": 0.25,
        "sourceTag": "unified-4stage-organic",
        "stages": [
            {"stage": 1, "label": "泥砖哨塔", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
            {
                "stage": 2,
                "label": "阶梯土楼",
                "minRichness": 0.28,
                "src": f"{base_url}/stage_2.png",
                "glows": [{"dx": -5, "dy": -19, "color": "#efc247"}],
            },
            {
                "stage": 3,
                "label": "穹顶古城",
                "minRichness": 0.58,
                "src": f"{base_url}/stage_3.png",
                "glows": [
                    {"dx": -7, "dy": 8, "color": "#efc247"},
                    {"dx": 7, "dy": 8, "color": "#efc247"},
                    {"dx": 0, "dy": -26, "color": "#fff0a0"},
                ],
            },
            {
                "stage": 4,
                "label": "灯火商都",
                "minRichness": 0.82,
                "src": f"{base_url}/stage_4.png",
                "glows": [
                    {"dx": 0, "dy": -51, "color": "#fff0a0", "isBeacon": True},
                    {"dx": -27, "dy": -17, "color": "#efc247"},
                    {"dx": 27, "dy": -17, "color": "#c2e8fa"},
                    {"dx": 0, "dy": 6, "color": "#fff0a0"},
                ],
            },
        ],
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


# ============================================================================
# 7. 仙人掌花谷（《饥荒》+《星布谷地》风）：沙地幼球 → 柱状仙人掌丛 → 盛放冠花谷 → 萤火夜昙海
# ============================================================================
def draw_cactus_column(
    img: Image.Image,
    cx: int,
    by: int,
    h: int,
    w: int = 3,
    arms: bool = True,
    bloom: bool = False,
) -> None:
    """绘制立体纵棱像素仙人掌（带可选侧臂与绚丽顶花）"""
    for dy in range(h):
        hw = w if dy < h - 2 else max(1, w - 1)
        for dx in range(-hw, hw + 1):
            if dx < 0:
                c = C_LEAF_H if dx == -hw else C_LEAF_L
            elif dx == 0:
                c = C_LEAF_P if dy % 3 == 0 else C_LEAF_H
            else:
                c = C_LEAF_D if dx == hw else C_LEAF_M
            put(img, cx + dx, by - dy, c)
    if arms and h >= 14:
        # 左臂
        ay = by - int(h * 0.48)
        for ax in range(1, w + 5):
            put(img, cx - ax, ay, C_LEAF_L)
            put(img, cx - ax, ay + 1, C_LEAF_D)
        for dy in range(1, h // 3 + 2):
            put(img, cx - w - 4, ay - dy, C_LEAF_H)
            put(img, cx - w - 3, ay - dy, C_LEAF_M)
        # 右臂
        ay2 = by - int(h * 0.62)
        for ax in range(1, w + 5):
            put(img, cx + ax, ay2, C_LEAF_M)
            put(img, cx + ax, ay2 + 1, C_LEAF_D)
        for dy in range(1, h // 3 + 1):
            put(img, cx + w + 4, ay2 - dy, C_LEAF_L)
            put(img, cx + w + 5, ay2 - dy, C_LEAF_D)
        if bloom:
            for fx, fy in ((cx - w - 4, ay - h // 3 - 2), (cx + w + 4, ay2 - h // 3 - 1)):
                put(img, fx, fy, C_BLOOM_P)
                put(img, fx - 1, fy, C_BLOOM_M)
                put(img, fx + 1, fy, C_BLOOM_H)
    if bloom:
        # 顶冠盛开粉金仙人掌花
        ty = by - h
        for dx, dy, col in [
            (0, -2, C_GOLD_H), (-1, -1, C_BLOOM_H), (1, -1, C_BLOOM_H),
            (-2, 0, C_BLOOM_M), (2, 0, C_BLOOM_M), (0, -1, C_BLOOM_P), (0, 0, C_BLOOM_H),
        ]:
            put(img, cx + dx, ty + dy, col)


def craft_cactus_bloom_valley(out_dir: Path) -> dict:
    W = H = 100
    CX, CY = 50, 74

    # ① 沙地幼球：低矮沙岩小丘 + 2 颗圆滚滚小仙人掌球
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_organic_mesa(s1, CX, CY, rx=18, ry=9, height=5, seed=141)
    draw_cactus_column(s1, CX - 4, CY - 5, h=7, w=3, arms=False, bloom=False)
    draw_cactus_column(s1, CX + 5, CY - 4, h=5, w=2, arms=False, bloom=False)

    # ② 柱状仙人掌丛：扩宽沙岩花台 + 3 根高低错落分叉柱状仙人掌（初露花苞）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_organic_mesa(s2, CX, CY, rx=26, ry=13, height=7, seed=141)
    draw_cactus_column(s2, CX, CY - 8, h=20, w=3, arms=True, bloom=False)
    draw_cactus_column(s2, CX - 13, CY - 5, h=13, w=2, arms=False, bloom=False)
    draw_cactus_column(s2, CX + 13, CY - 4, h=15, w=2, arms=True, bloom=False)
    # 顶部初生小花苞
    put(s2, CX, CY - 29, C_BLOOM_M)
    put(s2, CX, CY - 30, C_BLOOM_H)

    # ③ 盛放冠花谷：巨型仙人掌群全面绽放绚丽粉金夏花 + 龙舌兰叶簇点缀
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_organic_mesa(s3, CX, CY, rx=33, ry=16, height=9, seed=141)
    draw_cactus_column(s3, CX, CY - 10, h=30, w=4, arms=True, bloom=True)
    draw_cactus_column(s3, CX - 17, CY - 6, h=21, w=3, arms=True, bloom=True)
    draw_cactus_column(s3, CX + 17, CY - 5, h=23, w=3, arms=True, bloom=True)
    draw_cactus_column(s3, CX - 8, CY + 1, h=12, w=2, arms=False, bloom=True)
    draw_cactus_column(s3, CX + 9, CY + 2, h=11, w=2, arms=False, bloom=True)

    # ④ 萤火夜昙海：在 ③ 基础上长成花谷盛景（外圈幼球绽花 + 漂浮暖金萤火花粉 + 发光夜昙）
    s4 = s3.copy()
    draw_cactus_column(s4, CX - 26, CY + 1, h=14, w=2, arms=False, bloom=True)
    draw_cactus_column(s4, CX + 26, CY + 2, h=13, w=2, arms=False, bloom=True)
    draw_crystal_cluster(s4, CX, CY + 4, scale=1)
    draw_star_sparkle(s4, CX, CY - 45, C_GOLD_H)
    draw_star_sparkle(s4, CX - 19, CY - 32, C_BLOOM_P)
    draw_star_sparkle(s4, CX + 20, CY - 33, C_GOLD_H)
    draw_star_sparkle(s4, CX - 12, CY - 16, C_WATER_P)

    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, im in enumerate((s1, s2, s3, s4), start=1):
        im.save(out_dir / f"stage_{idx}.png")

    base_url = "/assets/landmarks/desert/cactus-bloom-valley"
    meta = {
        "id": "cactus-bloom-valley",
        "name": "巨型仙人掌花谷",
        "subtitle": "沙地幼球 → 柱状仙人掌丛 → 盛放冠花谷 → 萤火夜昙海",
        "theme": "desert",
        "medium": "sand",
        "category": "nature",
        "logicalWidth": W,
        "logicalHeight": H,
        "anchorX": CX,
        "anchorY": CY,
        "footprintRadius": 0.24,
        "sourceTag": "unified-4stage-organic",
        "stages": [
            {"stage": 1, "label": "沙地幼球", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
            {"stage": 2, "label": "柱状仙人掌", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
            {
                "stage": 3,
                "label": "盛放冠花谷",
                "minRichness": 0.58,
                "src": f"{base_url}/stage_3.png",
                "glows": [
                    {"dx": 0, "dy": -40, "color": "#fce0e4"},
                    {"dx": -17, "dy": -28, "color": "#efc247"},
                    {"dx": 17, "dy": -29, "color": "#efc247"},
                ],
            },
            {
                "stage": 4,
                "label": "萤火夜昙海",
                "minRichness": 0.82,
                "src": f"{base_url}/stage_4.png",
                "glows": [
                    {"dx": 0, "dy": -45, "color": "#fff0a0", "isBeacon": True},
                    {"dx": -19, "dy": -32, "color": "#ffeef0"},
                    {"dx": 20, "dy": -33, "color": "#efc247"},
                    {"dx": 0, "dy": 1, "color": "#efc247"},
                ],
            },
        ],
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


def main() -> None:
    import shutil
    import sys
    sys.path.insert(0, str(Path(__file__).parent))
    from craft_batch2_v2 import build_batch2_landmarks

    pub = Path("/Users/zhl/.gemini/antigravity/scratch/lingyu/apps/web/public/assets/landmarks")
    # 清理已被热气球港替代的旧帆舟目录
    old_dock = pub / "desert/sand-sailboat-dock"
    if old_dock.exists():
        shutil.rmtree(old_dock)

    batch1 = [
        craft_great_pyramid(pub / "desert/great-pyramid"),
        craft_crescent_oasis(pub / "desert/crescent-oasis"),
        craft_dragonblood_mesa(pub / "desert/dragonblood-mesa"),
    ]
    batch2 = build_batch2_landmarks(globals(), pub)
    metas = batch1 + batch2
    (pub / "registry.json").write_text(
        json.dumps({"version": 1, "landmarks": metas}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Crafted unified 4-stage morphological evolution for {len(metas)} landmarks!")


if __name__ == "__main__":
    main()
