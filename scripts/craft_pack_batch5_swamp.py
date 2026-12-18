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
    """毒沼：落羽杉气根林（v2 红树林/落羽杉拱形交织支柱根重做：平滑弧形交织气根从纵槽树干自然分叉涉入幽绿沼水，配水面涟漪环与垂挂松萝！）"""
    W, H = 178, 146
    CX, CY = 89, 98

    BARK_XD = (62, 34, 24, 255)
    BARK_D = (92, 50, 34, 255)
    BARK_M = (128, 74, 48, 255)
    BARK_L = (164, 100, 64, 255)
    BARK_H = (196, 132, 88, 255)
    BARK_4 = (BARK_D, BARK_M, BARK_L, BARK_H)
    CYPRESS_CANOPY = (
        (32, 62, 42, 255),
        (48, 90, 56, 255),
        (74, 126, 74, 255),
        (108, 162, 94, 255),
        (152, 198, 124, 255),
    )

    def draw_water_ripple(img: Image.Image, wx: int, wy: int, rx: int = 5, ry: int = 2) -> None:
        """树根入水处的深色水影与浅碧水面涟漪环"""
        for deg in range(0, 360, 20):
            rad = math.radians(deg)
            px = int(round(wx + math.cos(rad) * rx))
            py = int(round(wy + math.sin(rad) * ry))
            put(img, px, py, SWAMP_POOL[3] if deg % 40 == 0 else SWAMP_POOL[2])
        for dx in range(-rx + 1, rx):
            put(img, wx + dx, wy + 1, SWAMP_POOL[0])

    def draw_arching_root(
        img: Image.Image,
        p0: tuple[float, float],
        p1: tuple[float, float],
        p2: tuple[float, float],
        p3: tuple[float, float],
        r0: float,
        r1: float,
        mossy: bool = True,
    ) -> None:
        """从树干下段平滑拱出、优雅弧弯涉入沼泽水面的支柱气根（告别生硬断截小木棍！）"""
        pts: list[tuple[float, float, float]] = []
        steps = 26
        for i in range(steps + 1):
            t = i / steps
            mt = 1.0 - t
            x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
            y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
            r = r0 * (1.0 - t) + r1 * t
            pts.append((x, y, r))
        # 先在水面落点画水波涟漪与倒影
        draw_water_ripple(img, int(round(p3[0])), int(round(p3[1])), max(4, int(round(r1 * 2.6))), max(2, int(round(r1 * 1.1))))
        for idx, (x, y, r) in enumerate(pts):
            t = idx / steps
            ir = max(1, int(math.ceil(r)))
            ix, iy = int(round(x)), int(round(y))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    if dx * dx + dy * dy <= (r + 0.15) ** 2:
                        lt = (-dx * 0.55 - dy * 0.78) / max(1.0, r)
                        if mossy and dy < -r * 0.25 and 0.18 < t < 0.72 and ((ix + iy) % 4 == 0):
                            c = MOSS_L if lt > 0.2 else MOSS_M
                        elif t > 0.86:
                            # 入水湿润深暗木色过渡
                            c = BARK_XD if lt < 0.1 else BARK_D
                        elif lt > 0.48:
                            c = BARK_H
                        elif lt > 0.10:
                            c = BARK_L
                        elif lt > -0.30:
                            c = BARK_M
                        elif lt > -0.65:
                            c = BARK_D
                        else:
                            c = BARK_XD
                        put(img, ix + dx, iy + dy, c)

    def draw_root_loop(img: Image.Image, x0: int, y0: int, x1: int, y1: int, arch_h: int, r: float = 1.9) -> None:
        """露出水面的平滑拱形呼吸气根环（两端均无缝没入水面并带涟漪）"""
        mx = (x0 + x1) * 0.5
        my = (y0 + y1) * 0.5 - arch_h
        draw_water_ripple(img, x0, y0, 4, 2)
        draw_water_ripple(img, x1, y1, 4, 2)
        draw_arching_root(img, (x0, y0), (x0 + (mx - x0) * 0.4, my), (x1 - (x1 - mx) * 0.4, my), (x1, y1), r, r, mossy=True)

    def draw_cypress_trunk_with_roots(
        img: Image.Image,
        tx: int,
        by: int,
        h: int,
        base_r: int,
        top_r: int,
        root_spread: int,
        seed: int = 1,
        hero: bool = False,
    ) -> None:
        """纵槽落羽杉巨干 + 交织弧形红树林支柱气根无缝涉入沼水"""
        # 1. 后排拱形支柱根（先画，被树干前景遮挡形成真实立体层次）
        back_roots = [
            (-root_spread * 0.95, -2, -root_spread * 0.55, -12, 0.30),
            (root_spread * 0.90, -3, root_spread * 0.50, -11, 0.28),
        ]
        if hero:
            back_roots.append((-root_spread * 0.45, -7, -root_spread * 0.25, -14, 0.22))
            back_roots.append((root_spread * 0.48, -6, root_spread * 0.28, -13, 0.24))
        for rx_end, ry_end, cx_m, cy_m, h_frac in back_roots:
            sy = by - int(h * h_frac)
            draw_arching_root(
                img,
                (tx + (2 if rx_end > 0 else -2), sy),
                (tx + cx_m * 0.7, sy + 2),
                (tx + rx_end * 0.85, by + cy_m * 0.35),
                (tx + rx_end, by + ry_end),
                max(2.0, base_r * 0.34),
                1.5,
            )

        # 2. 树干底部主入水涟漪
        draw_water_ripple(img, tx, by + 2, base_r + 5, max(3, base_r // 2))

        # 3. 纵槽宽底落羽杉主干
        for dz in range(h):
            t = dz / max(1, h - 1)
            flare = math.exp(-t * 4.2) * (base_r - top_r)
            hw = max(2, int(round(top_r + flare)))
            ox = int(round(math.sin(t * 2.1 + seed) * 1.5))
            for dx in range(-hw, hw + 1):
                flute = (dx + (dz // 5)) % 3 == 0 and t < 0.62
                if dz <= 2:
                    c = BARK_XD if dx >= 0 else BARK_D
                elif t < 0.26 and hash2(dx, dz, seed) > 0.64:
                    c = MOSS_M if dx <= 0 else MOSS_D
                elif flute:
                    c = BARK_XD if dx > 0 else BARK_D
                elif dx < -hw * 0.22:
                    c = BARK_L if hash2(dx, dz, seed + 2) > 0.32 else BARK_H
                elif dx <= hw * 0.35:
                    c = BARK_M
                else:
                    c = BARK_D if dx < hw - 1 else BARK_XD
                put(img, tx + ox + dx, by - dz, c)

        # 4. 前排与侧翼交织弧形支柱根（平滑从树干中下部拱出，优雅涉水！）
        front_roots = [
            (-root_spread * 1.10, 4, -root_spread * 0.65, -8, 0.34, 0.42),
            (-root_spread * 0.42, 8, -root_spread * 0.25, -4, 0.24, 0.36),
            (root_spread * 0.38, 7, root_spread * 0.24, -4, 0.26, 0.36),
            (root_spread * 1.05, 3, root_spread * 0.62, -9, 0.32, 0.40),
        ]
        if hero:
            front_roots.extend([
                (-root_spread * 0.78, 9, -root_spread * 0.48, -6, 0.28, 0.34),
                (root_spread * 0.74, 8, root_spread * 0.46, -5, 0.27, 0.34),
                (0.0, 10, -3.0, -2, 0.20, 0.32),
            ])
        for rx_end, ry_end, cx_m, cy_m, h_frac, r_frac in front_roots:
            sy = by - int(h * h_frac)
            sx = tx + (base_r * 0.28 if rx_end > 2 else (-base_r * 0.28 if rx_end < -2 else 0))
            draw_arching_root(
                img,
                (sx, sy),
                (tx + cx_m, sy + 1),
                (tx + rx_end * 0.88, by + cy_m * 0.25 + ry_end * 0.5),
                (tx + rx_end, by + ry_end),
                max(2.1, base_r * r_frac),
                1.5,
            )

    def draw_cypress_tree(
        img: Image.Image,
        tx: int,
        by: int,
        trunk_h: int,
        base_r: int,
        top_r: int,
        root_spread: int,
        crown_rx: int,
        crown_ry: int,
        with_moss: bool,
        seed: int,
        hero: bool = False,
    ) -> None:
        draw_cypress_trunk_with_roots(img, tx, by, trunk_h, base_r, top_r, root_spread, seed, hero=hero)
        cy_top = by - trunk_h
        # 粗壮斜伸主枝支撑宽大平展树冠
        draw_thick_seg(img, tx - 2, cy_top + 6, tx - int(crown_rx * 0.58), cy_top + 1, max(1.6, top_r * 0.55), 1.0, BARK_4)
        draw_thick_seg(img, tx + 2, cy_top + 5, tx + int(crown_rx * 0.56), cy_top, max(1.6, top_r * 0.55), 1.0, BARK_4)
        # 羽状分层平展落羽杉树冠
        draw_canopy(img, tx - int(crown_rx * 0.42), cy_top + 2, int(crown_rx * 0.72), int(crown_ry * 0.72), CYPRESS_CANOPY, seed + 1)
        draw_canopy(img, tx + int(crown_rx * 0.40), cy_top + 1, int(crown_rx * 0.68), int(crown_ry * 0.68), CYPRESS_CANOPY, seed + 2)
        draw_canopy(img, tx, cy_top - int(crown_ry * 0.48), crown_rx, crown_ry, CYPRESS_CANOPY, seed + 3)
        if with_moss:
            draw_willow(
                img,
                tx,
                cy_top + 4,
                int(crown_rx * 0.96),
                max(7, crown_rx // 3),
                max(12, int(trunk_h * 0.54)),
                SPANISH_MOSS_T,
                SPANISH_MOSS_M,
                SPANISH_MOSS_B,
                seed + 9,
            )

    # S1: 拱根初涉沼泽（幼杉交织气根 + 水面拱根环，彻底告别孤立小木棒）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX - 2, CY + 5, 34, 14, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    draw_cypress_trunk_with_roots(s1, CX - 6, CY + 4, 22, 6, 3, 14, seed=1)
    draw_canopy(s1, CX - 6, CY - 18, 13, 7, CYPRESS_CANOPY, 5)
    draw_root_loop(s1, CX + 8, CY + 6, CX + 20, CY + 8, arch_h=7, r=1.8)
    draw_root_loop(s1, CX - 26, CY + 8, CX - 16, CY + 11, arch_h=6, r=1.6)
    _draw_cattail(s1, CX + 24, CY + 4, 10)

    # S2: 双杉拱根涉水
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s2, CX, CY + 6, 48, 19, SWAMP_POOL, MOSS_D, SWAMP_MIRE_D)
    draw_cypress_tree(s2, CX + 20, CY + 1, 28, 7, 3, 15, 16, 8, with_moss=False, seed=12)
    draw_cypress_tree(s2, CX - 16, CY + 7, 38, 10, 4, 20, 22, 10, with_moss=False, seed=11)
    draw_root_loop(s2, CX - 4, CY + 14, CX + 10, CY + 16, arch_h=7, r=1.9)
    draw_root_loop(s2, CX - 38, CY + 10, CX - 28, CY + 13, arch_h=6, r=1.7)
    _draw_cattail(s2, CX + 38, CY + 6, 11)

    # S3: 垂挂松萝古杉（1株偏左主杉 + 2株错落小杉 + 拱形交织气根网 + 松萝垂帘）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s3, CX, CY + 8, 62, 23, SWAMP_POOL, MOSS_M, SWAMP_MIRE_D)
    draw_cypress_tree(s3, CX + 28, CY - 1, 36, 9, 4, 18, 21, 10, with_moss=True, seed=21)
    draw_cypress_tree(s3, CX - 46, CY + 5, 30, 8, 3, 16, 18, 9, with_moss=True, seed=23)
    draw_cypress_tree(s3, CX - 14, CY + 8, 48, 12, 5, 25, 29, 13, with_moss=True, seed=22, hero=True)
    draw_root_loop(s3, CX + 8, CY + 16, CX + 22, CY + 19, arch_h=8, r=2.0)
    draw_root_loop(s3, CX - 34, CY + 17, CX - 22, CY + 20, arch_h=7, r=1.8)
    _draw_marsh_orchid(s3, CX + 2, CY + 14)
    _draw_marsh_orchid(s3, CX - 42, CY + 14)

    # S4: 浓雾红树古杉林（1株宏伟偏左远古落羽杉王 + 4株错落分布小杉 + 绵密交织拱根涉水 + 浓密垂挂松萝帘！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s4, CX, CY + 9, 76, 27, SWAMP_POOL, MOSS_M, SWAMP_MIRE_D)
    # 幽绿沼泽微光雾斑与浮萍
    for mx, my, mrx, mry in ((-32, 16, 15, 4), (16, 19, 17, 5), (42, 7, 13, 4)):
        _ellipse(s4, CX + mx, CY + my, mrx, mry, lambda x, y, nx, ny: PAL["neon_g"] if (x + y) % 4 == 0 else PAL["tech_m"] if (x + y) % 5 == 0 else None)
    # 后排 2 株错落古杉
    draw_cypress_tree(s4, CX + 34, CY - 4, 42, 10, 4, 20, 23, 11, with_moss=True, seed=31)
    draw_cypress_tree(s4, CX - 52, CY + 4, 36, 9, 4, 17, 20, 10, with_moss=True, seed=32)
    # 核心宏伟偏左远古落羽杉王（7条交织弧形支柱根深深涉入沼水！）
    draw_cypress_tree(s4, CX - 14, CY + 8, 60, 15, 6, 30, 38, 16, with_moss=True, seed=33, hero=True)
    # 前右与远右 2 株错落小杉
    draw_cypress_tree(s4, CX + 20, CY + 15, 40, 10, 4, 20, 24, 11, with_moss=True, seed=34)
    draw_cypress_tree(s4, CX + 56, CY + 9, 28, 7, 3, 14, 16, 8, with_moss=True, seed=35)
    # 少量连接根系的水面拱形气根环（自然涉水，绝无突兀孤立短棍）
    draw_root_loop(s4, CX - 42, CY + 19, CX - 28, CY + 23, arch_h=8, r=2.0)
    draw_root_loop(s4, CX - 2, CY + 22, CX + 12, CY + 25, arch_h=8, r=2.0)
    draw_root_loop(s4, CX + 38, CY + 20, CX + 50, CY + 17, arch_h=7, r=1.8)
    for ox, oy in ((-44, 16), (-6, 23), (36, 21), (54, 15), (-58, 11)):
        _draw_marsh_orchid(s4, CX + ox, CY + oy)
    draw_sparkle(s4, CX - 26, CY - 30, PAL["shroom_p"], PAL["neon_g"])
    draw_sparkle(s4, CX + 22, CY - 18, PAL["tech_h"], PAL["neon_g"])

    base = "/assets/landmarks/swamp/bald-cypress-knees"
    return save_landmark(
        pub / "swamp/bald-cypress-knees",
        [s1, s2, s3, s4],
        {
            "id": "bald-cypress-knees",
            "name": "落羽杉气根林",
            "subtitle": "拱根幼杉 → 双杉涉水 → 垂挂松萝 → 浓雾古杉林",
            "theme": "swamp",
            "medium": "swamp",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.40,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "拱根幼杉", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "双杉涉水", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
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
    """毒沼：河狸水坝湿地（v2 彻底重做：一眼可辨的对角 S 形湿地长河 + 跨河弧形编织原木大坝 + 白浪飞瀑落差 + 上游蓄水莲池与暖灯河狸木屋！）"""
    W, H = 180, 140
    CX, CY = 90, 92

    LOG_XD = (62, 38, 22, 255)
    LOG_D = (92, 56, 32, 255)
    LOG_M = (130, 82, 46, 255)
    LOG_L = (168, 114, 66, 255)
    LOG_IN = (228, 198, 142, 255)
    MUD_D = (56, 42, 30, 255)
    MUD_M = (84, 64, 44, 255)
    # 清晰高可读的清澈湿地河水色阶（在暗苔沼泽地皮上一眼认出是一条蜿蜒河流！）
    RIV_D = (32, 82, 102, 255)
    RIV_M = (50, 122, 146, 255)
    RIV_L = (86, 162, 184, 255)
    RIV_H = (152, 214, 232, 255)
    RIV_FOAM = (236, 251, 255, 255)

    BEAV_D = (74, 42, 24, 255)
    BEAV_M = (118, 70, 38, 255)
    BEAV_L = (158, 100, 58, 255)
    BEAV_TAIL = (58, 46, 44, 255)

    def draw_diagonal_river(img: Image.Image, up_w: float, down_w: float, has_dam: bool = True, stage: int = 4) -> None:
        """
        清晰的 S 形斜穿湿地河流（后左 → 前右）：
        - u in [0.0, 0.48]: 上游高水位宽阔平静蓄水库
        - u in [0.50, 1.0]: 下游低水位湍急溪流（落差明显！）
        """
        # 1. 先沿河道外缘铺设湿润泥岸与青苔护坡
        steps = 96
        for i in range(steps + 1):
            u = i / steps
            rx_c = CX - 68 + u * 136
            # S 形优雅弯折 + 过坝后水位明显下降 6px
            drop = (6.5 if has_dam else 1.5) * (1.0 / (1.0 + math.exp(-(u - 0.50) * 28.0)))
            ry_c = CY - 24 + u * 44 + math.sin(u * math.pi * 2.0) * 7.0 + drop
            if u < 0.48:
                # 上游蓄水库在坝前自然展宽
                w_cur = up_w * (0.72 + 0.42 * math.sin(min(1.0, u / 0.48) * math.pi * 0.85))
            else:
                w_cur = down_w * (0.85 + 0.15 * math.sin((u - 0.5) * math.pi))
            bw = w_cur + 4.5
            bh = bw * 0.50
            _ellipse(
                img, rx_c, ry_c + 1, bw, bh,
                lambda x, y, nx, ny: MOSS_D if (nx * nx + ny * ny > 0.78 and (x + y) % 2 == 0) else (MUD_M if ny < 0 else MUD_D),
            )

        # 2. 绘制清晰高对比河道水体（上游平静反光 + 下游流动白波纹）
        for i in range(steps + 1):
            u = i / steps
            rx_c = CX - 68 + u * 136
            drop = (6.5 if has_dam else 1.5) * (1.0 / (1.0 + math.exp(-(u - 0.50) * 28.0)))
            ry_c = CY - 24 + u * 44 + math.sin(u * math.pi * 2.0) * 7.0 + drop
            if u < 0.48:
                w_cur = up_w * (0.72 + 0.42 * math.sin(min(1.0, u / 0.48) * math.pi * 0.85))
            else:
                w_cur = down_w * (0.85 + 0.15 * math.sin((u - 0.5) * math.pi))
            wh = w_cur * 0.46
            is_up = u < 0.48

            def water_col(x: int, y: int, nx: float, ny: float, up: bool = is_up) -> RGBA:
                d2 = nx * nx + ny * ny
                if d2 > 0.78:
                    return RIV_D
                if up:
                    # 平静蓄水库水平反光纹
                    if (y % 4 == 0) and (-0.5 < nx < 0.35) and ((x + y * 3) % 7 < 3):
                        return RIV_H
                    return RIV_L if ny < 0.1 else RIV_M
                else:
                    # 下游湍急溪流斜向水波与白沫
                    if abs(nx) < 0.25 and ((x - y * 2) % 6 == 0):
                        return RIV_FOAM if stage >= 3 else RIV_H
                    if (x - y) % 5 == 0 and d2 < 0.55:
                        return RIV_H
                    return RIV_L if nx < 0.15 else RIV_M

            _ellipse(img, rx_c, ry_c, w_cur, wh, water_col)

    def draw_diagonal_log_dam(img: Image.Image, span: int = 24, height: int = 13, spillways: list[float] | None = None) -> None:
        """
        横跨斜向河道两岸的弧形交织原木水坝（从前左岸拱向后右岸，清晰拦住上游高水位，向下游倾泻雪白瀑布泡沫！）
        """
        spills = spillways or []
        # 河道中段坝址中心略偏 CX, CY+1；坝轴线垂直于河道（约沿左下→右上方向，并向上游微微凸拱）
        x_a, y_a = CX - span * 0.88, CY + span * 0.56 + 4
        x_b, y_b = CX + span * 0.88, CY - span * 0.56 - 2
        samples = max(44, span * 3)

        # 坝基下方下游冲刷白浪潭
        for sp in spills:
            u = 0.5 + sp * 0.5
            bx = x_a + (x_b - x_a) * u - math.sin(u * math.pi) * 6.5
            by = y_a + (y_b - y_a) * u - math.sin(u * math.pi) * 3.5
            _ellipse(img, bx + 5, by + 6, 7.5, 3.8, lambda x, y, nx, ny: RIV_FOAM if (nx * nx + ny * ny) < 0.45 else RIV_H)

        # 绘制层叠交叉编织原木坝体（从后右到前左绘制保证正确近大远小遮挡）
        for i in range(samples, -1, -1):
            u = i / samples
            arch = math.sin(u * math.pi)
            bx = x_a + (x_b - x_a) * u - arch * 6.5
            by = y_a + (y_b - y_a) * u - arch * 3.5
            s_val = (u - 0.5) * 2.0
            in_spill = any(abs(s_val - sp) < 0.14 for sp in spills)
            cur_h = height - 3 if in_spill else height
            ix, iy = int(round(bx)), int(round(by))
            for dz in range(cur_h):
                # 水平/斜向交错圆木纹理 + 泥浆填缝
                is_top = dz >= cur_h - 2
                grain = (i // 3 + dz * 2) % 4 == 0
                c = LOG_L if is_top else (LOG_XD if grain else (LOG_M if (i + dz) % 2 == 0 else LOG_D))
                put(img, ix, iy - dz, c)
                put(img, ix + 1, iy - dz, LOG_D if dz < cur_h - 2 else LOG_M)
                put(img, ix - 1, iy - dz, LOG_M if dz >= cur_h - 3 else LOG_D)
            # 坝顶伸出的交错树枝尖端（凸显河狸啃筑的野趣结构）
            if i % 9 == 4 and not in_spill:
                tx = ix + (2 if i % 18 == 4 else -2)
                draw_line(img, ix, iy - cur_h + 1, tx, iy - cur_h - 3, LOG_L)
                put(img, tx, iy - cur_h - 3, LOG_IN)

        # 雪白飞溅溢流瀑布（从坝顶缺口倾泻而下，跌入下游低水位河道！）
        for sp in spills:
            u = 0.5 + sp * 0.5
            arch = math.sin(u * math.pi)
            bx = int(round(x_a + (x_b - x_a) * u - arch * 6.5))
            by = int(round(y_a + (y_b - y_a) * u - arch * 3.5))
            top_y = by - (height - 3)
            for dy in range(height + 7):
                t = dy / max(1, height + 6)
                ox = int(round(t * 5.0))
                hw = 3 if dy < height + 3 else 5
                for dx in range(-hw, hw + 1):
                    if dy >= height + 2:
                        c = RIV_FOAM if (abs(dx) <= 3 or (dx + dy) % 2 == 0) else RIV_H
                    elif abs(dx) <= 1 or (dx + dy) % 3 == 0:
                        c = RIV_FOAM
                    else:
                        c = RIV_H if dx < 0 else RIV_L
                    put(img, bx + ox + dx, top_y + dy, c)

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
        for cx_w, cy_w in ((-r - 2, 2), (r + 1, 3), (-2, 4)):
            put(img, sx + cx_w, sy + cy_w, LOG_IN)

    def draw_beaver(img: Image.Image, bx: int, by: int, facing: int = 1, carrying_log: bool = False) -> None:
        """可爱一眼认出的像素河狸：圆滚棕色身躯 + 扁平网纹黑灰桨尾 + 两颗小白门牙"""
        draw_ground_shadow(img, bx, by + 2, 7, 3, SWAMP_SHAD)
        _ellipse(img, bx - facing * 7, by + 1, 4.4, 2.0, lambda x, y, nx, ny: BEAV_TAIL if (x + y) % 2 == 0 else PAL["stone_d"])
        _ellipse(img, bx, by - 2, 5.8, 4.2, lambda x, y, nx, ny: BEAV_L if ny < -0.2 else (BEAV_M if ny < 0.4 else BEAV_D))
        hx = bx + facing * 5
        hy = by - 5
        _ellipse(img, hx, hy, 3.6, 3.2, lambda x, y, nx, ny: BEAV_L if ny < 0 else BEAV_M)
        put(img, hx - facing * 1, hy - 3, BEAV_D)
        put(img, hx + facing * 2, hy - 1, PAL["obs_d"])
        put(img, hx + facing * 3, hy, PAL["obs_d"])
        put(img, hx + facing * 3, hy + 1, PAL["snow"])
        put(img, hx + facing * 3, hy + 2, PAL["ivory_h"])
        if carrying_log:
            draw_line(img, hx + facing * 2, hy + 1, hx + facing * 12, hy - 3, LOG_L)
            draw_line(img, hx + facing * 2, hy + 2, hx + facing * 12, hy - 2, LOG_M)
            draw_line(img, hx + facing * 2, hy + 3, hx + facing * 12, hy - 1, LOG_D)

    def draw_lantern_post(img: Image.Image, lx: int, by: int) -> None:
        """木屋旁弯木杆暖光小提灯"""
        for dz in range(13):
            put(img, lx, by - dz, LOG_D if dz % 2 == 0 else LOG_M)
        draw_line(img, lx, by - 12, lx + 5, by - 13, LOG_L)
        put(img, lx + 5, by - 11, LOG_XD)
        # 发光暖金灯笼
        for dy in (-10, -9, -8):
            for dx in (4, 5, 6):
                put(img, lx + dx, by + dy, PAL["gold_h"] if (dx == 5 and dy == -9) else PAL["gold_m"])
        put(img, lx + 5, by - 7, LOG_XD)

    def draw_beaver_lodge(img: Image.Image, lx: int, ly: int, rx: int, ry: int, warm_window: bool = False, with_lantern: bool = False) -> None:
        """温馨枝条泥巴穹顶河狸木屋（带青苔顶、交织木枝纹理、暖光圆窗与石烟囱）"""
        draw_ground_shadow(img, lx, ly + 3, rx + 3, max(5, ry // 2), SWAMP_SHAD)
        draw_dome(img, lx, ly, rx, ry, (LOG_XD, LOG_D, LOG_M, LOG_L), rim=MOSS_M)
        for i in range(-rx + 3, rx - 2, 4):
            draw_line(img, lx + i, ly - ry // 2, lx + i + 3, ly, LOG_L if i % 2 == 0 else LOG_XD)
        # 屋顶一小片青苔
        _ellipse(img, lx - rx // 3, ly - ry + 3, rx * 0.42, ry * 0.25, lambda x, y, nx, ny: MOSS_L if ny < 0 else MOSS_M)
        if warm_window:
            _ellipse(img, lx - 3, ly - ry // 2 + 3, 3.4, 3.4, lambda x, y, nx, ny: PAL["gold_h"] if (nx * nx + ny * ny) < 0.45 else PAL["gold_m"])
            draw_iso_box(img, lx + 5, ly - ry + 2, 3, 2, 7, (PAL["stone_h"], PAL["stone_l"]), (PAL["stone_l"], PAL["stone_m"]), (PAL["stone_m"], PAL["stone_d"]), LOG_XD, 81)
        if with_lantern:
            draw_lantern_post(img, lx + rx + 2, ly + 3)

    # S1: 湿地小溪与啃断树桩（清晰斜穿对角溪流 + 啃断树桩与倒木）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_diagonal_river(s1, up_w=8.5, down_w=8.0, has_dam=False, stage=1)
    draw_chewed_stump(s1, CX - 30, CY + 12, 6, 11)
    draw_chewed_stump(s1, CX + 22, CY - 14, 5, 9)
    draw_3d_tapered_tube(
        s1,
        [(CX - 22, CY + 9, 3.2), (CX - 6, CY + 4, 2.9), (CX + 8, CY - 2, 2.5)],
        (LOG_XD, LOG_D, LOG_M, LOG_L, LOG_IN),
    )

    # S2: 跨河木坝初成（河流已可见明显上下游蓄水趋势 + 跨河原木坝 + 1只河狸）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_diagonal_river(s2, up_w=13.5, down_w=9.5, has_dam=True, stage=2)
    draw_diagonal_log_dam(s2, span=20, height=9, spillways=[0.0])
    draw_beaver(s2, CX - 30, CY + 18, facing=1, carrying_log=True)
    draw_chewed_stump(s2, CX - 48, CY + 10, 5, 10)
    draw_chewed_stump(s2, CX + 38, CY - 14, 4, 8)
    _draw_cattail(s2, CX + 44, CY + 4, 11)

    # S3: 上游莲池、河狸穹顶木屋与白浪大坝
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_diagonal_river(s3, up_w=18.5, down_w=11.0, has_dam=True, stage=3)
    for lx_p, ly_p, bloom in ((-42, -16, True), (-26, -6, False), (-52, -22, False)):
        _ellipse(s3, CX + lx_p, CY + ly_p, 4.8, 2.4, lambda x, y, nx, ny: MOSS_L if nx < 0 else MOSS_M)
        if bloom:
            put(s3, CX + lx_p, CY + ly_p - 1, PAL["sakura_h"])
            put(s3, CX + lx_p + 1, CY + ly_p - 1, PAL["sakura_p"])
    draw_beaver_lodge(s3, CX + 8, CY - 24, 17, 13, warm_window=False, with_lantern=False)
    draw_diagonal_log_dam(s3, span=24, height=12, spillways=[-0.22])
    draw_beaver(s3, CX - 26, CY + 22, facing=1, carrying_log=True)
    draw_chewed_stump(s3, CX - 52, CY + 12, 5, 10)
    _draw_cattail(s3, CX + 46, CY + 4, 12)
    _draw_cattail(s3, CX - 56, CY - 4, 11)

    # S4: 蓄水河狸湿地奇观（宽广上游莲花水库 + 宏伟双白浪飞瀑跨河大坝 + 下游清溪 + 暖窗提灯河狸木屋 + 3只忙碌河狸！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_diagonal_river(s4, up_w=23.0, down_w=13.0, has_dam=True, stage=4)
    # 上游平静水库里的睡莲叶与粉白睡莲花
    for lx_p, ly_p, bloom in ((-52, -20, True), (-38, -10, False), (-28, -18, True), (-18, -8, False), (-46, -12, True)):
        _ellipse(s4, CX + lx_p, CY + ly_p, 5.2, 2.6, lambda x, y, nx, ny: MOSS_L if nx < 0 else MOSS_M)
        if bloom:
            put(s4, CX + lx_p, CY + ly_p - 1, PAL["sakura_h"])
            put(s4, CX + lx_p - 1, CY + ly_p - 1, PAL["sakura_m"])
            put(s4, CX + lx_p + 1, CY + ly_p - 1, PAL["sakura_p"])
    # 温馨河狸穹顶木屋（坐落上游东北泥岸，带暖金圆窗、小石烟囱与木杆提灯！）
    draw_beaver_lodge(s4, CX + 12, CY - 26, 22, 17, warm_window=True, with_lantern=True)
    # 跨河弧形编织原木大坝 + 双道雪白泡沫飞瀑倾泻入下游低水位小溪！
    draw_diagonal_log_dam(s4, span=28, height=14, spillways=[-0.30, 0.28])
    # 泥岸上扛原木的忙碌河狸们
    draw_beaver(s4, CX - 30, CY + 24, facing=1, carrying_log=True)
    draw_beaver(s4, CX + 44, CY - 8, facing=-1, carrying_log=True)
    draw_beaver(s4, CX - 10, CY + 28, facing=1, carrying_log=False)
    # 岸边啃断树桩与芦苇香蒲
    draw_chewed_stump(s4, CX - 56, CY + 14, 6, 11)
    draw_chewed_stump(s4, CX + 58, CY - 6, 5, 9)
    for rx_c, ry_c in ((-62, -4), (-44, 24), (54, 4), (44, -22), (24, 28)):
        _draw_cattail(s4, CX + rx_c, CY + ry_c, 13)

    base = "/assets/landmarks/swamp/beaver-log-dam"
    return save_landmark(
        pub / "swamp/beaver-log-dam",
        [s1, s2, s3, s4],
        {
            "id": "beaver-log-dam",
            "name": "河狸水坝湿地",
            "subtitle": "湿地小溪 → 跨河木坝 → 河狸木屋 → 蓄水飞瀑河狸湿地",
            "theme": "swamp",
            "medium": "swamp",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.40,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "湿地小溪", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "跨河木坝", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "河狸木屋", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "蓄水飞瀑湿地",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 9, "dy": -31, "color": "#ffe89a"},
                        {"dx": 41, "dy": -32, "color": "#ffdf80"},
                    ],
                    "animFx": [
                        {"type": "waterfall_spray", "dx": -11, "dy": 4, "height": 16, "width": 7},
                        {"type": "waterfall_spray", "dx": 4, "dy": -5, "height": 16, "width": 7},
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
