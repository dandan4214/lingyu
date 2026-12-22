"""
灵屿 · 第四批精选扩充（Part B：冰海 × 2 + 流沙 × 2 = 4 套高精雕奇观）
- 冰海 (ice × 2):
  1. 凝固百尺蓝冰瀑布断崖（frozen-waterfall-cliff）
  2. 北极熊冰川浮冰之家（polar-bear-glacier-den）
- 流沙 (sand × 2):
  3. 沙漠丝绸之路骆驼商队驿站（silk-road-caravan-inn）
  4. 风蚀魔鬼城丹霞石林拱门（danxia-yardang-arch）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from import_ai_landmark import add_biome_bottom_underglow, draw_biome_foundation_skirt, process_voxel_subject, seat_voxel_subject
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
    draw_thick_seg,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _draw_snow_pine(img: Image.Image, cx: int, by: int, h: int) -> None:
    for dy in range(4):
        put(img, cx, by - dy, PAL["wood_d"])
    for layer in range(3):
        ly = by - 3 - int(layer * (h * 0.28))
        w = max(2, int((h * 0.34) * (1 - layer * 0.24)))
        lh = max(4, int(h * 0.34))
        for dy in range(lh):
            hw = max(0, int(round(w * (1.0 - dy / max(1, lh)))))
            for dx in range(-hw, hw + 1):
                c = PAL["snow"] if (dy >= lh - 2 or (dx <= 0 and dy % 2 == 0)) else (PAL["pine_l"] if dx <= 0 else PAL["pine_d"])
                put(img, cx + dx, ly - dy, c)


def _draw_date_palm(img: Image.Image, bx: int, by: int, h: int, lean: int = 1) -> None:
    for dz in range(h):
        ox = int(round(math.sin(dz / max(1, h) * 1.5) * 4 * lean))
        put(img, bx + ox, by - dz, PAL["wood_l"] if dz % 3 == 0 else PAL["wood_m"])
        put(img, bx + ox + 1, by - dz, PAL["wood_d"])
    tx = bx + int(round(math.sin(1.5) * 4 * lean))
    ty = by - h
    for dx_e, dy_e in ((-11, 3), (-8, -5), (0, -7), (9, -4), (11, 4)):
        for s in range(1, 10):
            u = s / 9.0
            px = tx + int(round(dx_e * u))
            py = ty + int(round(dy_e * u + u * u * 3.5))
            put(img, px, py, PAL["leaf_h"] if u < 0.6 else PAL["leaf_m"])
            put(img, px, py + 1, PAL["pine_d"])


# =============================================================================
# 1. ICE: 极地蓝冰山与幽蓝大裂谷（告别难辨认的凝固瀑布！重做为震撼双冰山峰+深邃发光幽蓝冰裂谷+冰晶拱桥！）
# =============================================================================
def craft_frozen_waterfall_cliff(pub: Path) -> dict:
    """冰海：极地蓝冰山大裂谷（v2 彻底重做：左后与右前双巨型多棱面蓝白冰川绝壁 + 斜贯全图的深邃发光幽青冰裂谷 + 冰柱帘 + 天然冰桥 + 凝固绿松石冰瀑！）"""
    W, H = 184, 146
    CX, CY = 92, 96

    # 宝石蓝至积雪白多棱面冰川色阶
    GL_XD = (22, 58, 132, 255)
    GL_D = (48, 112, 198, 255)
    GL_M = (98, 178, 240, 255)
    GL_L = (176, 232, 254, 255)
    GL_HI = (246, 252, 255, 255)
    # 幽青深渊冰裂谷发光色阶
    RIFT_XD = (10, 28, 74, 255)
    RIFT_D = (20, 68, 146, 255)
    RIFT_GLOW = (54, 198, 248, 255)
    RIFT_CORE = (156, 248, 255, 255)
    RIFT_HI = (232, 254, 255, 255)
    # 凝固绿松石冰瀑色阶
    TURQ_D = (34, 146, 178, 255)
    TURQ_M = (76, 212, 232, 255)
    TURQ_L = (168, 246, 252, 255)

    def rift_center(u: float) -> tuple[float, float]:
        """斜贯全图的冰裂谷中心线：前左 (u=0) -> 后右 (u=1)"""
        x = CX - 68 + u * 136
        # 2:1 等距斜向 + 轻微自然锯齿折弯
        y = CY + 24 - u * 48 + math.sin(u * math.pi * 3.0) * 2.5
        return x, y

    def draw_flat_polar_slab(img: Image.Image, rx: int, ry: int) -> None:
        """极地平整冰原基面（S1 用，衬托被撕裂的幽蓝裂隙）"""
        for dy in range(-ry, ry + 1):
            span = int(round(rx * (1.0 - abs(dy) / max(1, ry))))
            for dx in range(-span, span + 1):
                c = GL_HI if (dy < -ry * 0.2 and (dx + dy) % 5 != 0) else (GL_L if dx < 0 else GL_M)
                put(img, CX + dx, CY + dy, c)

    def draw_diagonal_crevasse(img: Image.Image, half_w: float, depth: int = 8, luminous: bool = True) -> None:
        """深邃斜向发光幽青冰川大裂谷（锯齿冰壁 + 幽蓝深渊 + 中央荧光青核心裂缝！）"""
        steps = 110
        for i in range(steps + 1):
            u = i / steps
            rcx, rcy = rift_center(u)
            # 两端渐收、中段宽阔深邃
            taper = math.sin(u * math.pi) ** 0.55
            w_cur = max(1.8, half_w * (0.28 + 0.72 * taper))
            jag = math.sin(i * 0.55) * 1.4
            ir = int(math.ceil(w_cur))
            ix, iy = int(round(rcx)), int(round(rcy))
            for dy in range(-ir - 2, ir + depth // 2 + 2):
                for dx in range(-ir - 1, ir + 2):
                    # 垂直于裂谷轴向的近似距离
                    d_perp = (dx * 0.34 + dy * 0.94) + jag * 0.35
                    if abs(d_perp) > w_cur:
                        continue
                    norm = d_perp / max(0.5, w_cur)
                    if abs(norm) > 0.78:
                        # 冰裂谷锯齿白蓝外沿
                        c = GL_HI if norm < 0 else GL_D
                    elif abs(norm) > 0.48:
                        # 深邃宝石蓝绝壁内侧
                        c = RIFT_XD if norm < 0 else RIFT_D
                    elif abs(norm) > 0.20:
                        c = RIFT_GLOW if luminous else RIFT_D
                    else:
                        # 裂谷最深处发光青白核心！
                        c = RIFT_HI if (luminous and (i + dx) % 3 == 0) else (RIFT_CORE if luminous else RIFT_GLOW)
                    put(img, ix + dx, iy + dy, c)

    def draw_faceted_glacier_peak(
        img: Image.Image,
        cx: int,
        by: int,
        rx: int,
        h: int,
        ridge_shift: float = -0.18,
        skew_x: float = 0.0,
        seed: int = 1,
    ) -> None:
        """锋利几何多棱面蓝白冰山峰（左受光雪白冰棱、中透宝石蓝切面、右深蓝背阴绝壁 + 层叠冰阶！）"""
        for dz in range(h):
            t = dz / max(1, h - 1)
            # 略带锯齿阶梯感的锐利冰山轮廓
            step_j = 1.0 + 0.06 * math.sin(t * 14.0 + seed)
            hw = max(0, int(round(rx * ((1.0 - t ** 0.88) * step_j))))
            ox = int(round(t * skew_x))
            ridge = int(round(hw * ridge_shift))
            sub_ridge = int(round(hw * (ridge_shift + 0.42)))
            for dx in range(-hw, hw + 1):
                if dz == h - 1 or (dx == ridge and dz > 2):
                    c = GL_HI
                elif dx < ridge:
                    # 左侧受光雪坡与高光棱面
                    c = GL_HI if (t > 0.48 or dx < -hw * 0.62 or (dx + dz) % 7 == 0) else GL_L
                elif dx < sub_ridge:
                    # 中央澄澈冰蓝棱面
                    c = GL_L if (t > 0.62 and (dx - dz) % 5 == 0) else GL_M
                elif dx < hw - 2:
                    # 右侧深宝石蓝陡崖
                    c = GL_D if (dx + dz // 2) % 5 != 0 else GL_M
                else:
                    c = GL_XD
                put(img, cx + ox + dx, by - dz, c)
        # 底部冰裙自然贴地过渡
        for dx in range(-rx, rx + 1):
            skirt = int(round((1.0 - abs(dx) / max(1, rx)) * 4))
            for dy in range(1, skirt + 1):
                put(img, cx + dx, by + dy, GL_L if dx < 0 else (GL_M if dx < rx * 0.5 else GL_D))

    def draw_icicle_curtain(img: Image.Image, x0: int, y0: int, x1: int, y1: int, max_len: int = 10, seed: int = 1) -> None:
        """绝壁悬檐垂挂的晶莹冰柱帘"""
        steps = max(4, int(math.hypot(x1 - x0, y1 - y0) // 3))
        for i in range(steps + 1):
            u = i / max(1, steps)
            ix = int(round(x0 + (x1 - x0) * u))
            iy = int(round(y0 + (y1 - y0) * u))
            ln = max(3, int(round(max_len * (0.45 + 0.55 * hash2(i, seed, 19)))))
            for dy in range(ln):
                c = GL_HI if dy < 2 else (RIFT_CORE if dy < ln - 2 else GL_M)
                put(img, ix, iy + dy, c)
                if dy < ln // 2:
                    put(img, ix + 1, iy + dy, GL_L if dy < 2 else GL_D)

    def draw_frozen_cascade(img: Image.Image, top_x: int, top_y: int, h: int, w: int = 5) -> None:
        """沿冰川绝壁倾泻凝固的绿松石蓝晶冰瀑！"""
        for dy in range(h):
            t = dy / max(1, h - 1)
            ox = int(round(math.sin(t * 4.5) * 1.5))
            hw = max(2, int(round(w * (0.75 + 0.35 * t))))
            for dx in range(-hw, hw + 1):
                if abs(dx) <= 1 and dy % 2 == 0:
                    c = GL_HI
                elif dx < 0:
                    c = TURQ_L if (dx + dy) % 3 == 0 else TURQ_M
                else:
                    c = TURQ_M if dx < hw - 1 else TURQ_D
                put(img, top_x + ox + dx, top_y + dy, c)
        # 冰瀑底部溅起的冰晶霜雾
        _ellipse(img, top_x, top_y + h, w + 3, 3, lambda x, y, nx, ny: GL_HI if (nx * nx + ny * ny) < 0.45 else RIFT_CORE)

    def draw_ice_bridge(img: Image.Image, bx: int, by: int, span: int = 16, arch_h: int = 7) -> None:
        """横跨幽青冰裂谷的狭窄晶莹天然冰拱桥"""
        for i in range(-span, span + 1):
            u = i / max(1, span)
            # 斜向跨桥（垂直于裂谷：左上到右下）
            px = bx + int(round(i * 0.72))
            py = by + int(round(i * 0.46 - (1.0 - u * u) * arch_h))
            put(img, px, py - 1, GL_HI)
            put(img, px, py, GL_HI)
            put(img, px, py + 1, GL_L)
            put(img, px, py + 2, GL_M)
            put(img, px, py + 3, GL_D)
            if abs(i) % 5 == 0 and abs(i) < span - 2:
                put(img, px, py + 4, RIFT_CORE)
                put(img, px, py + 5, GL_L)

    # S1: 极地冰原深蓝裂隙（平整冰面被斜向深邃发光幽蓝裂隙劈开！）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_flat_polar_slab(s1, 56, 24)
    draw_diagonal_crevasse(s1, half_w=4.5, depth=6, luminous=True)
    draw_crystal(s1, CX - 18, CY - 4, 9, 3, (GL_D, GL_M, GL_L, GL_HI))
    draw_crystal(s1, CX + 20, CY + 8, 8, 2, (GL_D, GL_M, GL_L, GL_HI))

    # S2: 裂谷展宽与两侧隆起双冰脊
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 左后冰脊
    draw_faceted_glacier_peak(s2, CX - 26, CY - 4, 24, 28, -0.22, skew_x=-3, seed=2)
    draw_faceted_glacier_peak(s2, CX - 2, CY - 14, 16, 20, -0.10, skew_x=2, seed=3)
    # 中央展宽发光幽青裂谷
    draw_diagonal_crevasse(s2, half_w=7.5, depth=8, luminous=True)
    # 右前冰脊
    draw_faceted_glacier_peak(s2, CX + 26, CY + 12, 22, 24, 0.20, skew_x=3, seed=4)
    draw_faceted_glacier_peak(s2, CX + 48, CY + 4, 14, 16, 0.15, skew_x=2, seed=5)

    # S3: 巍峨双冰川绝壁 + 悬檐冰柱帘 + 横跨深渊的天然冰拱桥
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 左后高耸多棱面冰川绝壁
    draw_faceted_glacier_peak(s3, CX - 50, CY + 2, 22, 34, -0.25, skew_x=-4, seed=11)
    draw_faceted_glacier_peak(s3, CX - 26, CY - 6, 30, 52, -0.20, skew_x=-2, seed=12)
    draw_faceted_glacier_peak(s3, CX + 2, CY - 18, 22, 38, -0.12, skew_x=2, seed=13)
    draw_icicle_curtain(s3, CX - 42, CY - 4, CX - 6, CY - 18, max_len=9, seed=21)
    # 斜贯全图的发光幽青深渊裂谷
    draw_diagonal_crevasse(s3, half_w=9.5, depth=10, luminous=True)
    # 横跨冰裂谷的晶莹天然冰拱桥
    draw_ice_bridge(s3, CX - 2, CY - 2, span=15, arch_h=7)
    # 右前高耸多棱面冰川绝壁
    draw_faceted_glacier_peak(s3, CX + 52, CY + 4, 20, 32, 0.22, skew_x=3, seed=14)
    draw_faceted_glacier_peak(s3, CX + 26, CY + 14, 28, 46, 0.20, skew_x=2, seed=15)
    draw_icicle_curtain(s3, CX + 10, CY + 12, CX + 40, CY, max_len=8, seed=22)
    _draw_snow_pine(s3, CX - 64, CY + 10, 14)
    _draw_snow_pine(s3, CX + 62, CY + 12, 14)

    # S4: 终极极地双冰川巨峰大裂谷（层叠蓝白巨峰 + 贯穿全图发光幽青深渊 + 双壁凝固绿松石冰瀑 + 冰柱帘 + 晶莹冰桥 + 极光星芒！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 左后半区：巍峨层叠极地蓝冰巨峰群！
    draw_faceted_glacier_peak(s4, CX - 56, CY + 4, 24, 42, -0.26, skew_x=-5, seed=31)
    draw_faceted_glacier_peak(s4, CX - 30, CY - 6, 36, 74, -0.22, skew_x=-4, seed=32)
    draw_faceted_glacier_peak(s4, CX - 2, CY - 20, 28, 56, -0.14, skew_x=2, seed=33)
    draw_faceted_glacier_peak(s4, CX + 26, CY - 28, 18, 34, -0.08, skew_x=3, seed=34)
    # 左后绝壁凝固绿松石冰瀑 + 垂挂冰柱帘
    draw_frozen_cascade(s4, CX - 22, CY - 34, 30, w=5)
    draw_frozen_cascade(s4, CX + 2, CY - 36, 24, w=4)
    draw_icicle_curtain(s4, CX - 52, CY, CX + 14, CY - 24, max_len=11, seed=41)
    # 贯穿全图（前左 -> 后右）的深邃发光幽青冰川大裂谷！
    draw_diagonal_crevasse(s4, half_w=11.5, depth=12, luminous=True)
    # 横跨幽青深渊的晶莹天然冰拱桥
    draw_ice_bridge(s4, CX - 2, CY - 2, span=18, arch_h=9)
    # 右前半区：雄伟层叠蓝冰绝壁巨峰群（清晰位于裂谷右前侧，绝不遮挡裂谷！）
    draw_faceted_glacier_peak(s4, CX + 58, CY + 2, 22, 40, 0.24, skew_x=4, seed=35)
    draw_faceted_glacier_peak(s4, CX + 34, CY + 16, 34, 66, 0.22, skew_x=3, seed=36)
    draw_faceted_glacier_peak(s4, CX + 8, CY + 24, 20, 34, 0.16, skew_x=-1, seed=37)
    # 右前绝壁凝固绿松石冰瀑 + 冰柱帘
    draw_frozen_cascade(s4, CX + 30, CY - 14, 28, w=5)
    draw_icicle_curtain(s4, CX + 14, CY + 18, CX + 54, CY + 2, max_len=9, seed=42)
    # 外缘雪松点缀与冰晶星芒
    _draw_snow_pine(s4, CX - 68, CY + 12, 16)
    _draw_snow_pine(s4, CX + 68, CY + 12, 15)
    _draw_snow_pine(s4, CX - 48, CY + 22, 12)
    draw_sparkle(s4, CX - 32, CY - 74, GL_HI, RIFT_CORE)
    draw_sparkle(s4, CX + 36, CY - 46, GL_HI, RIFT_CORE)
    draw_sparkle(s4, CX - 4, CY - 8, GL_HI, RIFT_GLOW)
    draw_sparkle(s4, CX - 42, CY + 16, RIFT_HI, RIFT_GLOW)

    base = "/assets/landmarks/ice/frozen-waterfall-cliff"
    return save_landmark(
        pub / "ice/frozen-waterfall-cliff",
        [s1, s2, s3, s4],
        {
            "id": "frozen-waterfall-cliff",
            "name": "极地蓝冰山大裂谷",
            "subtitle": "幽蓝冰裂 → 双脊裂谷 → 冰桥绝壁 → 极地蓝冰山幽青大裂谷",
            "theme": "ice",
            "medium": "ice",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.40,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "幽蓝冰裂", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "双脊裂谷", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "冰桥绝壁", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 0, "dy": -4, "color": "#76ecff"}]},
                {
                    "stage": 4,
                    "label": "蓝冰山大裂谷",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 0, "dy": -4, "color": "#9cf8ff"},
                        {"dx": -34, "dy": 12, "color": "#76ecff"},
                        {"dx": 32, "dy": -12, "color": "#76ecff"},
                        {"dx": -30, "dy": -58, "color": "#e2fbff"},
                    ],
                    "animFx": [
                        {"type": "aurora_ribbon", "dx": 0, "dy": -68, "span": 66, "intensity": 1.15},
                        {"type": "snowfall", "dx": 0, "dy": -36, "span": 68, "count": 14},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 2. ICE: 北极熊冰川浮冰之家
# =============================================================================
def craft_polar_bear_glacier_den(pub: Path) -> dict:
    """冰海：北极熊冰川浮冰之家：雪洞冰块 → 探头幼熊 → 成年熊巡游 → 北极熊冰川浮冰温馨之家"""
    W, H = 184, 146
    CX, CY = 92, 98

    GL_XD = (36, 86, 152, 255)
    GL_D = (64, 134, 206, 255)
    GL_M = (118, 194, 246, 255)
    GL_L = (196, 238, 255, 255)
    GL_HI = (248, 253, 255, 255)
    # 北极熊采用柔和奶白+浅暖灰影（在浅蓝冰川上轮廓清晰可爱，不会融入白雪！）
    BEAR_H = (255, 253, 248, 255)
    BEAR_L = (238, 232, 222, 255)
    BEAR_M = (206, 198, 188, 255)
    BEAR_D = (158, 152, 148, 255)
    BEAR_NOSE = (34, 32, 38, 255)

    def draw_polar_bear(img: Image.Image, bx: int, by: int, scale: float, facing: int = -1, sitting: bool = False) -> None:
        """
        超萌 Q 版高辨识度圆滚滚北极熊（彻底告别尖嘴白耗子！）：
        - 宽大圆胖熊头（几乎无尖嘴！正面/3/4 呆萌圆脸 + 倒三角大黑鼻 + 宽距黑豆眼 + 粉嫩小圆耳！）
        - 敦实圆滚滚大肚皮 + 粗短厚熊掌（坐姿露粉灰肉垫！）
        """
        draw_ground_shadow(img, bx, by + int(round(4 * scale)), 13 * scale, 5 * scale, (108, 150, 182, 255))
        if sitting:
            # Q 版坐姿呆萌小北极熊（正面向前，圆肚皮+两只翘起小圆脚掌！）
            _ellipse(img, bx, by - int(round(4 * scale)), 7.5 * scale, 7.2 * scale,
                     lambda x, y, nx, ny: BEAR_H if ny < -0.1 else (BEAR_L if ny < 0.45 else BEAR_M))
            # 两侧圆胖小坐脚掌
            for ps in (-1, 1):
                _ellipse(img, bx + int(round(ps * 5.2 * scale)), by + int(round(1 * scale)), max(2, 2.8 * scale), max(2, 2.4 * scale),
                         lambda x, y, nx, ny: BEAR_D if (nx * nx + ny * ny) < 0.3 else BEAR_L)
            hx, hy = bx, by - int(round(12.5 * scale))
            hr = max(4.5, 7.2 * scale)
        else:
            # Q 版敦实站立大北极熊妈妈（短粗四掌+圆胖大肚+圆滚滚宽大熊头！）
            for lx in (-8, -3, 4, 9):
                ix = bx + int(round(lx * scale))
                for dz in range(int(round(7 * scale))):
                    for dx in range(-int(round(2.6 * scale)), int(round(2.6 * scale)) + 1):
                        put(img, ix + dx, by + int(round(3 * scale)) - dz, BEAR_L if dx * facing > 0 else (BEAR_M if dz > 1 else BEAR_D))
            _ellipse(img, bx, by - int(round(6 * scale)), 13.5 * scale, 9.2 * scale,
                     lambda x, y, nx, ny: BEAR_H if ny < -0.35 else (BEAR_L if ny < 0.2 else (BEAR_M if ny < 0.65 else BEAR_D)))
            _ellipse(img, bx - int(round(facing * 13 * scale)), by - int(round(6 * scale)), max(2, 2.8 * scale), max(2, 2.8 * scale),
                     lambda x, y, nx, ny: BEAR_L if ny < 0 else BEAR_D)
            hx, hy = bx + int(round(facing * 10 * scale)), by - int(round(11 * scale))
            hr = max(5.0, 8.0 * scale)
        # 一对圆滚滚可爱熊耳朵（带淡淡暖灰耳窝）
        for es in (-1, 1):
            ex_e = hx + int(round(es * hr * 0.72))
            ey_e = hy - int(round(hr * 0.66))
            _ellipse(img, ex_e, ey_e, max(2, 2.6 * scale), max(2, 2.6 * scale),
                     lambda x, y, nx, ny: BEAR_D if (nx * nx + ny * ny) < 0.35 else BEAR_L)
        # 宽圆饱满 Q 版大熊脸（绝无尖嘴！）
        _ellipse(img, hx, hy, hr, hr * 0.88,
                 lambda x, y, nx, ny: BEAR_H if ny < 0.05 else (BEAR_L if ny < 0.55 else BEAR_M))
        # Q 版短圆奶白吻团 + 醒目大黑圆鼻 + 宽间距萌萌黑豆眼！
        face_x = hx + (0 if sitting else int(round(facing * 2.2 * scale)))
        _ellipse(img, face_x, hy + int(round(2.2 * scale)), max(2, 3.2 * scale), max(1.8, 2.5 * scale), lambda x, y, nx, ny: BEAR_H)
        # 醒目大黑鼻头
        for dx in (-1, 0, 1):
            put(img, face_x + dx, hy + int(round(1.5 * scale)), BEAR_NOSE)
        put(img, face_x, hy + int(round(2.5 * scale)), BEAR_NOSE)
        # 宽间距呆萌黑豆眼
        eye_sep = max(2, int(round(3.4 * scale)))
        put(img, face_x - eye_sep, hy - int(round(1.0 * scale)), BEAR_NOSE)
        put(img, face_x + eye_sep, hy - int(round(1.0 * scale)), BEAR_NOSE)

    def draw_glacier_arch(img: Image.Image, cx: int, by: int, rx: int, h: int) -> None:
        # 调亮后方蓝冰洞：更通透清爽的冰青折射层次 + 洁白雪顶！
        for dz in range(h):
            t = dz / max(1, h - 1)
            w_now = max(3, int(round(rx * (1.0 - t * 0.45 + 0.04 * math.sin(t * 6.0)))))
            for dx in range(-w_now, w_now + 1):
                in_den = (dz < h * 0.56) and ((dx / max(1, rx * 0.52)) ** 2 + ((dz - h * 0.06) / max(1, h * 0.52)) ** 2 <= 1.0)
                if in_den:
                    c = (32, 68, 126, 255) if dz < h * 0.35 else GL_XD
                elif dz >= h - 5:
                    c = GL_HI
                elif dx < -w_now * 0.15:
                    c = GL_HI if (dx + dz) % 6 == 0 else GL_L
                elif dx < w_now * 0.40:
                    c = GL_L if (dx + dz) % 5 == 0 else GL_M
                else:
                    c = GL_D
                put(img, cx + dx, by - dz, c)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "ice", CX, CY + 8, 30, 14, 3, 410)
    draw_glacier_arch(s1, CX, CY + 4, 20, 18)
    add_biome_bottom_underglow(s1, "ice", strength=0.21)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "ice", CX, CY + 9, 42, 18, 3, 410)
    draw_glacier_arch(s2, CX + 4, CY + 2, 26, 26)
    draw_polar_bear(s2, CX - 4, CY + 8, 0.72, facing=-1, sitting=True)

    voxel_dir = Path(__file__).resolve().parent / "assets" / "voxel_subjects"
    coal = ["#202a39", "#353f4d"]
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "ice", CX, CY + 10, 53, 22, 4, 410)
    draw_glacier_arch(s3, CX + 10, CY - 4, 33, 32)
    draw_ground_shadow(s3, CX, CY + 10, 29, 8, GL_M)
    bear = process_voxel_subject(
        voxel_dir / "polar-bear-glacier-den_s3.png", "ice", target_h=54, max_w=69,
        extra_palette_hex=coal,
        pixel_step=2,
    )
    seat_voxel_subject(s3, bear, (CX - bear.width // 2, CY + 17 - bear.height))
    _ellipse(s3, CX - 20, CY + 18, 13, 3, lambda x, y, nx, ny: GL_L if ny < 0 else GL_M)
    _draw_snow_pine(s3, CX - 41, CY + 9, 16)
    add_biome_bottom_underglow(s3, "ice", strength=0.26)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s4, "ice", CX, CY + 10, 67, 26, 4, 410)
    draw_glacier_arch(s4, CX + 10, CY - 4, 39, 41)
    draw_glacier_arch(s4, CX - 31, CY - 2, 18, 27)
    draw_crystal(s4, CX + 23, CY - 44, 11, 3, (GL_D, GL_M, GL_L, GL_HI))
    draw_ground_shadow(s4, CX, CY + 10, 38, 10, GL_M)
    family = process_voxel_subject(
        voxel_dir / "polar-bear-glacier-den_s4.png", "ice", target_h=65, max_w=105,
        extra_palette_hex=coal,
        pixel_step=2,
    )
    seat_voxel_subject(s4, family, (CX - family.width // 2, CY + 20 - family.height))
    for dx, dy, width in ((-31, 17, 11), (0, 20, 17), (24, 16, 10)):
        _ellipse(s4, CX + dx, CY + dy, width, 3, lambda x, y, nx, ny: GL_L if ny < 0 else GL_M)
    _draw_snow_pine(s4, CX - 52, CY + 10, 18)
    _draw_snow_pine(s4, CX + 52, CY + 8, 17)
    add_biome_bottom_underglow(s4, "ice", strength=0.28)

    base = "/assets/landmarks/ice/polar-bear-glacier-den"
    return save_landmark(
        pub / "ice/polar-bear-glacier-den",
        [s1, s2, s3, s4],
        {
            "id": "polar-bear-glacier-den",
            "name": "北极熊冰川浮冰之家",
            "subtitle": "雪洞冰块 → 探头幼熊 → 成年熊巡游 → 北极熊冰川浮冰温馨之家",
            "theme": "ice",
            "medium": "ice",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "雪洞冰块", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "探头幼熊", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "成年熊巡游", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "北极熊冰川家",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 8, "dy": -12, "color": "#ffe28a"}, {"dx": 20, "dy": -44, "color": "#ccf8ff"}],
                    "animFx": [
                        {"type": "aurora_ribbon", "dx": 0, "dy": -56, "span": 62, "intensity": 1.1},
                        {"type": "snowfall", "dx": 0, "dy": -36, "span": 64, "count": 12},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. SAND: 沙漠丝绸之路骆驼商队驿站
# =============================================================================
def craft_silk_road_caravan_inn(pub: Path) -> dict:
    """流沙：沙漠丝绸之路骆驼商队驿站：篝火帐篷 → 驼队货垛 → 砖砌拱门旅舍 → 丝绸之路彩毯商队大驿站"""
    W, H = 186, 148
    CX, CY = 93, 100

    ADOBE_TOP = ((236, 202, 148, 255), (214, 178, 124, 255))
    ADOBE_L = ((222, 184, 128, 255), (194, 154, 102, 255))
    ADOBE_R = ((176, 136, 86, 255), (144, 108, 66, 255))
    CAM_H = (196, 134, 68, 255)   # 深暖驼棕（在浅黄沙地上高对比清晰跳出！）
    CAM_M = (152, 96, 44, 255)
    CAM_D = (98, 58, 26, 255)
    RUG_R = (198, 48, 44, 255)
    RUG_B = (48, 114, 168, 255)

    def draw_camel(img: Image.Image, cx: int, by: int, scale: float = 1.0, facing: int = -1) -> None:
        """高对比超大一眼认出载货骆驼：细长四腿(2px粗) + 高耸驼峰 + 红金彩毯货包 + U形长颈与高昂骆驼头！"""
        draw_ground_shadow(img, cx, by + 2, 14 * scale, 5 * scale, (148, 112, 66, 255))
        # 四条清晰修长驼腿（2px 宽绝不隐形！）
        for lx in (-6, -2, 3, 7):
            ix = cx + int(round(lx * scale))
            for dz in range(int(round(11 * scale))):
                put(img, ix, by - dz, CAM_M if dz > 2 else CAM_D)
                put(img, ix + 1, by - dz, CAM_D)
        # 躯干与高耸驼峰
        _ellipse(img, cx, by - int(round(12 * scale)), 9.5 * scale, 4.8 * scale, lambda x, y, nx, ny: CAM_H if ny < -0.2 else (CAM_M if ny < 0.4 else CAM_D))
        _ellipse(img, cx, by - int(round(17 * scale)), 5.2 * scale, 4.8 * scale, lambda x, y, nx, ny: CAM_H if ny < 0 else CAM_M)
        # 驼背两侧鲜艳绯红+黄金丝绸货包！
        _ellipse(img, cx, by - int(round(14 * scale)), 6.5 * scale, 3.6 * scale, lambda x, y, nx, ny: PAL["gold_h"] if (x + y) % 3 == 0 else RUG_R)
        # 经典 U 形下弯再高昂的骆驼长颈 + 清晰骆驼头！
        pts = [
            (cx + facing * 8 * scale, by - 12 * scale, 2.5 * scale),
            (cx + facing * 13 * scale, by - 10 * scale, 2.0 * scale),
            (cx + facing * 16 * scale, by - 18 * scale, 2.0 * scale),
            (cx + facing * 20 * scale, by - 20 * scale, 2.4 * scale),
        ]
        draw_3d_tapered_tube(img, pts, (CAM_D, CAM_D, CAM_M, CAM_H, CAM_H))
        put(img, cx + int(round(facing * 19 * scale)), by - int(round(21 * scale)), PAL["obs_d"])
        put(img, cx + int(round(facing * 15 * scale)), by - int(round(22 * scale)), CAM_D)

    def draw_silk_tent(img: Image.Image, tx: int, by: int, w: int, h: int, red: bool = True) -> None:
        c1, c2 = (RUG_R, PAL["gold_h"]) if red else (RUG_B, PAL["ivory_h"])
        for dz in range(h):
            t = dz / max(1, h - 1)
            hw = max(0, int(round(w * (1.0 - t * 0.92))))
            for dx in range(-hw, hw + 1):
                c = c1 if ((dx // 3) % 2 == 0) else c2
                put(img, tx + dx, by - dz, c)
        put(img, tx, by - h, PAL["gold_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_silk_tent(s1, CX - 4, CY + 4, 13, 12, red=True)
    # 篝火
    for fx in (-2, 0, 2):
        put(s1, CX + 14 + fx, CY + 6, PAL["lava_l"])
    put(s1, CX + 14, CY + 4, PAL["gold_h"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_silk_tent(s2, CX - 16, CY + 2, 15, 14, red=True)
    draw_camel(s2, CX + 12, CY + 10, 0.95, facing=-1)
    draw_iso_box(s2, CX + 2, CY - 2, 6, 3, 5, (PAL["wood_h"], PAL["wood_l"]), (PAL["wood_l"], PAL["wood_m"]), (PAL["wood_m"], PAL["wood_d"]), PAL["wood_d"], 31)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s3, CX + 6, CY + 2, 22, 11, 18, ADOBE_TOP, ADOBE_L, ADOBE_R, PAL["wood_d"], 32)
    draw_dome(s3, CX + 12, CY - 16, 11, 8, (RUG_B, PAL["water_h"], PAL["tech_h"], PAL["snow"]), rim=PAL["gold_h"])
    # 拱形驿站大门
    for dy in range(9):
        for dx in range(-4, 5):
            if dy > 6 and abs(dx) > 2:
                continue
            put(s3, CX + 2 + dx, CY + 6 - dy, PAL["gold_h"] if dy < 5 else PAL["obs_d"])
    draw_silk_tent(s3, CX - 26, CY + 6, 13, 12, red=True)
    draw_camel(s3, CX - 12, CY + 16, 1.0, facing=1)
    _draw_date_palm(s3, CX + 36, CY + 4, 22, 1)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 丝绸之路双层土黄砖砌大商队驿站（波斯蓝金圆顶 + 垛口城墙 + 拱形门廊 + 挂满红金波斯挂毯！）
    draw_iso_box(s4, CX + 8, CY + 4, 28, 14, 18, ADOBE_TOP, ADOBE_L, ADOBE_R, PAL["wood_d"], 33)
    draw_iso_box(s4, CX + 14, CY - 14, 16, 8, 14, ADOBE_TOP, ADOBE_L, ADOBE_R, PAL["wood_d"], 34)
    draw_dome(s4, CX + 14, CY - 28, 13, 10, (RUG_B, PAL["water_h"], PAL["tech_h"], PAL["snow"]), rim=PAL["gold_h"])
    put(s4, CX + 14, CY - 39, PAL["gold_h"])
    # 门楼正中暖光拱门 + 墙面垂挂红金丝绸地毯
    for dy in range(10):
        for dx in range(-5, 6):
            if dy > 7 and abs(dx) > 3:
                continue
            put(s4, CX + 2 + dx, CY + 10 - dy, PAL["gold_h"] if (abs(dx) <= 2 and dy < 6) else PAL["wood_d"])
    for rx_t in (-10, 14):
        for dy in range(7):
            for dx in range(-3, 4):
                put(s4, CX + rx_t + dx, CY - 2 - dy, PAL["gold_h"] if dy in (0, 6) else (RUG_R if dx % 2 == 0 else RUG_B))
    # 左侧红金条纹商队遮阳棚 + 最前方开阔沙地 3 只超大醒目行进骆驼商队（绝对视觉焦点！）
    draw_silk_tent(s4, CX - 36, CY - 2, 13, 12, red=True)
    draw_camel(s4, CX - 34, CY + 22, 1.15, facing=1)
    draw_camel(s4, CX - 2, CY + 28, 1.25, facing=1)
    draw_camel(s4, CX + 30, CY + 22, 1.05, facing=-1)
    _draw_date_palm(s4, CX + 44, CY + 2, 24, 1)
    _draw_date_palm(s4, CX - 44, CY - 8, 20, -1)

    base = "/assets/landmarks/desert/silk-road-caravan-inn"
    return save_landmark(
        pub / "desert/silk-road-caravan-inn",
        [s1, s2, s3, s4],
        {
            "id": "silk-road-caravan-inn",
            "name": "沙漠丝绸之路骆驼商队驿站",
            "subtitle": "篝火帐篷 → 驼队货垛 → 砖砌旅舍 → 丝绸之路彩毯商队大驿站",
            "theme": "sand",
            "medium": "sand",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "篝火帐篷", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 14, "dy": 4, "color": "#ffaa38"}]},
                {"stage": 2, "label": "驼队货垛", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "砖砌旅舍", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 2, "dy": 4, "color": "#ffe28a"}]},
                {
                    "stage": 4,
                    "label": "丝路大驿站",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 2, "dy": 6, "color": "#fff0a0"}, {"dx": 14, "dy": -38, "color": "#ffe89a"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -12, "rx": 50, "ry": 20, "count": 10, "color": "#ffe89a"}],
                },
            ],
        },
    )


# =============================================================================
# 4. SAND: 风蚀魔鬼城丹霞石林拱门
# =============================================================================
def craft_danxia_yardang_arch(pub: Path) -> dict:
    """流沙：风蚀魔鬼城丹霞石林拱门：赭红岩柱 → 风蚀蘑菇岩 → 双峰石崖 → 夕阳丹霞石林巨型风蚀拱门"""
    W, H = 186, 150
    CX, CY = 93, 102

    # 柔和自然、与流沙地基高度融合的暖砂岩风蚀沉积层色带（告别艳丽大红，回归真实雅丹/丹霞暖沙褐！）
    STRATA = [
        (166, 102, 68, 255),
        (188, 124, 82, 255),
        (206, 148, 96, 255),
        (220, 172, 114, 255),
        (178, 112, 74, 255),
        (214, 162, 106, 255),
    ]

    def _strata_col(z: int, shaded: bool) -> RGBA:
        base = STRATA[(z // 3) % len(STRATA)]
        if shaded:
            return (max(20, base[0] - 38), max(14, base[1] - 28), max(14, base[2] - 22), 255)
        return base

    def draw_yardang_spire(img: Image.Image, cx: int, by: int, rx: int, h: int, mushroom: bool = True, lean: float = 0.0) -> None:
        # 强烈风蚀感的不规则歪斜蘑菇状雅丹石柱（底部被风沙掏细、顶部宽厚扁平外悬！）
        draw_ground_shadow(img, cx + 2, by + 3, rx * 0.9, max(4, rx * 0.35), (168, 132, 82, 255))
        for dz in range(h):
            t = dz / max(1, h - 1)
            ox = int(round(lean * dz + math.sin(t * 5.0) * 1.6))
            if mushroom:
                # 底部窄颈 (0.42) -> 顶部风蚀大伞盖 (1.18)！
                w_m = (0.45 + 0.72 * math.sin((t - 0.25) / 0.75 * math.pi * 0.78)) if t > 0.28 else (0.62 - t * 0.65)
            else:
                w_m = 1.0 - t * 0.52 + 0.12 * math.sin(t * 9.0)
            hw = max(2, int(round(rx * w_m)))
            for dx in range(-hw, hw + 1):
                put(img, cx + ox + dx, by - dz, _strata_col(dz, shaded=(dx > hw * 0.22)))

    def draw_danxia_arch(img: Image.Image, cx: int, by: int, span_x: int, arch_h: int) -> None:
        # 彻底打破左右对称！左侧厚重风蚀巨崖、右侧歪斜石柱撑起的天然不规则风蚀石桥！
        draw_ground_shadow(img, cx, by + 4, span_x * 1.02, 10, (162, 126, 78, 255))
        for dz in range(arch_h + 15):
            t = dz / max(1, arch_h + 14)
            # 左厚右薄、顶面倾斜不对称的风蚀轮廓
            left_ext = int(round(span_x * (1.08 - t * 0.16 + 0.06 * math.sin(t * 8.0))))
            right_ext = int(round(span_x * (0.86 - t * 0.28 + 0.05 * math.cos(t * 7.0))))
            hole_cx = int(round(span_x * 0.14))  # 拱洞偏右，打破对称！
            if dz < arch_h:
                u = dz / max(1, arch_h)
                inner_w = int(round((span_x * 0.44) * math.sqrt(max(0.0, 1.0 - u * u))))
            else:
                inner_w = -1
            for dx in range(-left_ext, right_ext + 1):
                if inner_w > 0 and abs(dx - hole_cx) < inner_w:
                    continue
                if dz > arch_h + 8 and dx > right_ext * 0.35:
                    continue  # 右侧顶部自然风蚀低矮斜坡
                shaded = (dx > hole_cx + inner_w * 0.6) or (inner_w > 0 and hole_cx - inner_w - 2 <= dx <= hole_cx - inner_w)
                put(img, cx + dx, by - dz, _strata_col(dz, shaded=shaded))

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_yardang_spire(s1, CX - 4, CY + 4, 12, 20, mushroom=True, lean=-0.08)
    draw_yardang_spire(s1, CX + 14, CY + 6, 8, 13, mushroom=False, lean=0.1)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_yardang_spire(s2, CX - 16, CY + 4, 15, 26, mushroom=True, lean=-0.10)
    draw_yardang_spire(s2, CX + 14, CY + 8, 12, 22, mushroom=True, lean=0.08)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_yardang_spire(s3, CX - 36, CY + 4, 14, 30, mushroom=True, lean=-0.12)
    draw_yardang_spire(s3, CX + 34, CY + 6, 12, 24, mushroom=True, lean=0.10)
    draw_danxia_arch(s3, CX + 2, CY + 8, 28, 20)

    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 不规则错落风蚀蘑菇岩群（大小高低完全非对称！）
    draw_yardang_spire(s4, CX - 46, CY + 4, 15, 38, mushroom=True, lean=-0.12)
    draw_yardang_spire(s4, CX + 44, CY + 2, 13, 32, mushroom=True, lean=0.14)
    draw_yardang_spire(s4, CX - 20, CY - 10, 14, 42, mushroom=True, lean=-0.06)
    # 偏右倾的不规则天然风蚀丹霞大石拱！
    draw_danxia_arch(s4, CX + 4, CY + 10, 36, 26)
    # 前景零散小风蚀蘑菇石与沙丘碎砾
    draw_yardang_spire(s4, CX - 38, CY + 18, 9, 14, mushroom=True, lean=-0.15)
    draw_yardang_spire(s4, CX + 38, CY + 18, 7, 11, mushroom=False, lean=0.12)
    for bx, by in ((-22, 16), (24, 16)):
        put(s4, CX + bx, CY + by, PAL["leaf_m"])
        put(s4, CX + bx + 1, CY + by - 1, PAL["leaf_h"])

    base = "/assets/landmarks/desert/danxia-yardang-arch"
    return save_landmark(
        pub / "desert/danxia-yardang-arch",
        [s1, s2, s3, s4],
        {
            "id": "danxia-yardang-arch",
            "name": "风蚀魔鬼城丹霞石林拱门",
            "subtitle": "赭红岩柱 → 风蚀蘑菇岩 → 双峰石崖 → 夕阳丹霞石林巨型拱门",
            "theme": "sand",
            "medium": "sand",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "赭红岩柱", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "风蚀蘑菇岩", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "双峰石拱", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "丹霞魔鬼城拱门",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -12, "color": "#ffd278"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -18, "rx": 52, "ry": 22, "count": 10, "color": "#ffe29a"}],
                },
            ],
        },
    )


def build_pack_batch4_b(pub: Path) -> list[dict]:
    return [
        craft_frozen_waterfall_cliff(pub),
        craft_polar_bear_glacier_den(pub),
        craft_silk_road_caravan_inn(pub),
        craft_danxia_yardang_arch(pub),
    ]
