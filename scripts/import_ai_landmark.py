#!/usr/bin/env python3
"""
灵屿 · 混合 2.5D 体素与锁色板导入管线（import_ai_landmark.py v2）
===================================================================
核心方法论（沉淀自实机三版对比实验 V0/V1/V2）：
1. 建筑/祭坛/阶梯/底座：坚持用严格 2:1 等距程序化几何 + 地貌自然融合裙边绘制
   （100% 平行于 DioramaRenderer 2:1 地皮轴线，杜绝俯角错位与“方盒子硬摆在地皮上”的割裂感）；
2. 生物/复杂有机奇观主体：单张生成「无黑描边 3D 体素风（MagicaVoxel）」纯主体（不带底座），
   经本模块绿幕/品红幕无损抠图 + Despill + BOX 降采样 + CIE-Lab 严格锁定 8 大地貌母色板后，
   按前-中-后 2.5D 景深层叠落位到程序化底座上，并补齐台面接触阴影与底缘环境反光。

向下兼容：保留旧版 extract_ai_landmark() 接口。
"""

from __future__ import annotations

import json
import math
from collections import deque
from pathlib import Path
from PIL import Image, ImageEnhance

RGB = tuple[int, int, int]
RGBA = tuple[int, int, int, int]

# =============================================================================
# 一、8 大地貌专属母色板（严格提取自 apps/web/src/renderer/palettes.ts）
# =============================================================================
BIOME_MASTER_PALETTES: dict[str, list[str]] = {
    "lava": [
        # 玄武岩/黑曜石三面暗紫灰阶（对齐 lava top/sideL/sideR & PALETTES.basalt）
        "#171318", "#221c22", "#2c252b", "#38323b", "#493f4d", "#5b5060", "#716578", "#8e8296",
        # 火山焦岩/暗古铜过渡阶（charBark / bark）
        "#2b1715", "#4a2a24", "#6b4136", "#8a5a4a",
        # 熔岩烈焰阶（fireLeaf + lava top[2]）
        "#521212", "#6e1b18", "#a82d1d", "#d6431e", "#f06224", "#f58b33", "#ffae42", "#ffe07a", "#fff5c2",
        # 鎏金阶（gold）
        "#7a4a0c", "#a86f14", "#d49b22", "#efc247", "#fff0a0",
    ],
    "land": [
        # 沃土/原木/屋檐阶
        "#2b1715", "#4a2c1c", "#6e4428", "#7c583c", "#98704e", "#b8854f",
        # 植被绿阶（oak / pine / land top）
        "#183528", "#264a1c", "#3c6d27", "#589334", "#6fa04e", "#7eb059", "#a9d76b",
        # 石材与白墙（stone / whiteW）
        "#52525b", "#71717a", "#a1a1aa", "#c4ccd6", "#e4e9ef", "#ffffff",
        # 暖砖红/樱粉/金（wallL / sakura / gold）
        "#7a2a1e", "#a13a28", "#c4553a", "#cf7a93", "#e9a2b6", "#d49b22", "#efc247", "#fff0a0",
    ],
    "sand": [
        # 流沙与砂岩阶（sand top/side + sandB）
        "#624628", "#7a5a32", "#946f3f", "#ad854b", "#b38b52", "#cfa467", "#deb878", "#e8c78b", "#f5d9a6",
        # 红岩/原木阶
        "#4a2c1c", "#6e4428", "#93623a", "#b8854f", "#a13a28", "#c4553a",
        # 绿洲棕榈与仙人掌（palm / cactus）
        "#245435", "#367549", "#4f9960", "#74bd7c", "#a7de9e",
        # 鎏金与象牙白
        "#a86f14", "#d49b22", "#efc247", "#fff0a0", "#e4e9ef",
    ],
    "coast": [
        # 沙滩与礁岩
        "#524943", "#695d54", "#8c7252", "#a88c66", "#cfa467", "#d8c493", "#f5d9a6",
        # 浅海与浪花
        "#215673", "#3a7f9e", "#5ca8c4", "#88c7e8", "#c2e8fa", "#f2fbff",
        # 滨海草坡与棕榈
        "#3c6d27", "#589334", "#86b062", "#a9d76b",
        # 珊瑚/木构/白墙/金
        "#4a2c1c", "#6e4428", "#a13a28", "#d97a5a", "#e4e9ef", "#ffffff", "#d49b22", "#efc247",
    ],
    "water": [
        # 深浅海水与浪花（water top/side）
        "#184259", "#215673", "#2b6885", "#3a7f9e", "#3d86a3", "#4d9bb8", "#62b2cf", "#88c7e8", "#c2e8fa", "#f2fbff",
        # 海礁灰蓝
        "#384c5c", "#566c7a", "#7a8e9a", "#a2b2ba",
        # 珊瑚/巨藻/荧光生物
        "#245435", "#367549", "#4f9960", "#a13a28", "#d97a5a", "#e9a2b6", "#f58b33", "#efc247", "#fff0a0", "#a35ad1",
    ],
    "swamp": [
        # 毒沼泥土与苔绿（swamp top/side）
        "#241e2b", "#303632", "#342c3d", "#424a44", "#4b5e4c", "#5e4d69", "#6fa66a", "#84f2a8",
        # 腐木/枯骨
        "#2b1715", "#4a2a24", "#6b4136", "#b8ae98", "#d8ceb8", "#f4eede",
        # 荧光紫菇与毒孢（shroom）
        "#4e2a6e", "#763e9e", "#a35ad1", "#cf8bf5", "#f2d4ff",
        # 琥珀鬼火
        "#a86f14", "#d49b22", "#efc247", "#fff0a0",
    ],
    "ice": [
        # 冰海与冰晶阶（ice top/side + iceCrys）
        "#3d748f", "#518ca8", "#6aa0b8", "#85bad1", "#93c4d6", "#b7dce8", "#cde9f2", "#e4f4fa", "#f2fbff", "#ffffff",
        # 极地雪松与灰岩（snowPine / stone）
        "#2c484c", "#456a70", "#52525b", "#6d9299", "#71717a", "#a1a1aa",
        # 暖木屋/灯笼暖光
        "#4a2c1c", "#6e4428", "#93623a", "#a82d1d", "#d49b22", "#efc247", "#fff0a0",
    ],
    "starlight": [
        # 深空星海阶（starlight top/side + starLeaf）
        "#10152e", "#192042", "#1a2142", "#26305c", "#2c3663", "#374a8c", "#39467d",
        "#536ec2", "#6478c4", "#7d9cf0", "#b2ccff", "#eef6ff",
        # 星晶紫/银蓝（obsidian / silverB）
        "#221c2e", "#3a2e52", "#5b4680", "#8d6cc0", "#d1b5ff", "#6d7899", "#99a5c7", "#ccd6f0",
        # 星金点缀
        "#a86f14", "#d49b22", "#efc247", "#fff0a0",
    ],
}


