"""
灵屿 · 第五批精选扩充（冰海 Ice × 5 套高精雕奇观）
1. emperor-penguin-colony — 帝企鹅繁殖地 (nature)
2. ice-fishing-camp       — 冰钓帐篷营地 (sanctuary)
3. polar-research-station — 极地科考站 (wonder)
4. frozen-bubble-lake     — 冰封气泡湖 (nature)
5. snowman-workshop       — 雪人工坊广场 (sanctuary)
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    PAL,
    draw_3d_tapered_tube,
    draw_crystal,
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

# 冰海统一纯净冰川/积雪色板（与 ice 地皮 #B7DCE8 高度融合，无死黑描边）
GL_XD = (32, 74, 138, 255)
GL_D = (62, 122, 190, 255)
GL_M = (112, 182, 232, 255)
GL_L = (182, 230, 252, 255)
GL_HI = (246, 252, 255, 255)
ICE_SHAD = (108, 152, 184, 255)

PENG_BK = (38, 44, 62, 255)
PENG_BK_L = (64, 74, 98, 255)
PENG_GOLD = (246, 178, 54, 255)
PENG_CHICK_M = (162, 172, 186, 255)
PENG_CHICK_L = (206, 214, 224, 255)

EXP_ORG_D = (178, 72, 26, 255)
EXP_ORG_M = (228, 102, 36, 255)
EXP_ORG_H = (252, 154, 78, 255)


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
                c = GL_HI if (dy >= lh - 2 or (dx <= 0 and dy % 2 == 0)) else (PAL["pine_l"] if dx <= 0 else PAL["pine_d"])
                put(img, cx + dx, ly - dy, c)


# =============================================================================
# 1. ICE: 帝企鹅繁殖地 (emperor-penguin-colony)
# =============================================================================
def craft_emperor_penguin_colony(pub: Path) -> dict:
    """冰海：帝企鹅繁殖地：浮冰寒原 → 企鹅小队 → 企鹅栖息群 → 帝企鹅育儿大群"""
    W, H = 178, 134
    CX, CY = 89, 90

    def draw_ice_shelf(img: Image.Image, cx: int, cy: int, rx: int, ry: int, thickness: int = 5) -> None:
        # 自然不规则锯齿边缘的极地浮冰台（告别规整圆饼感，融入冰海地皮！）
        def _floe_col(x: int, y: int, nx: float, ny: float, col_l: RGBA, col_r: RGBA, top: bool) -> RGBA | None:
            ang = math.atan2(ny, nx)
            jag = 0.08 * math.sin(ang * 5.0 + 0.7) + 0.05 * math.cos(ang * 9.0 - 0.4) + (hash2(x // 3, y // 3, rx) - 0.5) * 0.08
            if math.hypot(nx, ny) + jag > 1.0:
                return None
            if top:
                return GL_HI if ny < 0.15 + jag else GL_L
            return col_r if nx > 0.1 else col_l

        for dz in range(thickness, 0, -1):
            _ellipse(img, cx, cy + dz, rx, ry, lambda x, y, nx, ny: _floe_col(x, y, nx, ny, GL_M, GL_D, False))
        _ellipse(img, cx, cy, rx, ry, lambda x, y, nx, ny: _floe_col(x, y, nx, ny, GL_HI, GL_L, True))

    def draw_penguin(img: Image.Image, px: int, py: int, facing: int = 1, scale: float = 1.0, chick: bool = False, sliding: bool = False) -> None:
        draw_ground_shadow(img, px, py + 2, 4.5 * scale, 2.0 * scale, ICE_SHAD)
        if sliding:
            # 趴在冰坡上滑行的可爱帝企鹅！
            _ellipse(img, px, py - 2, 7.0 * scale, 3.2 * scale, lambda x, y, nx, ny: PENG_BK if ny < 0.1 else GL_HI)
            hx = px + int(round(facing * 6 * scale))
            hy = py - int(round(3 * scale))
            _ellipse(img, hx, hy, 2.8 * scale, 2.4 * scale, lambda x, y, nx, ny: PENG_BK)
            put(img, hx + facing * 1, hy + 1, PENG_GOLD)
            put(img, hx + facing * 3, hy, EXP_ORG_M)
            put(img, hx + facing * 4, hy, EXP_ORG_H)
            return
        if chick:
            # 毛茸茸灰白企鹅幼崽
            _ellipse(img, px, py - int(round(3 * scale)), 3.2 * scale, 3.8 * scale, lambda x, y, nx, ny: PENG_CHICK_L if nx * facing > -0.1 else PENG_CHICK_M)
            _ellipse(img, px, py - int(round(7 * scale)), 2.5 * scale, 2.4 * scale, lambda x, y, nx, ny: PENG_BK if ny < -0.1 else GL_HI)
            put(img, px + facing * 2, py - int(round(7 * scale)), PENG_BK)
            return
        # 成年帝企鹅：深蓝黑背、洁白肚皮、标志暖金脖斑、橙黑尖嘴、小橘脚
        put(img, px - 1, py + 1, EXP_ORG_M)
        put(img, px + 1, py + 1, EXP_ORG_M)
        _ellipse(
            img,
            px,
            py - int(round(6 * scale)),
            4.2 * scale,
            6.5 * scale,
            lambda x, y, nx, ny: GL_HI if (nx * facing > -0.15 and ny > -0.65) else (PENG_BK_L if nx * facing < -0.45 else PENG_BK),
        )
        # 标志性暖金橙颈斑
        neck_x = px + int(round(facing * 1.2 * scale))
        neck_y = py - int(round(10.5 * scale))
        put(img, neck_x, neck_y, PENG_GOLD)
        put(img, neck_x + facing, neck_y, PENG_GOLD)
        put(img, neck_x, neck_y + 1, EXP_ORG_H)
        # 头部与长尖嘴
        hx = px + int(round(facing * 0.5 * scale))
        hy = py - int(round(13 * scale))
        _ellipse(img, hx, hy, 2.8 * scale, 2.6 * scale, lambda x, y, nx, ny: PENG_BK)
        put(img, hx + facing * 2, hy, PENG_BK)
        put(img, hx + facing * 3, hy, EXP_ORG_M)
        put(img, hx + facing * 4, hy + 1, EXP_ORG_H)

    def draw_ice_arch(img: Image.Image, cx: int, by: int, span: int, h: int) -> None:
        """晶莹蓝绿冰川天然拱门（为帝企鹅栖息地提供宏伟背景）"""
        for dz in range(h + 10):
            t = dz / max(1, h + 9)
            w_out = int(round(span * (1.0 - t * 0.22)))
            in_w = int(round(span * 0.48 * math.sqrt(max(0.0, 1.0 - (dz / max(1, h)) ** 2)))) if dz < h else -1
            for dx in range(-w_out, w_out + 1):
                if in_w > 0 and abs(dx) < in_w:
                    continue
                if dz >= h + 5:
                    c = GL_HI
                elif dx < -w_out * 0.2:
                    c = GL_HI if (dx + dz) % 5 == 0 else GL_L
                elif dx < w_out * 0.35:
                    c = GL_M
                else:
                    c = GL_D if dx < w_out - 2 else GL_XD
                put(img, cx + dx, by - dz, c)

    # S1: 浮冰寒原
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_shelf(s1, CX, CY + 4, 38, 15, thickness=5)
    # 雪堆与小小企鹅脚印
    _ellipse(s1, CX - 14, CY - 2, 12, 5, lambda x, y, nx, ny: GL_HI if ny < 0 else GL_L)
    for fx, fy in ((-12, 8), (-6, 6), (0, 7), (6, 4), (12, 5), (18, 2)):
        put(s1, CX + fx, CY + fy, GL_M)
        put(s1, CX + fx + 1, CY + fy + 1, GL_D)

    # S2: 企鹅小队
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_shelf(s2, CX, CY + 6, 48, 18, thickness=6)
    _ellipse(s2, CX + 18, CY - 4, 15, 7, lambda x, y, nx, ny: GL_HI if ny < 0 else GL_L)
    draw_penguin(s2, CX - 20, CY + 6, facing=1, scale=1.0)
    draw_penguin(s2, CX - 6, CY + 10, facing=1, scale=1.08)
    draw_penguin(s2, CX + 10, CY + 4, facing=-1, scale=0.95)
    draw_penguin(s2, CX + 24, CY + 8, facing=-1, scale=1.0)

    # S3: 企鹅栖息群
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_shelf(s3, CX, CY + 8, 60, 22, thickness=7)
    # 雕塑冰脊
    for dz in range(22):
        hw = max(2, int(round(24 * (1.0 - (dz / 22.0) ** 1.1))))
        for dx in range(-hw, hw + 1):
            put(s3, CX + 18 + dx, CY - 4 - dz, GL_HI if dx < -hw * 0.2 else (GL_L if dx < hw * 0.3 else GL_M))
    # 8 只围聚摇摆企鹅 + 1 只滑行企鹅
    for px, py, fc, sc in (
        (-36, 8, 1, 1.0), (-26, 2, 1, 0.95), (-18, 12, 1, 1.05),
        (-6, 4, 1, 1.0), (4, 14, -1, 1.05), (16, 6, -1, 0.95),
        (28, 12, -1, 1.0), (38, 6, -1, 0.95),
    ):
        draw_penguin(s3, CX + px, CY + py, facing=fc, scale=sc)
    draw_penguin(s3, CX - 4, CY + 18, facing=1, scale=1.0, sliding=True)

    # S4: 帝企鹅育儿大群
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_shelf(s4, CX, CY + 10, 72, 26, thickness=8)
    # 前右清澈极地冰水湾
    draw_pool(s4, CX + 34, CY + 20, 22, 8, (GL_XD, GL_D, GL_M, GL_HI), GL_HI, GL_D)
    # 后方宏伟冰川蓝绿拱门 + 冰滑梯斜坡！
    draw_ice_arch(s4, CX - 12, CY - 2, 34, 28)
    draw_crystal(s4, CX - 34, CY - 24, 12, 3, (GL_D, GL_M, GL_L, GL_HI))
    draw_crystal(s4, CX + 10, CY - 26, 14, 3, (GL_D, GL_M, GL_L, GL_HI))
    # 右后方光滑冰滑坡
    for i in range(28):
        u = i / 27.0
        sx = CX + 14 + i
        sy = CY - 14 + int(round(u * 22))
        for dy in range(6):
            put(s4, sx, sy + dy, GL_HI if dy == 0 else (GL_L if dy < 3 else GL_M))
    # 滑坡上肚皮冲浪的帝企鹅！
    draw_penguin(s4, CX + 28, CY - 2, facing=1, scale=1.05, sliding=True)
    # 12+ 成年帝企鹅 + 4 只毛茸茸灰白企鹅幼崽（错落分布全地块）
    adults = [
        (-54, 10, 1, 0.95), (-44, 4, 1, 1.05), (-38, 16, 1, 1.0),
        (-24, 8, 1, 1.1), (-14, 18, 1, 1.0), (-4, 6, 1, 1.05),
        (6, 16, -1, 1.08), (14, 8, -1, 0.98), (24, 14, -1, 1.0),
        (46, 6, -1, 1.0), (54, 12, -1, 0.95), (-50, 20, 1, 0.92),
    ]
    for px, py, fc, sc in adults:
        draw_penguin(s4, CX + px, CY + py, facing=fc, scale=sc)
    for cx_p, cy_p, fc in ((-30, 14, 1), (-10, 12, 1), (12, 18, -1), (-20, 22, 1)):
        draw_penguin(s4, CX + cx_p, CY + cy_p, facing=fc, scale=0.95, chick=True)
    draw_sparkle(s4, CX - 12, CY - 34, GL_HI, PAL["tech_h"])
    draw_sparkle(s4, CX + 10, CY - 40, GL_HI, PAL["neon_g"])

    base = "/assets/landmarks/ice/emperor-penguin-colony"
    return save_landmark(
        pub / "ice/emperor-penguin-colony",
        [s1, s2, s3, s4],
        {
            "id": "emperor-penguin-colony",
            "name": "帝企鹅繁殖地",
            "subtitle": "浮冰寒原 → 企鹅小队 → 企鹅栖息群 → 帝企鹅育儿大群",
            "theme": "ice",
            "medium": "ice",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.38,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "浮冰寒原", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "企鹅小队", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "企鹅栖息群", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "帝企鹅育儿大群",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -12, "dy": -34, "color": "#ccf8ff"}, {"dx": 10, "dy": -38, "color": "#84f2a8"}],
                    "animFx": [
                        {"type": "snowfall", "dx": 0, "dy": -32, "span": 64, "count": 14},
                        {"type": "aurora_ribbon", "dx": 0, "dy": -52, "span": 60, "intensity": 1.0},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 2. ICE: 冰钓帐篷营地 (ice-fishing-camp)
# =============================================================================
def craft_ice_fishing_camp(pub: Path) -> dict:
    """冰海：冰钓帐篷营地：冰原钻孔 → 钓竿暖炉 → 暖光冰钓帐篷 → 极地冰钓营地"""
    W, H = 166, 134
    CX, CY = 83, 90

    TENT_R_D = (138, 36, 38, 255)
    TENT_R_M = (188, 54, 52, 255)
    TENT_R_H = (228, 86, 76, 255)
    TENT_T_D = (36, 102, 118, 255)
    TENT_T_M = (58, 142, 160, 255)
    TENT_T_H = (96, 184, 200, 255)

    def draw_fishing_hole(img: Image.Image, hx: int, hy: int, r: int = 9) -> None:
        # 冰屑外圈 + 深蓝冰钓圆孔
        _ellipse(img, hx, hy, r + 3, (r + 3) * 0.55, lambda x, y, nx, ny: GL_HI if (x + y) % 2 == 0 else GL_L)
        _ellipse(img, hx, hy, r, r * 0.52, lambda x, y, nx, ny: GL_XD if ny < 0.2 else GL_D)
        put(img, hx - 2, hy, PAL["tech_h"])

    def draw_silver_fish(img: Image.Image, fx: int, fy: int, vertical: bool = False) -> None:
        if vertical:
            for dy in range(6):
                put(img, fx, fy + dy, PAL["stone_h"] if dy < 4 else PAL["stone_m"])
                if 1 <= dy <= 3:
                    put(img, fx + 1, fy + dy, GL_L)
            put(img, fx - 1, fy + 6, PAL["stone_m"])
            put(img, fx + 1, fy + 6, PAL["stone_m"])
        else:
            for dx in range(-3, 4):
                put(img, fx + dx, fy, PAL["stone_h"] if dx <= 1 else GL_L)
                if abs(dx) <= 1:
                    put(img, fx + dx, fy + 1, PAL["stone_m"])
            put(img, fx + 4, fy - 1, PAL["stone_m"])
            put(img, fx + 4, fy + 1, PAL["stone_m"])

    def draw_aframe_tent(img: Image.Image, tx: int, by: int, rx: int, h: int, crimson: bool = True, chimney: bool = False) -> None:
        """等距保暖 A 字冰钓帐篷（红白或青白配色 + 温暖发光门洞 + 积雪脊顶）"""
        draw_ground_shadow(img, tx, by + 3, rx + 5, 8, ICE_SHAD)
        c_d, c_m, c_h = (TENT_R_D, TENT_R_M, TENT_R_H) if crimson else (TENT_T_D, TENT_T_M, TENT_T_H)
        for dz in range(h):
            t = dz / max(1, h - 1)
            hw = max(2, int(round(rx * (1.0 - t * 0.78))))
            for dx in range(-hw, hw + 1):
                # 门洞（面向前左温暖发光）
                in_door = (dz < h * 0.56) and (-hw * 0.55 <= dx <= 1) and (dz < h * 0.56 - abs(dx + hw * 0.25) * 0.6)
                if in_door:
                    c = PAL["gold_h"] if dz < h * 0.36 else PAL["gold_m"]
                elif dz >= h - 3:
                    c = GL_HI
                elif dz % 5 == 0 and t < 0.75:
                    c = PAL["ivory_h"] if dx <= 0 else PAL["ivory_m"]
                elif dx < 0:
                    c = c_h if t > 0.4 else c_m
                else:
                    c = c_m if dx < hw * 0.5 else c_d
                put(img, tx + dx, by - dz, c)
        if chimney:
            cx_p = tx + rx // 3
            for dz in range(11):
                put(img, cx_p, by - h + 4 - dz, PAL["stone_m"])
                put(img, cx_p + 1, by - h + 4 - dz, PAL["stone_d"])
            put(img, cx_p, by - h - 7, PAL["stone_h"])

    def draw_sled(img: Image.Image, sx: int, sy: int) -> None:
        draw_line(img, sx - 9, sy + 2, sx + 9, sy + 2, PAL["wood_d"])
        draw_line(img, sx - 9, sy + 2, sx - 11, sy, PAL["wood_m"])
        draw_iso_box(img, sx, sy, 8, 4, 4, (PAL["wood_h"], PAL["wood_l"]), (PAL["wood_l"], PAL["wood_m"]), (PAL["wood_m"], PAL["wood_d"]), PAL["wood_d"], 15)

    # S1: 冰原钻孔
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fishing_hole(s1, CX - 4, CY + 6, r=10)
    # 小木桶
    draw_iso_box(s1, CX + 14, CY + 4, 5, 3, 7, (PAL["wood_h"], PAL["wood_l"]), (PAL["wood_l"], PAL["wood_m"]), (PAL["wood_m"], PAL["wood_d"]), PAL["wood_d"], 11)

    # S2: 钓竿暖炉
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fishing_hole(s2, CX - 8, CY + 8, r=10)
    # 支起的钓竿与鱼线
    draw_line(s2, CX - 24, CY + 10, CX - 10, CY - 12, PAL["wood_l"])
    draw_line(s2, CX - 10, CY - 12, CX - 8, CY + 7, GL_HI)
    # 小火炉与烧水壶
    draw_iso_box(s2, CX + 14, CY + 4, 6, 3, 7, (PAL["stone_l"], PAL["stone_m"]), (PAL["stone_m"], PAL["stone_d"]), (PAL["stone_d"], PAL["obs_d"]), PAL["obs_d"], 12)
    put(s2, CX + 14, CY + 2, PAL["lava_l"])
    put(s2, CX + 14, CY + 1, PAL["gold_h"])
    _ellipse(s2, CX + 14, CY - 5, 4, 3, lambda x, y, nx, ny: PAL["cloth_h"] if nx < 0 else PAL["cloth_m"])
    draw_silver_fish(s2, CX + 4, CY + 14, vertical=False)
    draw_silver_fish(s2, CX + 14, CY + 16, vertical=False)

    # S3: 暖光冰钓帐篷
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_aframe_tent(s3, CX - 14, CY + 4, 20, 26, crimson=True, chimney=True)
    draw_fishing_hole(s3, CX + 20, CY + 12, r=10)
    draw_line(s3, CX + 6, CY + 12, CX + 18, CY - 8, PAL["wood_l"])
    draw_line(s3, CX + 18, CY - 8, CX + 20, CY + 11, GL_HI)
    draw_sled(s3, CX + 30, CY - 2)
    draw_silver_fish(s3, CX + 8, CY + 18, vertical=False)
    _draw_snow_pine(s3, CX - 44, CY + 4, 18)

    # S4: 极地冰钓营地
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 双暖光冰钓帐篷（后左红白主帐 + 后右青白副帐，错落有致）
    draw_aframe_tent(s4, CX - 24, CY + 4, 22, 30, crimson=True, chimney=True)
    draw_aframe_tent(s4, CX + 28, CY - 2, 18, 24, crimson=False, chimney=False)
    # 帐篷间温暖灯串（连续弧线挂在两顶帐篷之间，零断层！）
    for i in range(44):
        u = i / 43.0
        lx = int(round((CX - 18) + u * 44))
        ly = int(round((CY - 22) + math.sin(u * math.pi) * 6))
        put(s4, lx, ly, PAL["wood_d"])
        if i % 9 == 4:
            put(s4, lx, ly + 1, PAL["gold_h"])
            put(s4, lx, ly + 2, PAL["gold_m"])
    # 木质晾鱼架（挂满 4 条银鱼！）
    draw_line(s4, CX - 48, CY + 16, CX - 48, CY - 2, PAL["wood_m"])
    draw_line(s4, CX - 26, CY + 18, CX - 26, CY, PAL["wood_m"])
    draw_line(s4, CX - 49, CY - 2, CX - 25, CY, PAL["wood_l"])
    for fx in (-44, -39, -34, -30):
        draw_silver_fish(s4, CX + fx, CY + 1, vertical=True)
    # 前中冰钓大冰洞 + 钓竿 + 物资雪橇 + 雪松
    draw_fishing_hole(s4, CX + 6, CY + 16, r=11)
    draw_line(s4, CX - 10, CY + 16, CX + 4, CY - 6, PAL["wood_l"])
    draw_line(s4, CX + 4, CY - 6, CX + 6, CY + 15, GL_HI)
    draw_sled(s4, CX + 38, CY + 14)
    _draw_snow_pine(s4, CX - 56, CY + 4, 19)
    _draw_snow_pine(s4, CX + 54, CY + 2, 17)

    base = "/assets/landmarks/ice/ice-fishing-camp"
    return save_landmark(
        pub / "ice/ice-fishing-camp",
        [s1, s2, s3, s4],
        {
            "id": "ice-fishing-camp",
            "name": "冰钓帐篷营地",
            "subtitle": "冰原钻孔 → 钓竿暖炉 → 暖光冰钓帐篷 → 极地冰钓营地",
            "theme": "ice",
            "medium": "ice",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "冰原钻孔", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "钓竿暖炉", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 14, "dy": 1, "color": "#ffaa38"}]},
                {"stage": 3, "label": "暖光冰钓帐篷", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -18, "dy": -4, "color": "#ffe28a"}]},
                {
                    "stage": 4,
                    "label": "极地冰钓营地",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -28, "dy": -4, "color": "#ffe89a"},
                        {"dx": 24, "dy": -8, "color": "#ffe28a"},
                        {"dx": 4, "dy": -16, "color": "#fff0a0"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -17, "dy": -34, "seed": 21},
                        {"type": "snowfall", "dx": 0, "dy": -30, "span": 62, "count": 12},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. ICE: 极地科考站 (polar-research-station)
# =============================================================================
def craft_polar_research_station(pub: Path) -> dict:
    """冰海：极地科考站：雪橇物资箱 → 高脚科考舱 → 雷达天线阵 → 极地科考基地"""
    W, H = 168, 142
    CX, CY = 84, 98

    ST_TOP = (PAL["stone_h"], PAL["stone_l"])
    ST_L = (PAL["stone_l"], PAL["stone_m"])
    ST_R = (PAL["stone_m"], PAL["stone_d"])
    ORG_TOP = (EXP_ORG_H, EXP_ORG_M)
    ORG_L = (EXP_ORG_M, EXP_ORG_D)
    ORG_R = (EXP_ORG_D, (132, 48, 18, 255))

    def draw_stilt_pod(img: Image.Image, px: int, by: int, rx: int, ry: int, pod_h: int, leg_h: int = 10, orange_band: bool = True) -> None:
        """高脚液压钢柱支撑的极地科考舱（暖光舷窗 + 极地橙警示条）"""
        draw_ground_shadow(img, px, by + 3, rx + 3, ry + 2, ICE_SHAD)
        # 4 根高脚钢柱
        for lx in (-rx + 3, -rx // 3, rx // 3, rx - 3):
            for dz in range(leg_h + 2):
                put(img, px + lx, by - dz, PAL["stone_d"] if dz % 2 == 0 else PAL["stone_m"])
                put(img, px + lx + 1, by - dz, PAL["obs_d"])
        # 主舱体
        draw_iso_box(img, px, by - leg_h, rx, ry, pod_h, ST_TOP, ST_L, ST_R, PAL["stone_d"], 31)
        if orange_band:
            # 极地高辨识橙色防风带
            for dx in range(-rx, rx + 1):
                v_bot = int(round(ry * (1 - abs(dx) / max(1, rx))))
                py = by - leg_h + v_bot - pod_h + 3
                put(img, px + dx, py, EXP_ORG_H if dx < 0 else EXP_ORG_M)
                put(img, px + dx, py + 1, EXP_ORG_M if dx < 0 else EXP_ORG_D)
        # 暖黄圆形科考舷窗
        for wx in (-rx // 2, -rx // 6, rx // 3):
            wy = by - leg_h - pod_h // 2 + int(round(ry * (1 - abs(wx) / max(1, rx))))
            put(img, px + wx, wy, PAL["gold_h"])
            put(img, px + wx + 1, wy, PAL["gold_m"])
            put(img, px + wx, wy - 1, PAL["gold_m"])

    def draw_radar_dish(img: Image.Image, rx_p: int, by: int, h: int = 14) -> None:
        for dz in range(h):
            put(img, rx_p, by - dz, PAL["stone_m"])
            put(img, rx_p + 1, by - dz, PAL["stone_d"])
        _ellipse(img, rx_p - 2, by - h - 2, 6, 4.5, lambda x, y, nx, ny: GL_HI if nx < 0 else (PAL["stone_l"] if ny < 0.2 else PAL["stone_d"]))
        draw_line(img, rx_p - 2, by - h - 2, rx_p - 6, by - h - 6, EXP_ORG_M)
        put(img, rx_p - 6, by - h - 6, PAL["tech_h"])

    def draw_snowcat(img: Image.Image, sx: int, sy: int) -> None:
        """极地履带雪地车（醒目科考橙车身 + 深灰履带 + 暖色车灯）"""
        draw_ground_shadow(img, sx, sy + 3, 12, 4, ICE_SHAD)
        # 履带
        for dx in range(-10, 11):
            put(img, sx + dx, sy + 1, PAL["obs_d"] if dx % 2 == 0 else PAL["stone_d"])
            put(img, sx + dx, sy + 2, PAL["obs_d"])
        # 橙色车身与驾驶舱
        draw_iso_box(img, sx, sy, 10, 5, 6, ORG_TOP, ORG_L, ORG_R, PAL["wood_d"], 41)
        # 前挡风玻璃与暖光车头灯
        for dx in range(-7, -1):
            put(img, sx + dx, sy - 4, PAL["tech_m"])
        put(img, sx - 9, sy - 1, PAL["gold_h"])

    # S1: 雪橇物资箱
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s1, CX, CY + 6, 26, 10, ICE_SHAD)
    draw_iso_box(s1, CX - 10, CY + 4, 10, 5, 9, ORG_TOP, ORG_L, ORG_R, PAL["wood_d"], 1)
    draw_iso_box(s1, CX + 10, CY + 6, 8, 4, 7, ST_TOP, ST_L, ST_R, PAL["stone_d"], 2)
    draw_iso_box(s1, CX, CY - 4, 7, 4, 6, ORG_TOP, ORG_L, ORG_R, PAL["wood_d"], 3)
    # 红色定位旗杆
    draw_line(s1, CX + 22, CY + 6, CX + 22, CY - 14, PAL["stone_m"])
    for dx in range(1, 7):
        put(s1, CX + 22 + dx, CY - 14, EXP_ORG_M)
        put(s1, CX + 22 + dx, CY - 13, EXP_ORG_H)

    # S2: 高脚科考舱
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_stilt_pod(s2, CX - 2, CY + 6, 20, 10, 14, leg_h=10, orange_band=True)
    draw_iso_box(s2, CX + 26, CY + 10, 7, 4, 6, ORG_TOP, ORG_L, ORG_R, PAL["wood_d"], 4)

    # S3: 雷达天线阵
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_stilt_pod(s3, CX - 18, CY + 6, 18, 9, 14, leg_h=10, orange_band=True)
    draw_stilt_pod(s3, CX + 22, CY, 16, 8, 12, leg_h=10, orange_band=True)
    # 空中连接走廊
    draw_iso_box(s3, CX + 3, CY - 8, 10, 4, 7, ST_TOP, ST_L, ST_R, PAL["stone_d"], 5)
    # 雷达碟形天线 + 太阳能板
    draw_radar_dish(s3, CX + 24, CY - 20, h=14)
    for sx_p in (-34, -24):
        draw_iso_box(s3, CX + sx_p, CY + 16, 6, 3, 2, (PAL["star_m"], PAL["star_d"]), (PAL["stone_m"], PAL["stone_d"]), (PAL["stone_d"], PAL["obs_d"]), PAL["obs_d"], 6)

    # S4: 极地科考基地
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 宏伟双高脚科考舱 + 中央测地线穹顶指挥舱（下压咬合零缝隙！）
    draw_stilt_pod(s4, CX - 30, CY + 8, 18, 9, 14, leg_h=10, orange_band=True)
    draw_stilt_pod(s4, CX + 30, CY + 2, 16, 8, 13, leg_h=10, orange_band=True)
    draw_stilt_pod(s4, CX, CY + 2, 22, 11, 15, leg_h=12, orange_band=True)
    # 测地线穹顶（压入指挥舱顶面）
    draw_dome(s4, CX, CY - 25, 17, 13, (GL_D, GL_M, GL_L, GL_HI), rim=EXP_ORG_M, finial=PAL["tech_h"])
    # 通信塔与雷达阵
    draw_radar_dish(s4, CX + 32, CY - 19, h=15)
    # 高耸通信天线桅杆 + 可见缆绳系留的白色探空测风球（缆绳连续无断层！）
    mast_x = CX - 32
    mast_top_y = CY - 34
    for dz in range(20):
        put(s4, mast_x, CY - 14 - dz, PAL["stone_m"] if dz % 2 == 0 else EXP_ORG_M)
        put(s4, mast_x + 1, CY - 14 - dz, PAL["stone_d"])
    # 连续系留缆绳直达探空测风球底部（彻底避免纵向透明断层！）
    ball_x, ball_y = CX - 26, CY - 56
    draw_line(s4, mast_x, mast_top_y, ball_x, ball_y + 8, PAL["stone_l"])
    draw_line(s4, mast_x + 1, mast_top_y, ball_x + 1, ball_y + 8, PAL["stone_m"])
    # 白色探空测风球（带橙色气象传感器吊舱）
    _ellipse(s4, ball_x, ball_y, 8.5, 9.0, lambda x, y, nx, ny: GL_HI if (-nx - ny) > 0.25 else (GL_L if (-nx - ny) > -0.35 else GL_M))
    put(s4, ball_x, ball_y + 9, EXP_ORG_M)
    put(s4, ball_x, ball_y + 10, EXP_ORG_H)
    # 前景履带雪地车 + 物资箱 + 暖光探照灯
    draw_snowcat(s4, CX + 8, CY + 22)
    draw_iso_box(s4, CX - 42, CY + 20, 7, 4, 6, ORG_TOP, ORG_L, ORG_R, PAL["wood_d"], 7)
    draw_sparkle(s4, CX, CY - 40, PAL["tech_h"], GL_L)

    base = "/assets/landmarks/ice/polar-research-station"
    return save_landmark(
        pub / "ice/polar-research-station",
        [s1, s2, s3, s4],
        {
            "id": "polar-research-station",
            "name": "极地科考站",
            "subtitle": "雪橇物资箱 → 高脚科考舱 → 雷达天线阵 → 探空测风球科考基地",
            "theme": "ice",
            "medium": "ice",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.38,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "雪橇物资箱", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "高脚科考舱", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": -6, "dy": -12, "color": "#ffe28a"}]},
                {"stage": 3, "label": "雷达天线阵", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -18, "dy": -12, "color": "#ffe28a"}, {"dx": 22, "dy": -18, "color": "#9cf4ff"}]},
                {
                    "stage": 4,
                    "label": "极地科考基地",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 0, "dy": -18, "color": "#ffe89a"},
                        {"dx": -30, "dy": -12, "color": "#ffe28a"},
                        {"dx": 30, "dy": -18, "color": "#9cf4ff"},
                    ],
                    "animFx": [
                        {"type": "snowfall", "dx": 0, "dy": -36, "span": 64, "count": 12},
                        {"type": "aurora_ribbon", "dx": 0, "dy": -62, "span": 60, "intensity": 1.05},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 4. ICE: 冰封气泡湖 (frozen-bubble-lake)
# =============================================================================
def craft_frozen_bubble_lake(pub: Path) -> dict:
    """冰海：冰封气泡湖：澄澈冰面 → 初层冰泡 → 多层叠泡 → 冰下发光鱼奇观"""
    W, H = 176, 130
    CX, CY = 88, 84

    LAKE_XD = (20, 48, 98, 255)
    LAKE_D = (34, 78, 146, 255)
    LAKE_M = (58, 122, 192, 255)
    LAKE_L = (104, 178, 232, 255)

    def draw_frozen_lake_surface(img: Image.Image, rx: int, ry: int, seed: int = 1) -> None:
        """锯齿羽化冰封深蓝宝石湖面（无厚饼干壁，自然嵌入冰海地皮）"""
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                edge = (hash2(dx // 2, dy // 2, seed) - 0.5) * 0.18
                if d + edge > 1.0:
                    continue
                if d > 0.88:
                    c = GL_HI if hash2(dx, dy, seed + 2) > 0.4 else GL_L
                elif d > 0.72:
                    c = LAKE_L if (dx + dy) % 3 != 0 else LAKE_M
                elif d > 0.42:
                    c = LAKE_M if (dx - dy) % 5 != 0 else LAKE_D
                else:
                    c = LAKE_D if hash2(dx, dy, seed + 4) > 0.35 else LAKE_XD
                put(img, CX + dx, CY + dy, c)
        # 精致白色冰裂纹
        draw_line(img, CX - int(rx * 0.65), CY - int(ry * 0.2), CX - int(rx * 0.1), CY + int(ry * 0.1), GL_L)
        draw_line(img, CX - int(rx * 0.1), CY + int(ry * 0.1), CX + int(rx * 0.5), CY - int(ry * 0.25), GL_HI)
        draw_line(img, CX - int(rx * 0.1), CY + int(ry * 0.1), CX + int(rx * 0.2), CY + int(ry * 0.45), GL_L)

    def draw_bubble_column(img: Image.Image, bx: int, by: int, layers: int = 4, top_r: float = 5.5) -> None:
        """亚伯拉罕湖经典多层甲烷冰泡柱：越深越小越透蓝，顶层雪白晶亮！"""
        for layer in range(layers - 1, -1, -1):
            depth = layer / max(1, layers - 1)
            r = max(1.6, top_r * (1.0 - depth * 0.55))
            oy = int(round(layer * 3.0))
            ox = int(round(math.sin(layer * 1.4 + bx) * 1.2))
            if layer == 0:
                col_hi, col_mid = GL_HI, GL_L
            elif layer == 1:
                col_hi, col_mid = GL_L, PAL["tech_h"]
            elif layer == 2:
                col_hi, col_mid = PAL["tech_m"], LAKE_L
            else:
                col_hi, col_mid = LAKE_L, LAKE_M
            _ellipse(img, bx + ox, by + oy, r, r * 0.52, lambda x, y, nx, ny, ch=col_hi, cm=col_mid: ch if ny < 0.1 else cm)

    def draw_ice_fish_silhouette(img: Image.Image, fx: int, fy: int, facing: int = 1) -> None:
        """冰下晶莹发光的冰蓝游鱼剪影"""
        _ellipse(img, fx, fy, 6.5, 2.4, lambda x, y, nx, ny: PAL["tech_h"] if abs(ny) < 0.45 else PAL["tech_m"])
        # 鱼尾
        tx = fx - facing * 7
        for dy in (-2, -1, 0, 1, 2):
            put(img, tx - facing * abs(dy // 2), fy + dy, PAL["tech_m"] if abs(dy) <= 1 else LAKE_L)

    def draw_snow_rock(img: Image.Image, rx_p: int, ry_p: int, r: int = 7) -> None:
        _ellipse(img, rx_p, ry_p, r, r * 0.68, lambda x, y, nx, ny: GL_HI if ny < -0.15 else (PAL["stone_l"] if nx < 0 else PAL["stone_d"]))

    # S1: 澄澈冰面
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_frozen_lake_surface(s1, 40, 18, seed=1)

    # S2: 初层冰泡
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_frozen_lake_surface(s2, 52, 22, seed=2)
    for bx, by, br in ((-22, -4, 4.5), (-4, 4, 5.2), (16, -6, 4.8), (24, 6, 4.0), (-14, 10, 3.8), (6, -10, 4.0)):
        draw_bubble_column(s2, CX + bx, CY + by, layers=2, top_r=br)

    # S3: 多层叠泡
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_frozen_lake_surface(s3, 64, 26, seed=3)
    for bx, by, lyr, br in (
        (-36, -2, 4, 5.5), (-20, -10, 4, 5.0), (-16, 6, 5, 6.2),
        (0, -4, 5, 6.5), (12, 8, 4, 5.6), (26, -8, 4, 5.2),
        (38, 2, 4, 4.8), (-4, 14, 3, 4.5), (22, 14, 3, 4.2), (-32, 10, 3, 4.2),
    ):
        draw_bubble_column(s3, CX + bx, CY + by, layers=lyr, top_r=br)

    # S4: 冰下发光鱼奇观
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_frozen_lake_surface(s4, 70, 29, seed=4)
    # 冰下幽蓝发光游鱼群（先画在冰泡深层之间营造冰下透视！）
    draw_ice_fish_silhouette(s4, CX - 26, CY + 2, facing=1)
    draw_ice_fish_silhouette(s4, CX + 14, CY - 8, facing=-1)
    draw_ice_fish_silhouette(s4, CX + 2, CY + 12, facing=1)
    draw_ice_fish_silhouette(s4, CX + 34, CY + 6, facing=-1)
    # 密集多层 3D 视差冻结气泡柱
    for bx, by, lyr, br in (
        (-42, -4, 4, 5.5), (-28, -12, 4, 5.2), (-18, 6, 5, 6.2),
        (-4, -8, 5, 6.6), (6, 4, 5, 6.0), (24, -10, 4, 5.6),
        (40, -2, 4, 5.0), (-36, 12, 4, 4.8), (-10, 16, 4, 5.0),
        (22, 14, 4, 4.8), (46, 8, 3, 4.2), (10, -18, 3, 4.5),
    ):
        draw_bubble_column(s4, CX + bx, CY + by, layers=lyr, top_r=br)
    # 湖岸四周雪覆怪石、晶莹冰棱与极地雪松（极大拉开 S3→S4 视觉丰度！）
    draw_snow_rock(s4, CX - 60, CY - 8, 9)
    draw_snow_rock(s4, CX + 58, CY - 10, 10)
    draw_snow_rock(s4, CX - 52, CY + 14, 7)
    draw_snow_rock(s4, CX + 52, CY + 16, 8)
    _draw_snow_pine(s4, CX - 62, CY - 10, 22)
    _draw_snow_pine(s4, CX - 48, CY - 18, 17)
    _draw_snow_pine(s4, CX + 60, CY - 12, 21)
    _draw_snow_pine(s4, CX + 44, CY - 20, 16)
    draw_crystal(s4, CX - 34, CY - 22, 11, 3, (GL_D, GL_M, GL_L, GL_HI))
    draw_crystal(s4, CX + 32, CY - 22, 12, 3, (GL_D, GL_M, GL_L, GL_HI))
    draw_sparkle(s4, CX - 4, CY - 10, GL_HI, PAL["tech_h"])
    draw_sparkle(s4, CX + 14, CY - 8, GL_HI, PAL["tech_h"])

    base = "/assets/landmarks/ice/frozen-bubble-lake"
    return save_landmark(
        pub / "ice/frozen-bubble-lake",
        [s1, s2, s3, s4],
        {
            "id": "frozen-bubble-lake",
            "name": "冰封气泡湖",
            "subtitle": "澄澈冰面 → 初层冰泡 → 多层叠泡 → 冰下发光鱼奇观",
            "theme": "ice",
            "medium": "ice",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.38,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "澄澈冰面", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "初层冰泡", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "多层叠泡", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "冰下发光鱼奇观",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -26, "dy": 2, "color": "#9cf4ff"},
                        {"dx": 14, "dy": -8, "color": "#9cf4ff"},
                        {"dx": 2, "dy": 12, "color": "#ccf8ff"},
                    ],
                    "animFx": [
                        {"type": "snowfall", "dx": 0, "dy": -26, "span": 64, "count": 12},
                        {"type": "fireflies", "dx": 0, "dy": 0, "rx": 58, "ry": 22, "count": 12, "color": "#9cf4ff"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 5. ICE: 雪人工坊广场 (snowman-workshop)
# =============================================================================
def craft_snowman_workshop(pub: Path) -> dict:
    """冰海：雪人工坊广场：滚雪堆 → 围巾雪人 → 雪人家族 → 雪人工坊狂欢"""
    W, H = 174, 136
    CX, CY = 87, 92

    SCARF_R = (212, 54, 52, 255)
    SCARF_B = (54, 136, 206, 255)
    SCARF_G = (64, 162, 92, 255)

    def draw_snowball(img: Image.Image, sx: int, sy: int, r: float) -> None:
        _ellipse(
            img,
            sx,
            sy,
            r,
            r * 0.92,
            lambda x, y, nx, ny: GL_HI if (-nx - ny) > 0.15 else (GL_L if (-nx - ny) > -0.45 else GL_M),
        )

    def draw_snowman(
        img: Image.Image,
        sx: int,
        by: int,
        scale: float = 1.0,
        hat: str = "tophat",
        scarf_c: RGBA = SCARF_R,
    ) -> None:
        """高辨识度 3 层圆滚滚雪人（胡萝卜鼻、煤球眼、围巾、树枝手、礼帽/毛线帽/皇冠）"""
        r1 = 8.5 * scale
        r2 = 6.2 * scale
        r3 = 4.6 * scale
        draw_ground_shadow(img, sx, by + 2, r1 + 2, 3.5 * scale, ICE_SHAD)
        y1 = int(round(by - r1 * 0.7))
        y2 = int(round(y1 - r1 * 0.85 - r2 * 0.55))
        y3 = int(round(y2 - r2 * 0.85 - r3 * 0.55))
        draw_snowball(img, sx, y1, r1)
        draw_snowball(img, sx, y2, r2)
        # 煤球纽扣与树枝手臂
        put(img, sx, y2 - 1, PAL["obs_d"])
        put(img, sx, y2 + 2, PAL["obs_d"])
        draw_line(img, int(round(sx - r2)), y2, int(round(sx - r2 - 6 * scale)), int(round(y2 - 4 * scale)), PAL["wood_m"])
        draw_line(img, int(round(sx + r2)), y2, int(round(sx + r2 + 6 * scale)), int(round(y2 - 5 * scale)), PAL["wood_m"])
        # 温暖围巾（含飘带）
        for dx in range(-int(round(r3)), int(round(r3)) + 1):
            put(img, sx + dx, y2 - int(round(r2 * 0.72)), scarf_c)
            put(img, sx + dx, y2 - int(round(r2 * 0.72)) + 1, scarf_c)
        for dy in range(int(round(6 * scale))):
            put(img, sx + int(round(r3 * 0.65)), y2 - int(round(r2 * 0.72)) + dy, scarf_c)
            put(img, sx + int(round(r3 * 0.65)) + 1, y2 - int(round(r2 * 0.72)) + dy, scarf_c)
        # 雪人头 + 煤球眼 + 胡萝卜尖鼻
        draw_snowball(img, sx, y3, r3)
        put(img, sx - max(1, int(round(1.6 * scale))), y3 - 1, PAL["obs_d"])
        put(img, sx + max(1, int(round(1.6 * scale))), y3 - 1, PAL["obs_d"])
        for nx_c in range(1, max(3, int(round(4 * scale)))):
            put(img, sx + nx_c, y3 + 1, EXP_ORG_M if nx_c < 3 else EXP_ORG_H)
        # 帽子/皇冠（紧贴头顶零缝隙！）
        ht_y = int(round(y3 - r3 * 0.75))
        if hat == "tophat":
            for dx in range(-int(round(r3 * 1.15)), int(round(r3 * 1.15)) + 1):
                put(img, sx + dx, ht_y, PAL["obs_d"])
            for dz in range(1, max(4, int(round(6 * scale)))):
                for dx in range(-int(round(r3 * 0.72)), int(round(r3 * 0.72)) + 1):
                    put(img, sx + dx, ht_y - dz, SCARF_R if dz == 1 else (PAL["obs_m"] if dx < 0 else PAL["obs_d"]))
        elif hat == "beanie":
            draw_dome(img, sx, ht_y + 1, max(3, int(round(r3 * 0.95))), max(3, int(round(r3 * 0.85))), (PAL["cloth_d"], scarf_c, PAL["cloth_h"], GL_HI))
            put(img, sx, ht_y - max(3, int(round(r3 * 0.85))), GL_HI)
        elif hat == "crown":
            for dx in range(-int(round(r3 * 0.85)), int(round(r3 * 0.85)) + 1):
                put(img, sx + dx, ht_y, PAL["gold_d"])
                put(img, sx + dx, ht_y - 1, PAL["gold_m"])
                if abs(dx) in (0, int(round(r3 * 0.75))):
                    put(img, sx + dx, ht_y - 2, PAL["gold_l"])
                    put(img, sx + dx, ht_y - 3, PAL["gold_h"])
                elif abs(dx) < int(round(r3 * 0.65)):
                    put(img, sx + dx, ht_y - 2, PAL["gold_l"])

    # S1: 滚雪堆
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s1, CX - 6, CY + 6, 14, 5, ICE_SHAD)
    draw_snowball(s1, CX - 8, CY + 1, 9.5)
    draw_snowball(s1, CX + 8, CY + 4, 6.5)
    # 装胡萝卜和围巾的小木篮
    draw_iso_box(s1, CX + 22, CY + 8, 6, 3, 5, (PAL["wood_h"], PAL["wood_l"]), (PAL["wood_l"], PAL["wood_m"]), (PAL["wood_m"], PAL["wood_d"]), PAL["wood_d"], 51)
    put(s1, CX + 20, CY + 2, EXP_ORG_M)
    put(s1, CX + 22, CY + 1, SCARF_R)
    put(s1, CX + 24, CY + 2, EXP_ORG_H)

    # S2: 围巾雪人
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_snowman(s2, CX - 2, CY + 8, scale=1.15, hat="tophat", scarf_c=SCARF_R)
    draw_iso_box(s2, CX + 22, CY + 10, 6, 3, 5, (PAL["wood_h"], PAL["wood_l"]), (PAL["wood_l"], PAL["wood_m"]), (PAL["wood_m"], PAL["wood_d"]), PAL["wood_d"], 52)
    put(s2, CX + 22, CY + 4, EXP_ORG_M)

    # S3: 雪人家族
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 弧形雪堡矮墙
    for bx in range(-36, 37, 8):
        by_w = int(round((bx / 36.0) ** 2 * 6))
        draw_iso_box(s3, CX + bx, CY - 4 + by_w, 5, 3, 7, (GL_HI, GL_L), (GL_L, GL_M), (GL_M, GL_D), GL_D, 53)
    # 3 个不同造型的雪人家族（高礼帽爸爸、毛线帽妈妈、迷你雪娃）
    draw_snowman(s3, CX - 18, CY + 10, scale=1.18, hat="tophat", scarf_c=SCARF_R)
    draw_snowman(s3, CX + 14, CY + 12, scale=0.98, hat="beanie", scarf_c=SCARF_B)
    draw_snowman(s3, CX + 2, CY + 18, scale=0.68, hat="beanie", scarf_c=SCARF_G)
    _draw_snow_pine(s3, CX - 44, CY + 6, 18)

    # S4: 雪人工坊狂欢
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 后左温馨木制热可可/围巾工坊摊位（暖光窗口 + 积雪坡屋顶 + 烟囱）
    draw_ground_shadow(s4, CX - 32, CY + 6, 22, 10, ICE_SHAD)
    draw_iso_box(
        s4,
        CX - 32,
        CY + 2,
        18,
        9,
        16,
        (PAL["wood_h"], PAL["wood_l"]),
        (PAL["wood_l"], PAL["wood_m"]),
        (PAL["wood_m"], PAL["wood_d"]),
        PAL["wood_d"],
        61,
    )
    # 温暖发光窗口与挂围巾摊台
    for dy in range(6):
        for dx in range(-7, 2):
            put(s4, CX - 34 + dx, CY - 4 - dy, PAL["gold_h"] if dy < 4 else PAL["gold_m"])
    draw_gable_roof(s4, CX - 32, CY - 14, 21, 11, 13, GL_HI, GL_L, GL_HI, upturn=False)
    # 石砌烟囱
    draw_iso_box(s4, CX - 22, CY - 22, 3, 2, 9, (PAL["stone_h"], PAL["stone_l"]), (PAL["stone_l"], PAL["stone_m"]), (PAL["stone_m"], PAL["stone_d"]), PAL["obs_d"], 62)
    # 广场后方暖灯木拱门（高挑架在雪人国王身后，避免遮挡雪人主体，零断层！）
    draw_line(s4, CX - 10, CY + 8, CX - 10, CY - 24, PAL["wood_m"])
    draw_line(s4, CX + 48, CY + 4, CX + 48, CY - 26, PAL["wood_m"])
    for i in range(59):
        u = i / 58.0
        ax = CX - 10 + i
        ay = int(round((CY - 24) * (1 - u) + (CY - 26) * u - math.sin(u * math.pi) * 10))
        put(s4, ax, ay, PAL["wood_l"])
        if i % 10 == 5:
            put(s4, ax, ay + 1, PAL["gold_h"])
            put(s4, ax, ay + 2, SCARF_R if (i // 10) % 2 == 0 else PAL["gold_m"])
    # 中心偏右巨型皇冠雪人国王 + 两位雪人助手（立于拱门前方，主角醒目！）
    draw_snowman(s4, CX + 18, CY + 10, scale=1.42, hat="crown", scarf_c=SCARF_R)
    draw_snowman(s4, CX - 6, CY + 18, scale=0.82, hat="beanie", scarf_c=SCARF_B)
    draw_snowman(s4, CX + 42, CY + 16, scale=0.78, hat="tophat", scarf_c=SCARF_G)
    # 前景堆叠雪球金字塔
    for sx_b, sy_b in ((-36, 20), (-29, 21), (-22, 20), (-33, 16), (-26, 16), (-29, 12)):
        draw_snowball(s4, CX + sx_b, CY + sy_b, 3.6)
    _draw_snow_pine(s4, CX - 58, CY + 4, 20)
    _draw_snow_pine(s4, CX + 58, CY + 4, 20)

    base = "/assets/landmarks/ice/snowman-workshop"
    return save_landmark(
        pub / "ice/snowman-workshop",
        [s1, s2, s3, s4],
        {
            "id": "snowman-workshop",
            "name": "雪人工坊广场",
            "subtitle": "滚雪堆 → 围巾雪人 → 雪人家族 → 雪人工坊狂欢",
            "theme": "ice",
            "medium": "ice",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.38,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "滚雪堆", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "围巾雪人", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "雪人家族", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "雪人工坊狂欢",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -36, "dy": -6, "color": "#ffe89a"},
                        {"dx": 18, "dy": -20, "color": "#fff0a0"},
                    ],
                    "animFx": [
                        {"type": "snowfall", "dx": 0, "dy": -34, "span": 64, "count": 14},
                        {"type": "chimney_smoke", "dx": -22, "dy": -32, "seed": 31},
                        {"type": "fireflies", "dx": 8, "dy": -14, "rx": 52, "ry": 22, "count": 10, "color": "#ffe89a"},
                    ],
                },
            ],
        },
    )


def build_pack_batch5_ice(pub: Path) -> list[dict]:
    return [
        craft_emperor_penguin_colony(pub),
        craft_ice_fishing_camp(pub),
        craft_polar_research_station(pub),
        craft_frozen_bubble_lake(pub),
        craft_snowman_workshop(pub),
    ]
