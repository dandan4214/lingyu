"""
灵屿 · 第五批精选扩充（毒沼 Swamp × 5 套高精雕奇观）
1. bald-cypress-knees    — 落羽杉气根林 (nature)
2. wisp-lantern-boardwalk — 鬼火引路小径 (sanctuary)
3. moss-stone-golem      — 苔藓石巨人 (wonder)
4. slime-mold-network    — 黏菌荧光网络 (nature)
5. beaver-log-dam        — 河狸水坝湿地 (sanctuary)
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    PAL,
    draw_3d_tapered_tube,
    draw_canopy,
    draw_dome,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_sparkle,
    draw_thick_seg,
    draw_willow,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

# 毒沼通用暗苔/泥炭/幽水色板（与 swamp 地皮 #4B5E4C 高度融合）
SWAMP_MIRE_D = (34, 48, 38, 255)
SWAMP_MIRE_M = (48, 66, 52, 255)
SWAMP_MIRE_L = (66, 88, 68, 255)
SWAMP_POOL = (
    (30, 50, 46, 255),
    (44, 74, 68, 255),
    (64, 102, 92, 255),
    (112, 168, 148, 255),
)
SWAMP_SHAD = (36, 48, 38, 255)
MOSS_D = (44, 78, 48, 255)
MOSS_M = (68, 114, 64, 255)
MOSS_L = (106, 156, 86, 255)
MOSS_H = (152, 198, 118, 255)
SPANISH_MOSS_T = (128, 168, 118, 255)
SPANISH_MOSS_M = (156, 194, 142, 255)
SPANISH_MOSS_B = (188, 218, 174, 255)


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _draw_marsh_orchid(img: Image.Image, cx: int, by: int) -> None:
    """绘制一簇发光紫沼兰花"""
    for dx in (-2, 0, 2):
        put(img, cx + dx, by, MOSS_D)
        put(img, cx + dx, by - 1, MOSS_L)
    put(img, cx, by - 2, MOSS_M)
    put(img, cx, by - 3, PAL["shroom_m"])
    put(img, cx - 1, by - 4, PAL["shroom_l"])
    put(img, cx + 1, by - 4, PAL["shroom_h"])
    put(img, cx, by - 5, PAL["shroom_p"])


def _draw_cattail(img: Image.Image, cx: int, by: int, h: int = 11) -> None:
    for dy in range(h):
        ox = int(round(math.sin(dy * 0.25) * 0.7))
        put(img, cx + ox, by - dy, MOSS_M if dy < h - 4 else PAL["wood_m"])
        if h - 5 <= dy <= h - 2:
            put(img, cx + ox - 1, by - dy, PAL["wood_d"])
            put(img, cx + ox + 1, by - dy, PAL["wood_l"])


# =============================================================================
# 1. SWAMP: 落羽杉气根林 (bald-cypress-knees)
# =============================================================================
def craft_bald_cypress_knees(pub: Path) -> dict:
    """毒沼：落羽杉气根林：沼泽膝根 → 巨杉树干 → 垂挂松萝 → 浓雾古杉林"""
    W, H = 176, 142
    CX, CY = 88, 96

    BARK_XD = (66, 36, 26, 255)
    BARK_D = (94, 52, 36, 255)
    BARK_M = (128, 74, 48, 255)
    BARK_L = (162, 98, 64, 255)
    BARK_H = (192, 128, 86, 255)
    CYPRESS_CANOPY = (
        (34, 64, 44, 255),
        (50, 92, 58, 255),
        (74, 126, 74, 255),
        (108, 162, 94, 255),
        (152, 198, 124, 255),
    )

    def draw_knee(img: Image.Image, kx: int, ky: int, h: int, r: int = 2) -> None:
        """红棕色圆锥形落羽杉呼吸气根（膝根），底部带水波纹"""
        put(img, kx - r - 1, ky + 1, SWAMP_POOL[2])
        put(img, kx + r + 1, ky + 1, SWAMP_POOL[2])
        for dz in range(h):
            t = dz / max(1, h - 1)
            hw = max(0, int(round(r * (1.0 - t * 0.72))))
            lean = int(round(math.sin(t * 2.4 + kx) * 0.6))
            for dx in range(-hw, hw + 1):
                c = BARK_H if (dx < 0 and t > 0.6) else (BARK_L if dx <= 0 else (BARK_M if dx < hw else BARK_D))
                put(img, kx + dx + lean, ky - dz, c)

    def draw_cypress_trunk(img: Image.Image, tx: int, by: int, h: int, base_r: int, top_r: int, seed: int = 1) -> None:
        """宽大板根纵槽落羽杉树干（底部向水中优雅扩张，带纵棱和苔藓斑）"""
        for dz in range(h):
            t = dz / max(1, h - 1)
            flare = math.exp(-t * 4.5) * (base_r - top_r)
            hw = max(2, int(round(top_r + flare)))
            ox = int(round(math.sin(t * 2.2 + seed) * 1.4))
            for dx in range(-hw, hw + 1):
                flute = (dx + (dz // 5)) % 3 == 0 and t < 0.55
                if t < 0.22 and hash2(dx, dz, seed) > 0.68:
                    c = MOSS_M if dx <= 0 else MOSS_D
                elif flute:
                    c = BARK_XD if dx > 0 else BARK_D
                elif dx < -hw * 0.25:
                    c = BARK_L if hash2(dx, dz, seed + 2) > 0.35 else BARK_H
                elif dx <= hw * 0.35:
                    c = BARK_M
                else:
                    c = BARK_D if dx < hw - 1 else BARK_XD
                put(img, tx + ox + dx, by - dz, c)

    def draw_cypress_tree(img: Image.Image, tx: int, by: int, trunk_h: int, base_r: int, top_r: int, crown_rx: int, crown_ry: int, with_moss: bool, seed: int) -> None:
        draw_cypress_trunk(img, tx, by, trunk_h, base_r, top_r, seed)
        cy_top = by - trunk_h
        # 羽状分层平展树冠
        draw_canopy(img, tx - crown_rx // 3, cy_top + 2, int(crown_rx * 0.72), int(crown_ry * 0.72), CYPRESS_CANOPY, seed + 1)
        draw_canopy(img, tx + crown_rx // 3, cy_top + 1, int(crown_rx * 0.68), int(crown_ry * 0.68), CYPRESS_CANOPY, seed + 2)
        draw_canopy(img, tx, cy_top - crown_ry // 2, crown_rx, crown_ry, CYPRESS_CANOPY, seed + 3)
        if with_moss:
            draw_willow(
                img,
                tx,
                cy_top + 3,
                int(crown_rx * 0.92),
                max(6, crown_rx // 3),
                max(10, trunk_h // 2),
                SPANISH_MOSS_T,
                SPANISH_MOSS_M,
                SPANISH_MOSS_B,
                seed + 9,
            )

    # S1: 沼泽膝根
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX - 4, CY + 4, 30, 12, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    for kx, ky, kh, kr in (
        (-16, 4, 10, 3), (-8, 8, 13, 3), (-1, 2, 8, 2),
        (7, 7, 11, 3), (15, 3, 9, 2), (-20, 9, 7, 2), (20, 8, 6, 2),
    ):
        draw_knee(s1, CX + kx, CY + ky, kh, kr)

    # S2: 巨杉树干
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s2, CX, CY + 6, 44, 17, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    draw_cypress_trunk(s2, CX - 16, CY + 6, 36, 11, 5, seed=11)
    draw_cypress_trunk(s2, CX + 18, CY + 2, 28, 9, 4, seed=12)
    # 少量初生细枝
    draw_thick_seg(s2, CX - 16, CY - 24, CX - 28, CY - 32, 2.0, 1.0, (BARK_D, BARK_M, BARK_L, BARK_H))
    draw_thick_seg(s2, CX - 14, CY - 26, CX - 2, CY - 34, 2.0, 1.0, (BARK_D, BARK_M, BARK_L, BARK_H))
    draw_thick_seg(s2, CX + 18, CY - 20, CX + 29, CY - 27, 1.8, 1.0, (BARK_D, BARK_M, BARK_L, BARK_H))
    for kx, ky, kh, kr in (
        (-30, 10, 10, 3), (-22, 14, 12, 3), (-4, 12, 9, 2),
        (6, 14, 11, 3), (28, 10, 9, 2), (34, 6, 7, 2),
    ):
        draw_knee(s2, CX + kx, CY + ky, kh, kr)

    # S3: 垂挂松萝
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s3, CX, CY + 8, 56, 21, SWAMP_POOL, MOSS_M, SWAMP_MIRE_D)
    draw_cypress_tree(s3, CX + 22, CY + 2, 36, 10, 4, 22, 11, with_moss=True, seed=21)
    draw_cypress_tree(s3, CX - 18, CY + 8, 46, 13, 5, 28, 13, with_moss=True, seed=22)
    for kx, ky, kh, kr in (
        (-40, 12, 11, 3), (-28, 17, 13, 3), (-6, 15, 10, 2),
        (8, 17, 12, 3), (32, 13, 10, 3), (42, 8, 8, 2),
    ):
        draw_knee(s3, CX + kx, CY + ky, kh, kr)
    _draw_marsh_orchid(s3, CX - 4, CY + 12)

    # S4: 浓雾古杉林
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 广域发光雾池
    draw_pool(s4, CX, CY + 10, 68, 25, SWAMP_POOL, MOSS_M, SWAMP_MIRE_D)
    # 池面微光雾斑
    for mx, my, mrx, mry in ((-26, 14, 14, 4), (16, 18, 16, 5), (34, 6, 12, 4)):
        _ellipse(s4, CX + mx, CY + my, mrx, mry, lambda x, y, nx, ny: PAL["neon_g"] if (x + y) % 4 == 0 else PAL["tech_m"] if (x + y) % 5 == 0 else None)
    # 后排右中与远左古杉
    draw_cypress_tree(s4, CX + 34, CY - 2, 42, 11, 5, 24, 12, with_moss=True, seed=31)
    draw_cypress_tree(s4, CX - 42, CY + 4, 38, 10, 4, 22, 11, with_moss=True, seed=32)
    # 核心超高落羽古杉王（偏后左，打破对称！）
    draw_cypress_tree(s4, CX - 14, CY + 8, 58, 16, 6, 36, 16, with_moss=True, seed=33)
    # 前右中型斜生古杉
    draw_cypress_tree(s4, CX + 18, CY + 14, 40, 12, 5, 25, 12, with_moss=True, seed=34)
    # 满布水池的气根丛与紫沼兰花
    for kx, ky, kh, kr in (
        (-56, 14, 10, 3), (-46, 20, 12, 3), (-30, 22, 13, 3), (-10, 24, 11, 3),
        (4, 21, 10, 2), (28, 24, 12, 3), (44, 18, 11, 3), (54, 12, 9, 2),
        (-2, 12, 9, 2), (48, 4, 8, 2),
    ):
        draw_knee(s4, CX + kx, CY + ky, kh, kr)
    for ox, oy in ((-34, 18), (-2, 22), (34, 20), (50, 12), (-48, 12)):
        _draw_marsh_orchid(s4, CX + ox, CY + oy)
    draw_sparkle(s4, CX - 26, CY - 28, PAL["shroom_p"], PAL["neon_g"])
    draw_sparkle(s4, CX + 22, CY - 18, PAL["tech_h"], PAL["neon_g"])

    base = "/assets/landmarks/swamp/bald-cypress-knees"
    return save_landmark(
        pub / "swamp/bald-cypress-knees",
        [s1, s2, s3, s4],
        {
            "id": "bald-cypress-knees",
            "name": "落羽杉气根林",
            "subtitle": "沼泽膝根 → 巨杉树干 → 垂挂松萝 → 浓雾古杉林",
            "theme": "swamp",
            "medium": "swamp",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.38,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "沼泽膝根", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "巨杉树干", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "垂挂松萝", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "浓雾古杉林",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -26, "dy": 14, "color": "#84f2a8"},
                        {"dx": 16, "dy": 18, "color": "#d498f8"},
                    ],
                    "animFx": [
                        {"type": "purple_spores", "dx": 0, "dy": -16, "rx": 58, "ry": 26, "count": 12},
                        {"type": "fireflies", "dx": 0, "dy": -10, "rx": 56, "ry": 24, "count": 10, "color": "#84f2a8"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 2. SWAMP: 鬼火引路小径 (wisp-lantern-boardwalk)
# =============================================================================
def craft_wisp_lantern_boardwalk(pub: Path) -> dict:
    """毒沼：鬼火引路小径：腐木栈道 → 孤灯鬼火 → 鬼火成列 → 幽境石门小径"""
    W, H = 172, 134
    CX, CY = 86, 90

    PLANK_D = (62, 42, 30, 255)
    PLANK_M = (90, 62, 42, 255)
    PLANK_L = (122, 86, 56, 255)
    WISP_C_CORE = (232, 254, 255, 255)
    WISP_C_MID = (108, 234, 255, 255)
    WISP_V_CORE = (248, 224, 255, 255)
    WISP_V_MID = (182, 114, 246, 255)

    def draw_boardwalk_path(img: Image.Image, pts: list[tuple[int, int]], width: int = 8) -> None:
        """绘制蜿蜒腐木栈道（先铺底泥暗影+木桩，再逐块铺倾斜木板与苔藓）"""
        for i in range(len(pts) - 1):
            x0, y0 = pts[i]
            x1, y1 = pts[i + 1]
            dist = max(1, int(math.hypot(x1 - x0, y1 - y0)))
            steps = max(2, dist // 3)
            dx_u = (x1 - x0) / dist
            dy_u = (y1 - y0) / dist
            # 垂直于路径的法向量
            nx_u, ny_u = -dy_u, dx_u
            for s in range(steps + 1):
                u = s / steps
                px = x0 + (x1 - x0) * u
                py = y0 + (y1 - y0) * u
                # 底部泥影
                draw_ground_shadow(img, px, py + 3, width * 0.72, 3.2, SWAMP_MIRE_D)
                # 单块木板（留 1px 缝隙，带轻微歪斜感）
                tilt = (hash2(int(px), int(py), 7) - 0.5) * 1.4
                for t_i in range(-width, width + 1):
                    bx = int(round(px + nx_u * t_i))
                    by = int(round(py + ny_u * t_i * 0.55 + tilt * (t_i / max(1, width))))
                    moss = hash2(bx, by, 13) > 0.80
                    c = MOSS_L if moss else (PLANK_L if t_i < -width * 0.2 else (PLANK_M if t_i < width * 0.5 else PLANK_D))
                    put(img, bx, by, c)
                    put(img, bx, by + 1, PLANK_D)

    def draw_wisp_post(img: Image.Image, px: int, by: int, h: int = 18, cyan: bool = True, lean: int = 1) -> None:
        """歪斜苔木提灯柱 + 发光鬼火"""
        for dz in range(h):
            ox = int(round((dz / max(1, h)) * 3 * lean))
            put(img, px + ox, by - dz, PLANK_M if dz % 3 != 0 else MOSS_M)
            put(img, px + ox + 1, by - dz, PLANK_D)
        tx = px + 3 * lean
        ty = by - h
        # 弯曲横臂
        for i in range(6):
            put(img, tx + i * lean, ty - (1 if i in (2, 3) else 0), PLANK_L if i < 3 else PLANK_D)
        lx = tx + 5 * lean
        ly = ty + 3
        # 细链连接（确保零断层）
        for dy in range(1, 3):
            put(img, lx, ty + dy, PAL["stone_d"])
        # 鬼火核心与外晕
        core, mid = (WISP_C_CORE, WISP_C_MID) if cyan else (WISP_V_CORE, WISP_V_MID)
        _ellipse(img, lx, ly + 1, 3.2, 3.8, lambda x, y, nx, ny: core if (nx * nx + ny * ny) < 0.28 else mid)
        put(img, lx, ly - 3, mid)
        put(img, lx, ly - 4, core)

    def draw_ancient_archway(img: Image.Image, cx: int, by: int) -> None:
        """3/4 等距苔藓符文古石门（厚重双石柱 + 雕刻门楣 + 发光符文 + 垂藤）"""
        draw_ground_shadow(img, cx, by + 4, 28, 10, SWAMP_MIRE_D)
        stone_top = (PAL["stone_h"], PAL["stone_l"])
        stone_l = (PAL["stone_l"], PAL["stone_m"])
        stone_r = (PAL["stone_m"], PAL["stone_d"])
        # 左右厚重石柱（等距错位形成 3/4 透视）
        draw_iso_box(img, cx - 15, by + 2, 7, 4, 34, stone_top, stone_l, stone_r, SWAMP_MIRE_D, 41)
        draw_iso_box(img, cx + 15, by - 4, 7, 4, 34, stone_top, stone_l, stone_r, SWAMP_MIRE_D, 42)
        # 门楣横梁（向下咬合石柱顶面 4px，绝不开缝！）
        for dz in range(10):
            for dx in range(-24, 25):
                slope_y = int(round(-dx * 0.2))
                py = by - 32 + slope_y - dz
                # 顶部阶梯收尖
                if dz >= 7 and abs(dx) > 18:
                    continue
                moss = dz >= 6 and hash2(dx, dz, 49) > 0.45
                if moss:
                    c = MOSS_H if dz == 9 else MOSS_M
                elif dz >= 7:
                    c = PAL["stone_h"] if dx < 0 else PAL["stone_l"]
                elif dz <= 1:
                    c = PAL["stone_d"]
                else:
                    c = PAL["stone_l"] if dx < 6 else PAL["stone_m"]
                put(img, cx + dx, py, c)
        # 发光符文（门楣中央与两柱）
        for rx_r, ry_r in ((0, -35), (-8, -33), (8, -37), (-15, -18), (-15, -10), (15, -24), (15, -16)):
            put(img, cx + rx_r, by + ry_r, WISP_C_CORE)
            put(img, cx + rx_r, by + ry_r + 1, WISP_C_MID)
            put(img, cx + rx_r - 1, by + ry_r, WISP_V_MID)
        # 垂挂藤蔓
        draw_willow(img, cx, by - 30, 18, 7, 10, MOSS_M, MOSS_L, MOSS_H, 55)
        # 拱门中央幽境传送微光幕
        for dy in range(-28, -4):
            for dx in range(-8, 9):
                if (dx * dx) / 64.0 + ((dy + 16) / 14.0) ** 2 < 0.85 and hash2(dx, dy, 61) > 0.65:
                    put(img, cx + dx, by + dy, WISP_V_MID if (dx + dy) % 2 == 0 else WISP_C_MID)

    # S1: 腐木栈道
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX, CY + 6, 36, 14, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    draw_boardwalk_path(s1, [(CX - 34, CY + 14), (CX - 6, CY + 4), (CX + 26, CY - 4)], width=7)

    # S2: 孤灯鬼火
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s2, CX, CY + 6, 46, 17, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    draw_boardwalk_path(s2, [(CX - 42, CY + 16), (CX - 10, CY + 6), (CX + 18, CY + 2), (CX + 38, CY - 8)], width=7)
    draw_wisp_post(s2, CX - 6, CY + 2, h=20, cyan=True, lean=1)
    _draw_cattail(s2, CX - 26, CY + 8, 11)
    _draw_cattail(s2, CX + 26, CY + 6, 10)

    # S3: 鬼火成列
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s3, CX, CY + 8, 60, 22, SWAMP_POOL, MOSS_M, SWAMP_MIRE_D)
    path_s3 = [(CX - 54, CY + 20), (CX - 22, CY + 12), (CX + 6, CY + 16), (CX + 32, CY + 4), (CX + 50, CY - 8)]
    draw_boardwalk_path(s3, path_s3, width=7)
    for px, py, ph, is_c, ln in (
        (-44, 14, 17, True, 1),
        (-20, 6, 19, False, -1),
        (4, 12, 18, True, 1),
        (26, 0, 20, False, -1),
        (44, -10, 17, True, -1),
    ):
        draw_wisp_post(s3, CX + px, CY + py, h=ph, cyan=is_c, lean=ln)
    for cx_c, cy_c in ((-52, 10), (-12, 22), (38, 12)):
        _draw_cattail(s3, CX + cx_c, CY + cy_c, 11)

    # S4: 幽境石门小径
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s4, CX, CY + 10, 68, 25, SWAMP_POOL, MOSS_M, SWAMP_MIRE_D)
    path_s4 = [(CX - 58, CY + 22), (CX - 26, CY + 14), (CX + 2, CY + 18), (CX + 24, CY + 4), (CX + 36, CY - 8)]
    draw_boardwalk_path(s4, path_s4, width=8)
    # 尽头古石门
    draw_ancient_archway(s4, CX + 34, CY - 6)
    # 沿途 6 盏鬼火引路灯
    for px, py, ph, is_c, ln in (
        (-52, 16, 17, True, 1),
        (-30, 8, 19, False, 1),
        (-8, 14, 18, True, -1),
        (12, 10, 20, False, 1),
        (14, -6, 18, True, -1),
        (56, -4, 17, False, -1),
    ):
        draw_wisp_post(s4, CX + px, CY + py, h=ph, cyan=is_c, lean=ln)
    for cx_c, cy_c in ((-60, 14), (-22, 24), (24, 18), (58, 8)):
        _draw_cattail(s4, CX + cx_c, CY + cy_c, 12)
    for ox, oy in ((-40, 22), (8, 22), (48, 10)):
        _draw_marsh_orchid(s4, CX + ox, CY + oy)

    base = "/assets/landmarks/swamp/wisp-lantern-boardwalk"
    return save_landmark(
        pub / "swamp/wisp-lantern-boardwalk",
        [s1, s2, s3, s4],
        {
            "id": "wisp-lantern-boardwalk",
            "name": "鬼火引路小径",
            "subtitle": "腐木栈道 → 孤灯鬼火 → 鬼火成列 → 幽境石门小径",
            "theme": "swamp",
            "medium": "swamp",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.38,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "腐木栈道", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "孤灯鬼火", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 2, "dy": -14, "color": "#74eaff"}]},
                {
                    "stage": 3,
                    "label": "鬼火成列",
                    "minRichness": 0.58,
                    "src": f"{base}/stage_3.png",
                    "glows": [{"dx": -20, "dy": -10, "color": "#c884ff"}, {"dx": 26, "dy": -16, "color": "#74eaff"}],
                },
                {
                    "stage": 4,
                    "label": "幽境石门小径",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 34, "dy": -36, "color": "#74eaff"},
                        {"dx": -30, "dy": -8, "color": "#d498f8"},
                        {"dx": 12, "dy": -6, "color": "#74eaff"},
                    ],
                    "animFx": [
                        {"type": "fireflies", "dx": 0, "dy": -14, "rx": 58, "ry": 24, "count": 12, "color": "#74eaff"},
                        {"type": "purple_spores", "dx": 16, "dy": -20, "rx": 48, "ry": 22, "count": 10},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. SWAMP: 苔藓石巨人 (moss-stone-golem)
# =============================================================================
def craft_moss_stone_golem(pub: Path) -> dict:
    """毒沼：苔藓石巨人：覆苔巨丘 → 巨臂破土 → 沉睡半身 → 唤醒睁眼巨人"""
    W, H = 162, 144
    CX, CY = 81, 98

    ST_XD = (54, 58, 62, 255)
    ST_D = (78, 84, 88, 255)
    ST_M = (112, 118, 122, 255)
    ST_L = (150, 156, 160, 255)
    ST_H = (188, 194, 196, 255)
    RUNE_C = (128, 250, 206, 255)
    RUNE_H = (228, 255, 246, 255)

    def draw_mossy_boulder(img: Image.Image, cx: int, cy: int, rx: float, ry: float, seed: int = 1, moss_top: bool = True) -> None:
        def _col(x: int, y: int, nx: float, ny: float) -> RGBA | None:
            if (hash2(x // 2, y // 2, seed) - 0.5) * 0.16 + nx * nx + ny * ny > 1.0:
                return None
            if moss_top and ny < -0.25 + (hash2(x, y, seed + 3) - 0.5) * 0.28:
                return MOSS_H if nx < -0.15 else (MOSS_L if nx < 0.35 else MOSS_M)
            light = -nx * 0.5 - ny * 0.55
            if light > 0.45:
                return ST_H
            if light > 0.10:
                return ST_L
            if light > -0.28:
                return ST_M
            return ST_D if light > -0.6 else ST_XD

        _ellipse(img, cx, cy, rx, ry, _col)

    def draw_glow_shroom(img: Image.Image, sx: int, sy: int, cap_r: int = 3) -> None:
        put(img, sx, sy, PAL["ivory_d"])
        put(img, sx, sy - 1, PAL["ivory_m"])
        for dx in range(-cap_r, cap_r + 1):
            put(img, sx + dx, sy - 2, PAL["shroom_l"] if dx <= 0 else PAL["shroom_m"])
            if abs(dx) < cap_r:
                put(img, sx + dx, sy - 3, PAL["shroom_h"] if dx <= 0 else PAL["shroom_l"])
        put(img, sx, sy - 4, PAL["shroom_p"])

    # S1: 覆苔巨丘
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s1, CX, CY + 6, 30, 12, SWAMP_SHAD)
    draw_mossy_boulder(s1, CX - 10, CY + 2, 16, 11, seed=1)
    draw_mossy_boulder(s1, CX + 12, CY + 4, 14, 10, seed=2)
    draw_mossy_boulder(s1, CX, CY - 2, 20, 13, seed=3)
    # 隐约古符文裂缝
    for dx, dy in ((-4, 0), (-3, 1), (-2, 2), (4, -1), (5, 0), (6, 1)):
        put(s1, CX + dx, CY + dy, RUNE_C if (dx + dy) % 2 == 0 else ST_XD)

    # S2: 巨臂破土
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s2, CX, CY + 10, 38, 15, SWAMP_SHAD)
    # 后方破土苔石丘
    draw_mossy_boulder(s2, CX + 10, CY - 2, 24, 15, seed=10)
    # 粗壮破土石臂与扒地巨拳
    draw_thick_seg(s2, CX + 6, CY - 10, CX - 14, CY - 20, 9.5, 8.0, (ST_D, ST_M, ST_L, ST_H))
    draw_thick_seg(s2, CX - 14, CY - 20, CX - 24, CY + 6, 8.2, 7.5, (ST_D, ST_M, ST_L, ST_H))
    # 苔藓覆肩
    draw_mossy_boulder(s2, CX - 13, CY - 22, 10, 6, seed=12, moss_top=True)
    # 扒住泥地的四根粗石指
    for fx, fy in ((-31, 10), (-26, 13), (-20, 13), (-15, 10)):
        draw_thick_seg(s2, CX - 23, CY + 5, CX + fx, CY + fy, 3.0, 2.2, (ST_XD, ST_D, ST_M, ST_L))
    # 臂上微光符文
    for dx, dy in ((-16, -12), (-17, -9), (-18, -6)):
        put(s2, CX + dx, CY + dy, RUNE_C)

    # S3: 沉睡半身
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s3, CX, CY + 12, 48, 18, SWAMP_SHAD)
    # 沉睡半身躯干（偏后稍倾，宽厚双肩）
    draw_mossy_boulder(s3, CX, CY - 14, 28, 22, seed=21, moss_top=True)
    draw_mossy_boulder(s3, CX - 24, CY - 20, 16, 13, seed=22, moss_top=True)
    draw_mossy_boulder(s3, CX + 24, CY - 16, 15, 12, seed=23, moss_top=True)
    # 支撑沼泽泥地的双巨臂
    draw_thick_seg(s3, CX - 26, CY - 16, CX - 36, CY + 8, 9.0, 8.0, (ST_D, ST_M, ST_L, ST_H))
    draw_thick_seg(s3, CX + 26, CY - 12, CX + 34, CY + 10, 8.5, 7.5, (ST_XD, ST_D, ST_M, ST_L))
    for fx, fy in ((-42, 12), (-36, 14), (-30, 12), (28, 14), (34, 15), (40, 12)):
        draw_mossy_boulder(s3, CX + fx, CY + fy, 4.2, 3.2, seed=25, moss_top=False)
    # 低垂沉睡石首（闭眼）
    draw_mossy_boulder(s3, CX - 2, CY - 34, 14, 12, seed=26, moss_top=True)
    for ex in (-7, 3):
        draw_line(s3, CX + ex, CY - 33, CX + ex + 3, CY - 33, ST_XD)
    # 垂藤
    draw_willow(s3, CX - 22, CY - 18, 12, 5, 14, MOSS_M, MOSS_L, MOSS_H, 28)
    draw_willow(s3, CX + 22, CY - 14, 10, 4, 12, MOSS_M, MOSS_L, MOSS_H, 29)

    # S4: 唤醒睁眼巨人
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s4, CX, CY + 14, 58, 22, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    draw_ground_shadow(s4, CX, CY + 12, 52, 19, SWAMP_SHAD)
    # 周围伴生发光符文石碑
    for rx_m, ry_m, rh_m in ((-50, 8, 18), (50, 4, 20)):
        draw_iso_box(s4, CX + rx_m, CY + ry_m, 5, 3, rh_m, (ST_H, ST_L), (ST_L, ST_M), (ST_M, ST_D), ST_XD, 71)
        put(s4, CX + rx_m, CY + ry_m - rh_m // 2, RUNE_H)
        put(s4, CX + rx_m, CY + ry_m - rh_m // 2 + 2, RUNE_C)
    # 雄伟石巨人躯干与耸立宽肩
    draw_mossy_boulder(s4, CX, CY - 20, 32, 26, seed=31, moss_top=True)
    draw_mossy_boulder(s4, CX - 28, CY - 30, 18, 15, seed=32, moss_top=True)
    draw_mossy_boulder(s4, CX + 28, CY - 26, 17, 14, seed=33, moss_top=True)
    # 撑地双巨臂（左臂前撑、右臂微抬蓄力，打破对称！）
    draw_thick_seg(s4, CX - 30, CY - 24, CX - 42, CY + 10, 10.5, 9.0, (ST_D, ST_M, ST_L, ST_H))
    draw_thick_seg(s4, CX + 28, CY - 20, CX + 40, CY + 4, 10.0, 8.5, (ST_XD, ST_D, ST_M, ST_L))
    draw_thick_seg(s4, CX + 40, CY + 4, CX + 34, CY + 14, 8.5, 7.5, (ST_XD, ST_D, ST_M, ST_L))
    for fx, fy in ((-48, 14), (-42, 16), (-35, 14), (28, 17), (35, 18), (41, 15)):
        draw_mossy_boulder(s4, CX + fx, CY + fy, 4.8, 3.6, seed=35, moss_top=False)
    # 昂首苏醒的石首 + 重眉 + 炽亮翡翠青符文双眼！
    draw_mossy_boulder(s4, CX - 2, CY - 48, 16, 14, seed=36, moss_top=True)
    # 粗石眉棱
    for dx in range(-11, 9):
        put(s4, CX + dx, CY - 51, ST_XD)
        put(s4, CX + dx, CY - 52, ST_L)
    # 发光双眼
    for ex in (-8, 2):
        for dx in range(4):
            put(s4, CX + ex + dx, CY - 49, RUNE_H if dx in (1, 2) else RUNE_C)
            put(s4, CX + ex + dx, CY - 48, RUNE_C)
    # 胸口发光翡翠青符文核心！
    _ellipse(s4, CX - 2, CY - 20, 9, 8, lambda x, y, nx, ny: RUNE_H if (nx * nx + ny * ny) < 0.25 else (RUNE_C if (nx * nx + ny * ny) < 0.65 else ST_XD))
    # 胸前如瀑布般垂落的浅绿苔藓长须！
    draw_willow(s4, CX - 2, CY - 36, 12, 9, 18, MOSS_L, SPANISH_MOSS_M, SPANISH_MOSS_B, 44)
    # 双肩垂藤与迷你发光蘑菇簇！
    draw_willow(s4, CX - 28, CY - 24, 12, 5, 16, MOSS_M, MOSS_L, MOSS_H, 45)
    draw_willow(s4, CX + 28, CY - 20, 12, 5, 15, MOSS_M, MOSS_L, MOSS_H, 46)
    draw_glow_shroom(s4, CX - 32, CY - 44, 4)
    draw_glow_shroom(s4, CX - 24, CY - 43, 3)
    draw_glow_shroom(s4, CX + 26, CY - 39, 4)
    draw_glow_shroom(s4, CX + 34, CY - 37, 3)
    draw_sparkle(s4, CX - 2, CY - 20, RUNE_H, RUNE_C)

    base = "/assets/landmarks/swamp/moss-stone-golem"
    return save_landmark(
        pub / "swamp/moss-stone-golem",
        [s1, s2, s3, s4],
        {
            "id": "moss-stone-golem",
            "name": "苔藓石巨人",
            "subtitle": "覆苔巨丘 → 巨臂破土 → 沉睡半身 → 唤醒睁眼巨人",
            "theme": "swamp",
            "medium": "swamp",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "覆苔巨丘", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "巨臂破土", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "沉睡半身", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "唤醒睁眼巨人",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -2, "dy": -48, "color": "#80face"},
                        {"dx": -2, "dy": -20, "color": "#80face"},
                        {"dx": -30, "dy": -46, "color": "#d498f8"},
                    ],
                    "animFx": [
                        {"type": "purple_spores", "dx": 0, "dy": -26, "rx": 52, "ry": 26, "count": 12},
                        {"type": "fireflies", "dx": 0, "dy": -22, "rx": 54, "ry": 26, "count": 10, "color": "#80face"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 4. SWAMP: 黏菌荧光网络 (slime-mold-network)
# =============================================================================
def craft_slime_mold_network(pub: Path) -> dict:
    """毒沼：黏菌荧光网络：荧光菌点 → 脉络分支 → 地铁图菌网 → 发光子实体网"""
    W, H = 176, 130
    CX, CY = 88, 82

    PEAT_XD = (34, 42, 34, 255)
    PEAT_D = (46, 56, 44, 255)
    PEAT_M = (60, 74, 56, 255)
    SLIME_D = (116, 154, 34, 255)
    SLIME_M = (176, 218, 48, 255)
    SLIME_L = (224, 248, 86, 255)
    SLIME_H = (252, 255, 186, 255)

    def draw_peat_patch(img: Image.Image, rx: int, ry: int, seed: int = 1) -> None:
        """锯齿有机泥炭底床（无厚重饼干壁，羽化融入毒沼地皮）"""
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                edge = (hash2(dx // 2, dy // 2, seed) - 0.5) * 0.25
                if d + edge > 1.0:
                    continue
                if d > 0.82 and hash2(dx, dy, seed + 5) < 0.45:
                    continue
                c = PEAT_XD if d < 0.45 else (PEAT_D if hash2(dx, dy, seed + 2) > 0.35 else PEAT_M)
                put(img, CX + dx, CY + dy, c)

    def draw_vein(img: Image.Image, x0: int, y0: int, x1: int, y1: int, thick: float = 1.5, wobble: float = 2.5, seed: int = 1) -> None:
        """有机弯折荧光黏菌脉络"""
        dist = max(4, int(math.hypot(x1 - x0, y1 - y0)))
        steps = max(6, dist)
        nx_u = -(y1 - y0) / dist
        ny_u = (x1 - x0) / dist
        for i in range(steps + 1):
            u = i / steps
            bend = math.sin(u * math.pi) * wobble * (1 if seed % 2 == 0 else -1) + math.sin(u * math.pi * 3 + seed) * 0.9
            px = int(round(x0 + (x1 - x0) * u + nx_u * bend))
            py = int(round(y0 + (y1 - y0) * u + ny_u * bend))
            r = max(1, int(round(thick)))
            for dy in range(-r, r + 1):
                for dx in range(-r, r + 1):
                    d2 = dx * dx + dy * dy
                    if d2 <= thick * thick:
                        c = SLIME_H if d2 == 0 else (SLIME_L if d2 <= 1.2 else SLIME_M)
                        put(img, px + dx, py + dy, c)
                    elif d2 <= (thick + 0.9) ** 2 and (dx + dy) % 2 == 0:
                        put(img, px + dx, py + dy, SLIME_D)

    def draw_node(img: Image.Image, nx_p: int, ny_p: int, r: float, mossy_hub: bool = False) -> None:
        if mossy_hub:
            _ellipse(img, nx_p, ny_p + 1, r + 3, (r + 3) * 0.65, lambda x, y, nx, ny: MOSS_M if ny < 0 else MOSS_D)
        _ellipse(
            img,
            nx_p,
            ny_p,
            r,
            r * 0.72,
            lambda x, y, nx, ny: SLIME_H if (nx * nx + ny * ny) < 0.25 else (SLIME_L if (nx * nx + ny * ny) < 0.62 else SLIME_M),
        )

    def draw_fruiting_cluster(img: Image.Image, fx: int, fy: int, count: int = 5, max_h: int = 16, seed: int = 1) -> None:
        """发光透明黏菌子实体孢子柄簇"""
        for i in range(count):
            ox = int(round((i - (count - 1) / 2.0) * 3.2))
            oy = int(round(math.sin(i * 1.7 + seed) * 2.0))
            sh = max(8, int(round(max_h * (0.65 + 0.35 * hash2(i, seed, 9)))))
            lean = int(round((i - (count - 1) / 2.0) * 1.1))
            for dz in range(sh):
                u = dz / max(1, sh - 1)
                sx = fx + ox + int(round(lean * u))
                sy = fy + oy - dz
                put(img, sx, sy, SLIME_M if dz < sh - 4 else SLIME_L)
            # 顶部发光球形子实体孢囊
            tx = fx + ox + lean
            ty = fy + oy - sh
            _ellipse(img, tx, ty, 2.5, 2.8, lambda x, y, nx, ny: SLIME_H if ny < 0 else (SLIME_L if (nx * nx + ny * ny) < 0.7 else PAL["tech_m"]))

    # 共享网络枢纽节点（坐标相对于 CX, CY）
    NODES = [
        (-48, 4), (-26, -14), (-18, 12), (0, -2),
        (22, -16), (18, 14), (48, -2), (38, 16), (-40, 20), (4, -22),
    ]

    # S1: 荧光菌点
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_peat_patch(s1, 34, 16, seed=1)
    for nx_p, ny_p, nr in ((-16, 4, 4.0), (0, -2, 5.0), (14, 6, 3.8), (-4, 10, 3.0), (10, -8, 3.2)):
        draw_node(s1, CX + nx_p, CY + ny_p, nr, mossy_hub=False)

    # S2: 脉络分支
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_peat_patch(s2, 50, 22, seed=2)
    for (x0, y0), (x1, y1), sd in (
        ((0, -2), (-26, -14), 1),
        ((0, -2), (-18, 12), 2),
        ((0, -2), (22, -16), 3),
        ((0, -2), (18, 14), 4),
        ((-18, 12), (-36, 14), 5),
        ((22, -16), (36, -6), 6),
    ):
        draw_vein(s2, CX + x0, CY + y0, CX + x1, CY + y1, thick=1.6, wobble=2.8, seed=sd)
    for nx_p, ny_p, nr in ((0, -2, 5.5), (-26, -14, 4.0), (-18, 12, 4.2), (22, -16, 4.0), (18, 14, 4.2)):
        draw_node(s2, CX + nx_p, CY + ny_p, nr, mossy_hub=True)

    # S3: 地铁图菌网
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_peat_patch(s3, 68, 28, seed=3)
    EDGES = [
        (0, 1), (0, 2), (0, 8), (1, 3), (1, 9), (2, 3), (2, 5), (2, 8),
        (3, 4), (3, 5), (3, 9), (4, 6), (4, 9), (5, 6), (5, 7), (6, 7),
    ]
    for idx, (a, b) in enumerate(EDGES):
        x0, y0 = NODES[a]
        x1, y1 = NODES[b]
        draw_vein(s3, CX + x0, CY + y0, CX + x1, CY + y1, thick=1.8 if a == 3 or b == 3 else 1.3, wobble=2.4, seed=idx + 10)
    for idx, (nx_p, ny_p) in enumerate(NODES):
        draw_node(s3, CX + nx_p, CY + ny_p, 6.0 if idx == 3 else 4.2, mossy_hub=(idx in (0, 3, 4, 6, 8)))

    # S4: 发光子实体网
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_peat_patch(s4, 74, 31, seed=4)
    # 腐木营养基质
    draw_3d_tapered_tube(
        s4,
        [(CX - 54, CY + 12, 5.5), (CX - 34, CY + 6, 5.0), (CX - 20, CY + 12, 4.5)],
        (PAL["wood_d"], PAL["wood_d"], PAL["wood_m"], PAL["wood_l"], MOSS_L),
    )
    for idx, (a, b) in enumerate(EDGES):
        x0, y0 = NODES[a]
        x1, y1 = NODES[b]
        draw_vein(s4, CX + x0, CY + y0, CX + x1, CY + y1, thick=2.1 if a == 3 or b == 3 else 1.5, wobble=2.6, seed=idx + 20)
    # 外围辐射细丝
    for ex, ey, tx, ty, sd in (
        (-48, 4, -66, 8, 31), (48, -2, 66, -6, 32), (38, 16, 58, 22, 33),
        (4, -22, 12, -30, 34), (-40, 20, -56, 26, 35),
    ):
        draw_vein(s4, CX + ex, CY + ey, CX + tx, CY + ty, thick=1.2, wobble=1.8, seed=sd)
    for idx, (nx_p, ny_p) in enumerate(NODES):
        draw_node(s4, CX + nx_p, CY + ny_p, 7.0 if idx == 3 else 4.8, mossy_hub=(idx in (0, 1, 3, 4, 6, 7)))
    # 多簇高耸发光子实体孢子柄（S3→S4 强视觉跃升！）
    draw_fruiting_cluster(s4, CX, CY - 4, count=7, max_h=24, seed=41)
    draw_fruiting_cluster(s4, CX - 26, CY - 14, count=5, max_h=17, seed=42)
    draw_fruiting_cluster(s4, CX + 22, CY - 16, count=5, max_h=18, seed=43)
    draw_fruiting_cluster(s4, CX + 46, CY - 2, count=4, max_h=14, seed=44)
    draw_fruiting_cluster(s4, CX - 42, CY + 16, count=4, max_h=14, seed=45)
    draw_fruiting_cluster(s4, CX + 18, CY + 14, count=4, max_h=15, seed=46)
    draw_sparkle(s4, CX, CY - 28, SLIME_H, PAL["tech_m"])
    draw_sparkle(s4, CX - 26, CY - 32, SLIME_H, SLIME_L)
    draw_sparkle(s4, CX + 24, CY - 34, SLIME_H, SLIME_L)

    base = "/assets/landmarks/swamp/slime-mold-network"
    return save_landmark(
        pub / "swamp/slime-mold-network",
        [s1, s2, s3, s4],
        {
            "id": "slime-mold-network",
            "name": "黏菌荧光网络",
            "subtitle": "荧光菌点 → 脉络分支 → 地铁图菌网 → 发光子实体网",
            "theme": "swamp",
            "medium": "swamp",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.38,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "荧光菌点", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "脉络分支", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "地铁图菌网", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 0, "dy": -2, "color": "#e0f856"}]},
                {
                    "stage": 4,
                    "label": "发光子实体网",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 0, "dy": -18, "color": "#fcffba"},
                        {"dx": -26, "dy": -24, "color": "#e0f856"},
                        {"dx": 22, "dy": -26, "color": "#e0f856"},
                    ],
                    "animFx": [
                        {"type": "purple_spores", "dx": 0, "dy": -14, "rx": 60, "ry": 24, "count": 12},
                        {"type": "fireflies", "dx": 0, "dy": -10, "rx": 62, "ry": 24, "count": 14, "color": "#e0f856"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 5. SWAMP: 河狸水坝湿地 (beaver-log-dam)
# =============================================================================
def craft_beaver_log_dam(pub: Path) -> dict:
    """毒沼：河狸水坝湿地：啃断树桩 → 枝条木坝 → 河狸木屋 → 蓄水河狸湿地"""
    W, H = 174, 134
    CX, CY = 87, 90

    LOG_XD = (66, 40, 24, 255)
    LOG_D = (94, 58, 34, 255)
    LOG_M = (130, 82, 48, 255)
    LOG_L = (168, 114, 68, 255)
    LOG_IN = (224, 192, 138, 255)
    BEAV_D = (74, 42, 24, 255)
    BEAV_M = (118, 70, 38, 255)
    BEAV_L = (156, 98, 56, 255)
    BEAV_TAIL = (58, 46, 44, 255)

    def draw_chewed_stump(img: Image.Image, sx: int, sy: int, r: int = 5, h: int = 9) -> None:
        """河狸啃咬过的圆锥尖顶树桩 + 淡色木芯与木屑"""
        draw_ground_shadow(img, sx, sy + 2, r + 2, 3, SWAMP_SHAD)
        for dz in range(h):
            t = dz / max(1, h - 1)
            hw = max(1, int(round(r * (1.0 - t * 0.45 if t > 0.5 else 1.0))))
            for dx in range(-hw, hw + 1):
                if t > 0.55:
                    c = LOG_IN if dx <= 0 else PAL["sand_l"]
                else:
                    c = LOG_L if dx < -hw * 0.2 else (LOG_M if dx <= hw * 0.4 else LOG_D)
                put(img, sx + dx, sy - dz, c)
        # 地面木屑
        for cx_w, cy_w in ((-r - 2, 2), (r + 1, 3), (-2, 4)):
            put(img, sx + cx_w, sy + cy_w, LOG_IN)

    def draw_beaver(img: Image.Image, bx: int, by: int, facing: int = 1, carrying_log: bool = False) -> None:
        """可爱一眼认出的像素河狸：圆滚棕色身躯 + 扁平黑灰桨尾 + 两颗小白门牙"""
        draw_ground_shadow(img, bx, by + 2, 7, 3, SWAMP_SHAD)
        # 扁平桨状尾巴
        _ellipse(img, bx - facing * 7, by + 1, 4.2, 2.0, lambda x, y, nx, ny: BEAV_TAIL if (x + y) % 2 == 0 else PAL["stone_d"])
        # 圆滚身躯
        _ellipse(img, bx, by - 2, 5.8, 4.2, lambda x, y, nx, ny: BEAV_L if ny < -0.2 else (BEAV_M if ny < 0.4 else BEAV_D))
        # 圆头 + 小圆耳
        hx = bx + facing * 5
        hy = by - 5
        _ellipse(img, hx, hy, 3.6, 3.2, lambda x, y, nx, ny: BEAV_L if ny < 0 else BEAV_M)
        put(img, hx - facing * 1, hy - 3, BEAV_D)
        put(img, hx + facing * 2, hy - 1, PAL["obs_d"])  # 眼睛
        put(img, hx + facing * 3, hy, PAL["obs_d"])      # 鼻头
        # 标志性小白门牙！
        put(img, hx + facing * 3, hy + 1, PAL["snow"])
        put(img, hx + facing * 3, hy + 2, PAL["ivory_h"])
        if carrying_log:
            draw_line(img, hx + facing * 2, hy + 1, hx + facing * 10, hy - 2, LOG_L)
            draw_line(img, hx + facing * 2, hy + 2, hx + facing * 10, hy - 1, LOG_D)

    def draw_dam_wall(img: Image.Image, cx: int, cy: int, span: int, height: int, spillways: list[int] | None = None) -> None:
        """弧形交叉原木泥巴水坝 + 可选溢流瀑布水口"""
        spill_set = spillways or []
        for dx in range(-span, span + 1):
            u = dx / max(1, span)
            arc_y = int(round((1.0 - u * u) * 10))
            in_spill = any(abs(dx - sp) <= 4 for sp in spill_set)
            cur_h = height - 3 if in_spill else height
            for dz in range(cur_h):
                py = cy + arc_y - dz
                # 交叉原木条纹纹理
                grain = (dx * 2 + dz * 3) % 5 == 0
                c = LOG_XD if grain else (LOG_L if dz >= cur_h - 2 else (LOG_M if (dx + dz) % 2 == 0 else LOG_D))
                put(img, cx + dx, py, c)
        # 伸出坝体的交错树枝尖端
        for i in range(-span + 4, span - 3, 7):
            u = i / max(1, span)
            arc_y = int(round((1.0 - u * u) * 10))
            draw_line(img, cx + i, cy + arc_y - height + 1, cx + i + (2 if i > 0 else -2), cy + arc_y - height - 3, LOG_L)
        # 溢流口白浪水帘
        for sp in spill_set:
            u = sp / max(1, span)
            arc_y = int(round((1.0 - u * u) * 10))
            top_y = cy + arc_y - (height - 3)
            for dy in range(height + 6):
                for dx in range(-3, 4):
                    c = PAL["water_p"] if (dy > height + 2 or abs(dx) <= 1 and dy % 2 == 0) else (PAL["water_h"] if dx <= 0 else PAL["water_l"])
                    put(img, cx + sp + dx, top_y + dy, c)

    def draw_beaver_lodge(img: Image.Image, lx: int, ly: int, rx: int, ry: int, warm_window: bool = False) -> None:
        """枝条交织穹顶河狸木屋"""
        draw_dome(img, lx, ly, rx, ry, (LOG_XD, LOG_D, LOG_M, LOG_L), rim=MOSS_M)
        # 屋顶交错树枝纹理
        for i in range(-rx + 3, rx - 2, 5):
            draw_line(img, lx + i, ly - ry // 2, lx + i + 3, ly - 1, LOG_H if (i % 2 == 0) else LOG_XD) if False else None
            draw_line(img, lx + i, ly - ry // 2, lx + i + 3, ly - 1, LOG_L if i % 2 == 0 else LOG_XD)
        if warm_window:
            # 温暖圆窗与小烟囱
            _ellipse(img, lx - 3, ly - ry // 2 + 2, 3.2, 3.2, lambda x, y, nx, ny: PAL["gold_h"] if (nx * nx + ny * ny) < 0.45 else PAL["gold_m"])
            draw_iso_box(img, lx + 4, ly - ry + 2, 3, 2, 7, (PAL["stone_h"], PAL["stone_l"]), (PAL["stone_l"], PAL["stone_m"]), (PAL["stone_m"], PAL["stone_d"]), LOG_XD, 81)

    # S1: 啃断树桩
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX + 10, CY + 8, 28, 10, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    draw_chewed_stump(s1, CX - 18, CY + 6, 6, 11)
    draw_chewed_stump(s1, CX - 4, CY + 12, 4, 8)
    # 倒下的原木
    draw_3d_tapered_tube(
        s1,
        [(CX - 12, CY + 2, 3.5), (CX + 8, CY - 2, 3.2), (CX + 22, CY + 2, 2.8)],
        (LOG_XD, LOG_D, LOG_M, LOG_L, LOG_IN),
    )

    # S2: 枝条木坝
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s2, CX, CY - 2, 36, 14, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    draw_pool(s2, CX, CY + 16, 30, 10, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    draw_dam_wall(s2, CX, CY + 10, 34, 10)
    draw_chewed_stump(s2, CX - 42, CY + 6, 5, 10)
    draw_chewed_stump(s2, CX + 40, CY + 4, 4, 8)

    # S3: 河狸木屋
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s3, CX, CY - 4, 48, 18, SWAMP_POOL, MOSS_M, SWAMP_MIRE_D)
    draw_pool(s3, CX, CY + 18, 40, 12, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    draw_beaver_lodge(s3, CX + 8, CY - 6, 18, 14, warm_window=False)
    draw_dam_wall(s3, CX, CY + 12, 46, 12, spillways=[-10])
    draw_beaver(s3, CX - 24, CY + 8, facing=1, carrying_log=False)
    draw_chewed_stump(s3, CX - 52, CY + 4, 5, 10)
    _draw_cattail(s3, CX + 48, CY + 4, 12)

    # S4: 蓄水河狸湿地
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 广阔上下两级蓄水湿地池
    draw_pool(s4, CX, CY - 6, 62, 22, SWAMP_POOL, MOSS_M, SWAMP_MIRE_D)
    draw_pool(s4, CX, CY + 20, 52, 14, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    # 上游睡莲叶与粉白睡莲花
    for lx_p, ly_p, bloom in ((-34, -8, True), (-18, -14, False), (36, -6, True), (24, -14, False)):
        _ellipse(s4, CX + lx_p, CY + ly_p, 5.5, 2.8, lambda x, y, nx, ny: MOSS_L if nx < 0 else MOSS_M)
        if bloom:
            put(s4, CX + lx_p, CY + ly_p - 1, PAL["sakura_h"])
            put(s4, CX + lx_p - 1, CY + ly_p - 1, PAL["sakura_m"])
            put(s4, CX + lx_p + 1, CY + ly_p - 1, PAL["sakura_p"])
    # 宏伟温馨河狸穹顶木屋（带暖光圆窗+石烟囱+小码头木排）
    draw_beaver_lodge(s4, CX + 10, CY - 8, 24, 18, warm_window=True)
    # 阶梯式大型弧形水坝 + 双溢流白浪瀑布！
    draw_dam_wall(s4, CX, CY + 12, 58, 14, spillways=[-18, 16])
    # 前景第二级小拦水坝
    draw_dam_wall(s4, CX - 4, CY + 24, 28, 7, spillways=[4])
    # 2 只忙碌的可爱河狸（一只扛木头、一只守坝）
    draw_beaver(s4, CX - 34, CY + 4, facing=1, carrying_log=True)
    draw_beaver(s4, CX + 34, CY + 6, facing=-1, carrying_log=False)
    # 岸边啃断树桩与芦苇香蒲
    draw_chewed_stump(s4, CX - 60, CY + 8, 6, 11)
    draw_chewed_stump(s4, CX + 58, CY + 4, 5, 9)
    for rx_c, ry_c in ((-52, -4), (-44, 16), (52, -6), (48, 16)):
        _draw_cattail(s4, CX + rx_c, CY + ry_c, 13)

    base = "/assets/landmarks/swamp/beaver-log-dam"
    return save_landmark(
        pub / "swamp/beaver-log-dam",
        [s1, s2, s3, s4],
        {
            "id": "beaver-log-dam",
            "name": "河狸水坝湿地",
            "subtitle": "啃断树桩 → 枝条木坝 → 河狸木屋 → 蓄水河狸湿地",
            "theme": "swamp",
            "medium": "swamp",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.38,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "啃断树桩", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "枝条木坝", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "河狸木屋", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "蓄水河狸湿地",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 7, "dy": -15, "color": "#ffe89a"}],
                    "animFx": [
                        {"type": "waterfall_spray", "dx": -18, "dy": 8, "height": 18, "width": 8},
                        {"type": "waterfall_spray", "dx": 16, "dy": 8, "height": 18, "width": 8},
                        {"type": "fireflies", "dx": 0, "dy": -12, "rx": 54, "ry": 22, "count": 10, "color": "#ffe89a"},
                    ],
                },
            ],
        },
    )


def build_pack_batch5_swamp(pub: Path) -> list[dict]:
    return [
        craft_bald_cypress_knees(pub),
        craft_wisp_lantern_boardwalk(pub),
        craft_moss_stone_golem(pub),
        craft_slime_mold_network(pub),
        craft_beaver_log_dam(pub),
    ]