def hex_to_rgb(h: str) -> RGB:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _rgb_to_lab(rgb: RGB) -> tuple[float, float, float]:
    def lin(c: int) -> float:
        v = c / 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    r, g, b = lin(rgb[0]), lin(rgb[1]), lin(rgb[2])
    x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047
    y = (r * 0.2126729 + g * 0.7151522 + b * 0.0721750) / 1.00000
    z = (r * 0.0193339 + g * 0.1191920 + b * 0.9503041) / 1.08883

    def f(t: float) -> float:
        return t ** (1.0 / 3.0) if t > 0.008856 else (7.787 * t) + (16.0 / 116.0)

    fx, fy, fz = f(x), f(y), f(z)
    return (116.0 * fy - 16.0, 500.0 * (fx - fy), 200.0 * (fy - fz))


def _color_dist_sq(c1: RGB, c2: RGB) -> int:
    return (c1[0] - c2[0]) ** 2 + (c1[1] - c2[1]) ** 2 + (c1[2] - c2[2]) ** 2


def _hash2(x: int, y: int, seed: int = 1) -> float:
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


# =============================================================================
# 二、色键抠图（支持绿幕 #00FF66 与品红幕 #FF00FF）+ Despill + 碎片清理
# =============================================================================
def _is_chroma_pixel(r: int, g: int, b: int, bg: RGB, chroma: str, strict: bool = False) -> bool:
    dist = math.sqrt((r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2)
    if chroma == "magenta":
        m_excess = min(r, b) - g
        if strict:
            return (m_excess > 42 and min(r, b) > 110) or dist < 55
        return (m_excess > 24 and min(r, b) > 95) or dist < 72
    # 默认 green chroma
    g_excess = g - max(r, b)
    if strict:
        return (g_excess > 42 and g > 110) or dist < 55
    return (g_excess > 24 and g > 95) or dist < 72


def remove_chroma_bg(im: Image.Image, chroma: str = "green", despill: bool = True) -> Image.Image:
    """
    无损色键抠图：
    - chroma="green"   : 适合 lava/sand/ice/starlight/water 等无绿主体（用 #00FF66 绿幕）
    - chroma="magenta" : 适合 land/swamp/coast 等含绿色植物主体（用 #FF00FF 品红幕）
    """
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()

    samples = [px[4, 4][:3], px[w - 5, 4][:3], px[4, h - 5][:3], px[w - 5, h - 5][:3]]
    bg: RGB = (
        sorted(s[0] for s in samples)[1],
        sorted(s[1] for s in samples)[1],
        sorted(s[2] for s in samples)[1],
    )

    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_push(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a < 16 or _is_chroma_pixel(r, g, b, bg, chroma, strict=False):
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_push(x, 0)
        try_push(x, h - 1)
    for y in range(h):
        try_push(0, y)
        try_push(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        if x > 0:
            try_push(x - 1, y)
        if x + 1 < w:
            try_push(x + 1, y)
        if y > 0:
            try_push(x, y - 1)
        if y + 1 < h:
            try_push(x, y + 1)

    # 清除翅膀/肢体/拱门内部的封闭色键空洞
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and _is_chroma_pixel(r, g, b, bg, chroma, strict=True):
                px[x, y] = (0, 0, 0, 0)

    # 2 轮边缘去溢色
    for _ in range(2):
        to_clear: list[tuple[int, int]] = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if (
                    px[x - 1, y][3] == 0
                    or px[x + 1, y][3] == 0
                    or px[x, y - 1][3] == 0
                    or px[x, y + 1][3] == 0
                ):
                    excess = (min(r, b) - g) if chroma == "magenta" else (g - max(r, b))
                    if excess > 10:
                        to_clear.append((x, y))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)

    if despill:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if chroma == "magenta":
                    if r > g and b > g and min(r, b) - g > 20:
                        cap = g + 20
                        px[x, y] = (min(r, cap), g, min(b, cap), a)
                else:
                    if g > max(r, b):
                        px[x, y] = (r, max(r, b), b, a)

    return im


def keep_main_components(im: Image.Image, min_ratio: float = 0.005) -> Image.Image:
    """剔除背景角落残留的孤立文字/碎点，保留主体及合理附属物"""
    w, h = im.size
    px = im.load()
    visited = bytearray(w * h)
    comps: list[list[tuple[int, int]]] = []

    for y in range(h):
        for x in range(w):
            if visited[y * w + x] or px[x, y][3] == 0:
                continue
            comp: list[tuple[int, int]] = []
            q: deque[tuple[int, int]] = deque([(x, y)])
            visited[y * w + x] = 1
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h and not visited[ny * w + nx] and px[nx, ny][3] > 0:
                        visited[ny * w + nx] = 1
                        q.append((nx, ny))
            comps.append(comp)

    if not comps:
        return im
    max_sz = max(len(c) for c in comps)
    thresh = max(12, int(max_sz * min_ratio))
    for comp in comps:
        if len(comp) < thresh:
            for x, y in comp:
                px[x, y] = (0, 0, 0, 0)
    return im


# =============================================================================
# 三、CIE-Lab 严格母色板锁定 + 干净像素网格降采样
# =============================================================================
def pixelize_and_lock_palette(
    cropped: Image.Image,
    target_w: int,
    target_h: int,
    medium: str,
    extra_palette_hex: list[str] | None = None,
    alpha_thresh: int = 165,
    sat_boost: float = 1.08,
) -> Image.Image:
    """
    将无描边体素原图按清透 NEAREST 采样并强制锁定到对应地貌母色板（CIE-Lab 感知最近邻）：
    - NEAREST 零均值模糊采样，彻底杜绝 BOX 降采样造成的“磨皮/发灰/糊感”，保持体素亮暗切面清透锐利；
    - 轻度色彩提纯（sat_boost=1.08）保住像素清透质感，避免锁定母色板后发闷；
    - 强制映射到 BIOME_MASTER_PALETTES[medium]，100% 与 DioramaRenderer 同源色温。
    """
    pal_hex = list(BIOME_MASTER_PALETTES[medium])
    if extra_palette_hex:
        pal_hex.extend(extra_palette_hex)

    small = cropped.resize((max(1, target_w), max(1, target_h)), Image.Resampling.NEAREST)
    if sat_boost != 1.0:
        r_ch, g_ch, b_ch, a_ch = small.split()
        rgb_boost = ImageEnhance.Color(Image.merge("RGB", (r_ch, g_ch, b_ch))).enhance(sat_boost)
        small = Image.merge("RGBA", (*rgb_boost.split(), a_ch))
    sw, sh = small.size
    px = small.load()

    pal_rgbs = [hex_to_rgb(h) for h in pal_hex]
    pal_labs = [_rgb_to_lab(c) for c in pal_rgbs]
    cache: dict[RGB, RGB] = {}

    def nearest_pal(rgb: RGB) -> RGB:
        if rgb in cache:
            return cache[rgb]
        L, a, b = _rgb_to_lab(rgb)
        best_i = 0
        best_d = 1e18
        for i, (pL, pa, pb) in enumerate(pal_labs):
            # 加重亮度 L 权重以保持 3D 体素三面明暗切面锐利
            d = 1.25 * (L - pL) ** 2 + (a - pa) ** 2 + (b - pb) ** 2
            if d < best_d:
                best_d = d
                best_i = i
        res = pal_rgbs[best_i]
        cache[rgb] = res
        return res

    out = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    out_px = out.load()
    for y in range(sh):
        for x in range(sw):
            r, g, b, a = px[x, y]
            if a >= alpha_thresh:
                if a < 250:
                    scale = 255.0 / max(1, a)
                    r = min(255, int(r * scale))
                    g = min(255, int(g * scale))
                    b = min(255, int(b * scale))
                mr, mg, mb = nearest_pal((r, g, b))
                out_px[x, y] = (mr, mg, mb, 255)

    # 剔除孤立 1px 外缘毛刺
    to_drop: list[tuple[int, int]] = []
    for y in range(sh):
        for x in range(sw):
            if out_px[x, y][3] == 0:
                continue
            nb = 0
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    if dx == 0 and dy == 0:
                        continue
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < sw and 0 <= ny < sh and out_px[nx, ny][3] > 0:
                        nb += 1
            if nb <= 1:
                to_drop.append((x, y))
    for x, y in to_drop:
        out_px[x, y] = (0, 0, 0, 0)

    return out


def process_voxel_subject(
    raw_path: Path,
    medium: str,
    target_h: int,
    chroma: str = "green",
    max_w: int | None = None,
    extra_palette_hex: list[str] | None = None,
    alpha_thresh: int = 145,
    *,
    pixel_step: int = 1,
) -> Image.Image:
    """
    一步处理单张无描边体素主体原图（支持已去背透明 PNG 或带色键背景的原图）-> 锁色板透明精灵。
    """
    raw = Image.open(raw_path).convert("RGBA")
    # 若四角已经是透明的（如归档后的无损透明 PNG），则跳过色键抠图直接裁剪锁色
    w, h = raw.size
    corners_a = [raw.getpixel((2, 2))[3], raw.getpixel((w - 3, 2))[3], raw.getpixel((2, h - 3))[3], raw.getpixel((w - 3, h - 3))[3]]
    if max(corners_a) < 16:
        cleaned = raw
    else:
        cleaned = remove_chroma_bg(raw, chroma=chroma, despill=True)
        cleaned = keep_main_components(cleaned)

    bbox = cleaned.getbbox()
    if not bbox:
        raise RuntimeError(f"Empty foreground in {raw_path}")
    cropped = cleaned.crop(bbox)
    cw, ch = cropped.size
    ratio = target_h / max(1, ch)
    if max_w is not None and cw * ratio > max_w:
        ratio = max_w / max(1, cw)
    tw = max(12, int(round(cw * ratio)))
    th = max(12, int(round(ch * ratio)))
    # 先按地皮的颗粒尺度采样，再用最近邻恢复逻辑尺寸。
    # 保留主体的占地与脚底锚点，避免只缩小精灵来掩盖过细纹理。
    subject = pixelize_and_lock_palette(
        cropped,
        math.ceil(tw / pixel_step),
        math.ceil(th / pixel_step),
        medium=medium,
        extra_palette_hex=extra_palette_hex,
        alpha_thresh=alpha_thresh,
    )
    return subject.resize((tw, th), Image.Resampling.NEAREST)


def seat_voxel_subject(
    ground: Image.Image,
    subject: Image.Image,
    dest: tuple[int, int],
    *,
    wet_edge: bool = False,
) -> None:
    """以主体的低处轮廓定位接触点，沿真实底色压暗地皮并染合脚底。"""
    ox, oy = dest
    gw, gh = ground.size
    sw, sh = subject.size
    ground_px = ground.load()
    subject = subject.copy()
    body = subject.load()
    shade: dict[tuple[int, int], float] = {}
    for sx in range(sw):
        gx = ox + sx
        if not 0 <= gx < gw:
            continue
        sy = next((y for y in range(sh - 1, sh * 2 // 3 - 1, -1) if body[sx, y][3]), None)
        if sy is None:
            continue
        gy = oy + sy
        if not 0 <= gy < gh:
            continue
        # 只使用已经绘制的承重点。透明处交给地块渲染器处理，
        # 避免给游动生物补出浮在水面的实心阴影。
        sample_y = min(gh - 1, gy + 1)
        land = ground_px[gx, sample_y]
        if not land[3]:
            continue
        depth = 2 + (sx // 3) % 3 if wet_edge else 2
        for d in range(depth):
            red, green, blue, alpha = body[sx, sy - d]
            if alpha:
                mix = (0.56 if wet_edge else 0.30) * (1 - d / depth)
                rgb = tuple(round(a + (b - a) * mix) for a, b in zip((red, green, blue), land[:3]))
                body[sx, sy - d] = (*rgb, alpha)
        for dx, dy, strength in ((-1, 1, 0.21), (0, 1, 0.31), (1, 1, 0.21), (0, 2, 0.15)):
            x, y = gx + dx, gy + dy
            if 0 <= x < gw and 0 <= y < gh:
                shade[x, y] = max(shade.get((x, y), 0), strength)
    for point, strength in shade.items():
        red, green, blue, alpha = ground_px[point]
        if alpha:
            ground_px[point] = (round(red * (1 - strength)), round(green * (1 - strength)), round(blue * (1 - strength)), alpha)
    ground.alpha_composite(subject, dest)


# =============================================================================
# 四、底座与地皮有机融合裙边工具集（根治“方盒子硬摆在地皮上”的割裂感！）
# =============================================================================
# 各大地貌原生裙边配色（top_hi, top_mid, side_l, side_r, accent_vein, rim_glow）
BIOME_SKIRT_STYLES: dict[str, dict[str, RGBA]] = {
    "lava": {
        "top_hi": (66, 56, 70, 255),
        "top_mid": (46, 39, 49, 255),
        "side_l": (34, 28, 36, 255),
        "side_r": (24, 19, 26, 255),
        "accent": (232, 96, 36, 255),
        "accent_hi": (252, 168, 56, 255),
        "rim_tint": (214, 67, 30, 255),
    },
    "land": {
        "top_hi": (126, 176, 89, 255),
        "top_mid": (111, 160, 78, 255),
        "side_l": (95, 142, 66, 255),
        "side_r": (72, 110, 52, 255),
        "accent": (124, 88, 60, 255),
        "accent_hi": (169, 215, 107, 255),
        "rim_tint": (92, 134, 62, 255),
    },
    "sand": {
        "top_hi": (236, 206, 146, 255),
        "top_mid": (222, 184, 120, 255),
        "side_l": (196, 154, 92, 255),
        "side_r": (164, 124, 70, 255),
        "accent": (179, 139, 82, 255),
        "accent_hi": (245, 217, 166, 255),
        "rim_tint": (207, 165, 100, 255),
    },
    "coast": {
        "top_hi": (216, 196, 147, 255),
        "top_mid": (176, 156, 118, 255),
        "side_l": (124, 112, 94, 255),
        "side_r": (88, 79, 68, 255),
        "accent": (134, 176, 98, 255),
        "accent_hi": (242, 251, 255, 255),
        "rim_tint": (110, 148, 162, 255),
    },
    "swamp": {
        "top_hi": (111, 166, 106, 255),
        "top_mid": (75, 94, 76, 255),
        "side_l": (56, 68, 58, 255),
        "side_r": (38, 44, 40, 255),
        "accent": (163, 90, 209, 255),
        "accent_hi": (132, 242, 168, 255),
        "rim_tint": (88, 126, 86, 255),
    },
    "ice": {
        "top_hi": (238, 248, 254, 255),
        "top_mid": (183, 220, 232, 255),
        "side_l": (133, 186, 209, 255),
        "side_r": (92, 148, 176, 255),
        "accent": (147, 196, 214, 255),
        "accent_hi": (255, 255, 255, 255),
        "rim_tint": (120, 180, 208, 255),
    },
    "water": {
        "top_hi": (142, 164, 174, 255),
        "top_mid": (96, 122, 134, 255),
        "side_l": (64, 96, 114, 255),
        "side_r": (44, 76, 96, 255),
        "accent": (98, 178, 207, 255),
        "accent_hi": (236, 248, 254, 255),
        "rim_tint": (77, 155, 184, 255),
    },
    "starlight": {
        "top_hi": (100, 120, 196, 255),
        "top_mid": (57, 70, 125, 255),
        "side_l": (44, 54, 99, 255),
        "side_r": (26, 33, 66, 255),
        "accent": (141, 108, 192, 255),
        "accent_hi": (238, 246, 255, 255),
        "rim_tint": (83, 110, 194, 255),
    },
}


def draw_biome_foundation_skirt(
    img: Image.Image,
    medium: str,
    cx: int,
    cy: int,
    rx: int,
    ry: int,
    thickness: int = 5,
    seed: int = 7,
    lava_fissures: bool = True,
) -> None:
    """
    在规整 2:1 建筑底座下方及四周绘制“有机自然地貌过渡裙边”，彻底打破直棱直角方盒子直接压在地皮上的割裂感！
    - 岩浆地貌：锯齿状冷却玄武岩火山岛礁 + 深入岩缝的炽热熔岩裂隙 + 外围零星火山碎岩块；
    - 陆地/流沙/冰海/毒沼/滨海/星光：自动匹配各大地貌原生土丘/沙坡/碎冰/苔丘色阶，与底层地皮无缝融合。
    """
    st = BIOME_SKIRT_STYLES[medium]
    w, h = img.size
    px = img.load()

    def put_safe(x: int, y: int, c: RGBA) -> None:
        if 0 <= x < w and 0 <= y < h:
            px[x, y] = c

    # 1. 有机阶梯岛礁主体（连贯块面 + 多频角向岩瓣，严格拒绝 1px 噪点毛边，与 DioramaRenderer 块面地形完全同源！）
    pad_x = rx + 10
    pad_y = ry + 8
    elev_map: dict[tuple[int, int], int] = {}

    for dy in range(-pad_y, pad_y + 1):
        for dx in range(-pad_x, pad_x + 1):
            # 融合 2:1 等距菱形与有机岩瓣轮廓，保留建筑朝向感同时彻底打破机器直线
            d_dia = abs(dx) / max(1.0, rx) + abs(dy) / max(1.0, ry)
            d_ell = math.hypot(dx / max(1.0, rx * 0.95), dy / max(1.0, ry * 0.95))
            d_base = d_dia * 0.56 + d_ell * 0.44
            ang = math.atan2(dy * 2.0, dx)
            # 连贯低频岩礁叶瓣（无高频 1px 麻点！）
            lobe = (
                0.10 * math.sin(ang * 4.0 + seed * 1.1)
                + 0.065 * math.cos(ang * 7.0 - seed * 0.8)
                + 0.035 * math.sin(ang * 11.0 + seed * 2.3)
            )
            d = d_base + lobe
            if d > 1.0:
                continue
            # 阶梯化高度（2~3 层整洁玄武岩台面，类似原生火山地壳阶层）
            t_in = max(0.0, min(1.0, (1.0 - d) / 0.46))
            stepped = math.floor(t_in * 3.0) / 3.0
            elev = max(1, int(round(1 + stepped * (thickness - 1))))
            elev_map[(dx, dy)] = elev

    # 先画连贯岩壁，再画整洁阶梯顶面（严格按 2.5D 从后到前 painter's order）
    for dy in range(-pad_y, pad_y + 1):
        for dx in range(-pad_x, pad_x + 1):
            elev = elev_map.get((dx, dy))
            if elev is None:
                continue
            sx = cx + dx
            base_y = cy + dy
            is_outer = any(
                (dx + ndx, dy + ndy) not in elev_map
                for ndx, ndy in ((-1, 0), (1, 0), (0, -1), (0, 1))
            )
            # 侧面火山岩壁（左略亮、右偏暗，严格无黑描边）
            for k in range(elev):
                col = st["side_l"] if dx <= 0 else st["side_r"]
                if k == 0 and is_outer and medium == "lava":
                    # 最外圈触碰岩浆的 1px 暗红冷却熔岩岸边（与岩浆地皮的暗红过渡带完全一致！）
                    col = (110, 34, 24, 255)
                put_safe(sx, base_y - k, col)

            # 阶梯顶面（整洁微缩色块，按 2×2 粗岩块纹理起伏，拒绝 1px 杂点）
            top_y = base_y - elev
            n = _hash2(dx // 3, dy // 2, seed + 53)
            if is_outer and medium == "lava" and elev == 1:
                tc = (58, 28, 30, 255) if (dx + dy) % 3 == 0 else st["side_l"]
            elif dx < 0 and dy < 0 and n > 0.35:
                tc = st["top_hi"]
            elif n > 0.70:
                tc = st["top_hi"]
            elif n < 0.25:
                tc = st["side_l"]
            else:
                tc = st["top_mid"]
            put_safe(sx, top_y, tc)

            # 岩浆地貌专属：外围熔岩渗入玄武岩礁的连贯细裂隙
            if medium == "lava" and lava_fissures and elev <= 2 and not is_outer:
                ang = math.atan2(dy * 2.0, dx)
                vein = abs(math.sin(ang * 3.0 + seed * 0.9 + (dx * 0.045)))
                if vein < 0.065 and (abs(dx) > rx * 0.56 or abs(dy) > ry * 0.56):
                    put_safe(sx, top_y, st["accent_hi"] if vein < 0.025 else st["accent"])

    # 2. 外围 4 块整洁低矮的伴生冷却玄武岩礁块（不杂乱、与主体连贯呼应）
    rock_count = 4
    for i in range(rock_count):
        ang = (i / rock_count) * math.tau + 0.55 + (_hash2(i, seed, 77) - 0.5) * 0.35
        dist_f = 1.02 + _hash2(i, seed, 88) * 0.12
        ox = int(round(math.cos(ang) * rx * dist_f))
        oy = int(round(math.sin(ang) * ry * dist_f))
        rrx = 4 + int(_hash2(i, seed, 99) * 3)
        rry = max(2, rrx // 2)
        rh = 2
        for rdy in range(-rry, rry + 1):
            for rdx in range(-rrx, rrx + 1):
                if (rdx / max(1, rrx)) ** 2 + (rdy / max(1, rry)) ** 2 > 1.0:
                    continue
                rxp = cx + ox + rdx
                ryp = cy + oy + rdy
                for rk in range(rh):
                    put_safe(rxp, ryp - rk, st["side_l"] if rdx <= 0 else st["side_r"])
                put_safe(rxp, ryp - rh, st["top_hi"] if rdx <= 0 else st["top_mid"])


def add_biome_bottom_underglow(img: Image.Image, medium: str, strength: float = 0.36) -> None:
    """
    在奇观最底缘 2px 叠加对应地貌的环境底光反射（如岩浆炽红底光、冰海冷蓝反光、流沙暖沙反光），
    让建筑/岩礁底缘与地皮表面产生真实光学耦合。
    """
    tint = BIOME_SKIRT_STYLES[medium]["rim_tint"]
    w, h = img.size
    px = img.load()
    for x in range(w):
        bot_y = -1
        for y in range(h - 1, -1, -1):
            if px[x, y][3] > 200:
                bot_y = y
                break
        if bot_y < 0:
            continue
        for dy, factor in ((0, strength), (1, strength * 0.55)):
            yy = bot_y - dy
            if yy < 0:
                continue
            r, g, b, a = px[x, yy]
            if a < 200:
                continue
            # 仅影响较暗的底座石材，避免破坏亮焰/高亮结构
            if medium == "lava" and (r > 140 or g > 125):
                continue
            nr = int(round(r * (1.0 - factor) + tint[0] * factor))
            ng = int(round(g * (1.0 - factor) + tint[1] * factor))
            nb = int(round(b * (1.0 - factor) + tint[2] * factor))
            px[x, yy] = (nr, ng, nb, 255)


# =============================================================================
# 五、向下兼容旧版 2×2 精灵表提取接口（不推荐用于新奇观，仅保留兼容）
# =============================================================================
def _remove_bg_floodfill(im: Image.Image, tol: int = 38, defringe: bool = True) -> Image.Image:
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    corners = [px[2, 2][:3], px[w - 3, 2][:3], px[2, h - 3][:3], px[w - 3, h - 3][:3]]
    bg = (sum(c[0] for c in corners) // 4, sum(c[1] for c in corners) // 4, sum(c[2] for c in corners) // 4)
    tol_sq = tol * tol
    visited = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_push(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a < 16 or _color_dist_sq((r, g, b), bg) <= tol_sq:
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_push(x, 0)
        try_push(x, h - 1)
    for y in range(h):
        try_push(0, y)
        try_push(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        if x > 0:
            try_push(x - 1, y)
        if x + 1 < w:
            try_push(x + 1, y)
        if y > 0:
            try_push(x, y - 1)
        if y + 1 < h:
            try_push(x, y + 1)

    if defringe:
        fringe_sq = (tol + 32) ** 2
        to_clear = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0:
                    if _color_dist_sq((r, g, b), bg) <= fringe_sq:
                        to_clear.append((x, y))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)
    return im


def extract_ai_landmark(
    sheet_path: Path,
    out_dir: Path,
    meta: dict,
    tol: int = 38,
    stage_scales: tuple[float, float, float, float] = (0.44, 0.64, 0.84, 1.00),
    bottom_offset: int = 24,
    colors: int = 48,
) -> dict:
    """旧版 2×2 四阶原型表导入入口（新奇观请优先使用 process_voxel_subject + draw_biome_foundation_skirt）"""
    sheet = Image.open(sheet_path).convert("RGBA")
    sw, sh = sheet.size
    hw, hh = sw // 2, sh // 2
    pad = 4
    quads = [
        sheet.crop((pad, pad, hw - pad, hh - pad)),
        sheet.crop((hw + pad, pad, sw - pad, hh - pad)),
        sheet.crop((pad, hh + pad, hw - pad, sh - pad)),
        sheet.crop((hw + pad, hh + pad, sw - pad, sh - pad)),
    ]
    W, H, CX, CY = int(meta["logicalWidth"]), int(meta["logicalHeight"]), int(meta["anchorX"]), int(meta["anchorY"])
    medium = str(meta.get("medium", "lava"))
    max_w = W - 12
    max_h = CY + bottom_offset - 8
    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, qim in enumerate(quads):
        cleaned = keep_main_components(_remove_bg_floodfill(qim, tol=tol, defringe=True))
        bbox = cleaned.getbbox()
        if not bbox:
            raise RuntimeError(f"Empty foreground in {sheet_path} stage {idx + 1}")
        cropped = cleaned.crop(bbox)
        cw, ch = cropped.size
        sc = stage_scales[idx]
        fit_ratio = min((max_w * sc) / max(1, cw), (max_h * sc) / max(1, ch))
        tw, th = max(12, int(round(cw * fit_ratio))), max(12, int(round(ch * fit_ratio)))
        pixelized = pixelize_and_lock_palette(cropped, tw, th, medium=medium)
        canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        stage_bot = CY + int(round(bottom_offset * (0.45 + 0.55 * sc)))
        ox = CX - tw // 2
        oy = max(2, min(H - th - 1, stage_bot - th))
        canvas.alpha_composite(pixelized, (ox, oy))
        canvas.save(out_dir / f"stage_{idx + 1}.png")
    (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta
