"""
灵屿 · 滨海（coast）6 套旗舰新奇观：
1. 潮汐寄居蟹巨壳镇（hermit-crab-shell-town）
2. 海龟产卵碧蓝泻湖（sea-turtle-lagoon）
3. 海风盐田风车栈（coastal-salt-pan-windmill）
4. 热带棕榈提基海滩吧（tropical-tiki-beach-bar）
5. 海崖潮汐水车磨坊（cliffside-tidal-watermill）
6. 搁浅巨鲸珊瑚肋骨湾（whale-fall-rib-cove）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from import_ai_landmark import add_biome_bottom_underglow, draw_biome_foundation_skirt, process_voxel_subject, seat_voxel_subject
from landmark_engine import (
    IsoGrid21,
    PAL,
    draw_3d_tapered_tube,
    draw_banner,
    draw_brazier,
    draw_gable_roof,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_water_shadow_and_foam,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
STONE_TOP = (PAL["stone_h"], PAL["stone_l"])
STONE_L = (PAL["stone_l"], PAL["stone_m"])
STONE_R = (PAL["stone_m"], PAL["stone_d"])
SAND_TOP = (PAL["sand_h"], PAL["sand_l"])
SAND_L = (PAL["sand_l"], PAL["sand_m"])
SAND_R = (PAL["sand_m"], PAL["sand_d"])


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _palm(img: Image.Image, cx: int, by: int, lean: int = 1, h: int = 16) -> None:
    tx, ty = cx, by
    for i in range(h):
        t = i / max(1, h)
        tx = cx + int(round(lean * t * t * 6))
        ty = by - i
        put(img, tx, ty, PAL["wood_m"] if i % 2 == 0 else PAL["wood_d"])
        put(img, tx - 1, ty, PAL["wood_l"])
    for fx, fy in [(-9, -2), (-7, 2), (-4, -6), (0, -7), (4, -6), (9, -2), (7, 2), (-3, 4), (3, 4)]:
        steps = max(abs(fx), abs(fy))
        for s in range(1, steps + 1):
            u = s / steps
            put(img, tx + int(round(fx * u)), ty + int(round(fy * u + u * u * 2.0)), PAL["leaf_h"] if fy < 0 else PAL["leaf_l"])


def _water_foam(img: Image.Image, cx: int, cy: int, rx: int, ry: int) -> None:
    for deg in range(0, 360, 5):
        rad = math.radians(deg)
        x = cx + int(round(math.cos(rad) * rx))
        y = cy + int(round(math.sin(rad) * ry))
        put(img, x, y, PAL["water_p"] if deg % 10 == 0 else PAL["water_h"])


# =============================================================================
# 1. 潮汐寄居蟹巨壳镇（真 3D 连续螺旋海螺壳 + 脚底扎根投影 + 壳背 2:1 支撑木台渔屋）
# =============================================================================
def craft_hermit_crab_shell_town(pub: Path) -> dict:
    """滨海 05：潮汐寄居蟹巨壳镇：海滩螺壳 → 提灯寄居蟹 → 壳顶双渔屋 → 巨壳海螺渔村镇"""
    W, H = 180, 144
    CX, CY = 90, 94

    CRAB_XD = (112, 34, 24, 255)
    CRAB_D = (158, 50, 32, 255)
    CRAB_M = (208, 80, 44, 255)
    CRAB_L = (238, 124, 70, 255)
    CRAB_H = (254, 178, 122, 255)

    SH_XD = (102, 68, 50, 255)
    SH_D = (146, 102, 76, 255)
    SH_M = (188, 146, 112, 255)
    SH_L = (224, 194, 160, 255)
    SH_H = (248, 232, 208, 255)

    SAND_SHAD = (132, 114, 82, 255)
    SAND_SHAD_D = (104, 88, 62, 255)

    def draw_ground_shadow(img: Image.Image, cx: float, cy: float, rx: float, ry: float) -> None:
        """真实贴地接触暗影（彻底告别浮在表面的贴图感！）"""
        _ellipse(
            img, cx, cy, rx, ry,
            lambda x, y, nx, ny: SAND_SHAD_D if (nx * nx + ny * ny) < 0.45 else (SAND_SHAD if (x + y) % 2 == 0 else None),
        )

    def draw_thick_seg(img: Image.Image, x0: float, y0: float, x1: float, y1: float, r0: float, r1: float, pal: tuple[RGBA, RGBA, RGBA, RGBA]) -> None:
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
                        c = pal[3] if light > 0.55 else (pal[2] if light > 0.05 else (pal[1] if light > -0.55 else pal[0]))
                        put(img, int(round(px)) + dx, int(round(py)) + dy, c)

    def draw_3d_conch_shell(img: Image.Image, cx: int, cy: int, length: float, max_r: float, apex_dir: int = 1) -> None:
        """
        真 3D 连续参数化螺旋海螺壳（绝非几个圆片硬叠！）：
        从远端尖塔 (t=0) 连续渐变扭转至宽大前口 (t=1)，带立体螺纹起伏、棕褐生长环带与底部深暗影！
        """
        steps = max(28, int(length * 2.2))
        for i in range(steps + 1):
            t = i / steps  # 0 = 远端螺尖, 1 = 前大螺口
            # 轻微向上拱起的自然海螺中轴线
            ax = cx + apex_dir * (length * (0.68 - t * 0.92))
            ay = cy - (length * 0.28 * (1.0 - t)) - math.sin(t * math.pi) * (max_r * 0.22)
            # 螺旋膨大半径 + 螺环凹凸肋脊
            whorl_rib = 1.0 + 0.09 * math.sin(t * math.pi * 7.5)
            r = max(1.8, max_r * (0.14 + 0.86 * (t ** 0.78)) * whorl_rib)
            band = math.sin(t * math.pi * 7.5) < -0.45
            ir = int(math.ceil(r))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    if (dx / r) ** 2 + (dy / (r * 0.88)) ** 2 <= 1.0:
                        nx = dx / r
                        ny = dy / (r * 0.88)
                        light = (-nx * 0.45 - ny * 0.72)
                        if band and ny > -0.5:
                            c = SH_XD if light < -0.15 else SH_D
                        elif light > 0.52:
                            c = SH_H
                        elif light > 0.12:
                            c = SH_L
                        elif light > -0.28:
                            c = SH_M
                        elif light > -0.62:
                            c = SH_D
                        else:
                            c = SH_XD
                        put(img, int(round(ax)) + dx, int(round(ay)) + dy, c)
        # 螺口内部深邃阴影腔（与寄居蟹躯干自然咬合！）
        mx = cx - apex_dir * int(round(length * 0.22))
        my = cy + int(round(max_r * 0.22))
        _ellipse(img, mx, my, max_r * 0.72, max_r * 0.56, lambda x, y, nx, ny: SH_XD if (nx * nx + ny * ny) < 0.72 else SH_D)

    def draw_grounded_crab(img: Image.Image, cx: int, cy: int, scale: float) -> None:
        """带每一只脚底沙地接触暗影的立体寄居蟹（稳稳扎根地面，绝不悬浮！）"""
        cpal = (CRAB_XD, CRAB_D, CRAB_M, CRAB_L)
        leg_defs = [
            (-8, 1, -19, -3, -24, 11, 2.3),
            (-10, -1, -23, -5, -28, 7, 2.0),
            (-10, -3, -21, -8, -26, 2, 1.7),
            (8, 2, 18, -1, 22, 12, 2.3),
            (10, 0, 22, -3, 27, 8, 2.0),
            (11, -2, 23, -6, 28, 3, 1.7),
        ]
        # 先在每个脚尖落点画沙地接触暗影！
        for _, _, _, _, fx, fy, _ in leg_defs:
            draw_ground_shadow(img, cx + fx * scale, cy + fy * scale + 1, 3.0 * scale, 1.5 * scale)
        draw_ground_shadow(img, cx - 14 * scale, cy + 15 * scale, 6.0 * scale, 2.5 * scale)
        draw_ground_shadow(img, cx + 6 * scale, cy + 16 * scale, 4.5 * scale, 2.0 * scale)

        # 绘制 3 对折膝节肢步足
        for x0, y0, kx, ky, fx, fy, r in leg_defs:
            draw_thick_seg(img, cx + x0 * scale, cy + y0 * scale, cx + kx * scale, cy + ky * scale, r * scale, r * 0.82 * scale, cpal)
            draw_thick_seg(img, cx + kx * scale, cy + ky * scale, cx + fx * scale, cy + fy * scale, r * 0.82 * scale, max(0.8, r * 0.35 * scale), cpal)
            put(img, int(round(cx + kx * scale)), int(round(cy + ky * scale - 1)), CRAB_H)

        # 蟹头与一对黑亮竖眼柄
        _ellipse(img, cx - 1 * scale, cy + 1 * scale, 9.5 * scale, 6.0 * scale,
                 lambda x, y, nx, ny: CRAB_H if (ny < -0.35 and nx < 0.2) else (CRAB_L if ny < 0.15 else (CRAB_M if ny < 0.6 else CRAB_D)))
        for es in (-1, 1):
            ex = int(round(cx + (-2 + es * 3.0) * scale))
            ey = int(round(cy - 4.0 * scale))
            for dz in range(max(3, int(round(4.5 * scale)))):
                put(img, ex, ey + dz, CRAB_L if dz < 2 else CRAB_M)
            put(img, ex, ey - 1, (32, 22, 24, 255))
            put(img, ex + 1, ey - 1, (32, 22, 24, 255))
            put(img, ex, ey - 2, (32, 22, 24, 255))
            put(img, ex + 1, ey - 2, PAL["snow"])

        # 左巨螯 + 右中螯（贴地落影，带张开钳指）
        draw_thick_seg(img, cx - 6 * scale, cy + 4 * scale, cx - 14 * scale, cy + 8 * scale, 2.9 * scale, 4.0 * scale, cpal)
        _ellipse(img, cx - 15 * scale, cy + 10 * scale, 5.8 * scale, 4.6 * scale,
                 lambda x, y, nx, ny: CRAB_H if (nx < 0.1 and ny < -0.15) else (CRAB_L if ny < 0.35 else (CRAB_M if ny < 0.7 else CRAB_D)))
        draw_thick_seg(img, cx - 13 * scale, cy + 13 * scale, cx - 10 * scale, cy + 16 * scale, 2.0 * scale, 0.9 * scale, cpal)
        draw_thick_seg(img, cx - 17 * scale, cy + 13 * scale, cx - 14 * scale, cy + 17 * scale, 1.8 * scale, 0.8 * scale, cpal)

        draw_thick_seg(img, cx + 6 * scale, cy + 4 * scale, cx + 8 * scale, cy + 10 * scale, 2.4 * scale, 3.2 * scale, cpal)
        _ellipse(img, cx + 6 * scale, cy + 13 * scale, 4.6 * scale, 3.8 * scale,
                 lambda x, y, nx, ny: CRAB_H if (nx < 0.1 and ny < -0.2) else (CRAB_L if ny < 0.35 else CRAB_D))
        draw_thick_seg(img, cx + 3 * scale, cy + 15 * scale, cx + 1 * scale, cy + 17 * scale, 1.6 * scale, 0.7 * scale, cpal)

    def draw_braced_cabin(img: Image.Image, hx: int, hy: int, rx: int, h: int, roof_style: str = "blue", flag: bool = False) -> None:
        """带木支撑斜撑与木栈底座的壳背 2:1 渔屋（物理锚入螺壳，绝不悬空贴在壳上！）"""
        # 嵌入螺壳的竖向与斜向木支撑柱
        for sx in (hx - rx, hx, hx + rx):
            for dz in range(5):
                put(img, sx, hy + 2 + dz, PAL["wood_d"] if dz % 2 == 0 else PAL["wood_m"])
        draw_iso_box(img, hx, hy + 2, rx + 2, max(2, (rx + 2) // 2), 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], hx)
        draw_iso_box(img, hx, hy, rx, max(2, rx // 2), h, WOOD_TOP, (PAL["ivory_h"], PAL["ivory_m"]), (PAL["ivory_m"], PAL["wood_l"]), PAL["wood_d"], hx + hy)
        if roof_style == "blue":
            draw_gable_roof(img, hx, hy - h, rx + 2, max(3, rx // 2 + 1), 6, PAL["water_l"], PAL["water_d"], PAL["water_p"])
        elif roof_style == "red":
            draw_gable_roof(img, hx, hy - h, rx + 2, max(3, rx // 2 + 1), 6, PAL["cloth_h"], PAL["cloth_d"], PAL["gold_h"])
        elif roof_style == "orange":
            draw_gable_roof(img, hx, hy - h, rx + 2, max(3, rx // 2 + 1), 6, PAL["lava_l"], PAL["cloth_m"], PAL["gold_h"])
        else:
            draw_gable_roof(img, hx, hy - h, rx + 2, max(3, rx // 2 + 1), 6, (94, 154, 138, 255), (46, 90, 82, 255), (146, 198, 182, 255))
        put(img, hx - 2, hy - h // 2, PAL["gold_h"])
        put(img, hx + 2, hy - h // 2 + 1, PAL["gold_h"])
        if flag:
            draw_line(img, hx, hy - h - 5, hx, hy - h - 13, PAL["wood_d"])
            draw_banner(img, hx + 1, hy - h - 13, 8, 3)

    # S1：沙滩螺壳（带底部接地暗影）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s1, CX, CY + 5, 16, 6)
    draw_3d_conch_shell(s1, CX + 2, CY - 1, 20, 9.5, apex_dir=-1)
    _ellipse(s1, CX + 5, CY + 3, 4.5, 3, lambda x, y, nx, ny: CRAB_L if ny < 0 else CRAB_D)
    put(s1, CX + 4, CY - 1, (32, 22, 24, 255))
    put(s1, CX + 7, CY - 1, (32, 22, 24, 255))

    # S2：提灯寄居蟹（带完整接地影）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s2, CX + 2, CY + 8, 24, 9)
    draw_3d_conch_shell(s2, CX + 6, CY - 8, 28, 13.5, apex_dir=1)
    draw_grounded_crab(s2, CX - 2, CY + 1, 0.9)
    draw_line(s2, CX + 10, CY - 19, CX + 10, CY - 32, PAL["wood_d"])
    draw_line(s2, CX + 4, CY - 32, CX + 11, CY - 32, PAL["wood_m"])
    put(s2, CX + 4, CY - 30, PAL["gold_h"])

    # S3：壳顶双渔屋寄居蟹
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_3d_conch_shell(s3, CX - 2, CY - 12, 38, 17.5, apex_dir=-1)
    draw_grounded_crab(s3, CX + 2, CY + 1, 1.12)
    draw_braced_cabin(s3, CX - 10, CY - 26, 7, 8, roof_style="blue", flag=False)
    draw_braced_cabin(s3, CX + 7, CY - 22, 7, 7, roof_style="red", flag=True)

    # S4：巨壳海螺渔村镇（3D 连续螺旋巨壳 + 4 座带木撑渔屋与木梯）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_3d_conch_shell(s4, CX + 6, CY - 16, 48, 22.0, apex_dir=1)
    draw_grounded_crab(s4, CX - 4, CY + 2, 1.38)
    draw_braced_cabin(s4, CX + 4, CY - 39, 8, 9, roof_style="blue", flag=True)
    draw_braced_cabin(s4, CX + 18, CY - 31, 7, 8, roof_style="orange", flag=False)
    draw_braced_cabin(s4, CX - 12, CY - 28, 7, 8, roof_style="red", flag=True)
    draw_braced_cabin(s4, CX + 22, CY - 18, 7, 7, roof_style="teal", flag=False)
    draw_line(s4, CX + 4, CY - 34, CX + 1, CY - 22, PAL["wood_h"])
    draw_line(s4, CX + 5, CY - 34, CX + 2, CY - 22, PAL["wood_d"])
    draw_line(s4, CX - 22, CY - 23, CX - 28, CY - 21, PAL["wood_d"])
    put(s4, CX - 28, CY - 19, PAL["gold_h"])

    base = "/assets/landmarks/coast/hermit-crab-shell-town"
    return save_landmark(
        pub / "coast/hermit-crab-shell-town",
        [s1, s2, s3, s4],
        {
            "id": "hermit-crab-shell-town",
            "name": "潮汐寄居蟹巨壳镇",
            "subtitle": "海滩螺壳 → 提灯寄居蟹 → 壳顶双渔屋 → 巨壳海螺渔村镇",
            "theme": "coast",
            "medium": "coast",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.34,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "海滩螺壳", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "提灯寄居蟹", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 4, "dy": -30, "color": "#ffe28a"}]},
                {"stage": 3, "label": "壳顶双渔屋", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -10, "dy": -30, "color": "#ffe48c"}, {"dx": 7, "dy": -26, "color": "#ffe48c"}],
                 "animFx": [{"type": "chimney_smoke", "dx": -8, "dy": -38, "seed": 15}]},
                {
                    "stage": 4,
                    "label": "巨壳海螺镇",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 4, "dy": -43, "color": "#fff0a0"}, {"dx": -12, "dy": -32, "color": "#ffe28a"}, {"dx": 18, "dy": -35, "color": "#ffe28a"}, {"dx": -28, "dy": -19, "color": "#ffd26a"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 6, "dy": -51, "seed": 17},
                        {"type": "swimming_fish", "dx": -8, "dy": 22, "rx": 42, "ry": 11, "count": 6, "color": "#a8ecff"},
                        {"type": "fireflies", "dx": 4, "dy": -24, "rx": 44, "ry": 18, "count": 8, "color": "#ffe48c"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 2. 海龟产卵湾（彻底取消假封闭水洼！沙滩产卵区自然衔接真实大海 + 3/4 立体雕塑绿海龟！）
# =============================================================================
def craft_sea_turtle_lagoon(pub: Path) -> dict:
    """滨海 06：海龟产卵碧蓝湾：沙滩龟蛋窝 → 幼龟入海 → 成年海龟登岸 → 海龟携幼归湾"""
    W, H = 184, 140
    CX, CY = 92, 88

    TUR_XD = (30, 66, 44, 255)
    TUR_D = (48, 98, 62, 255)
    TUR_M = (74, 138, 84, 255)
    TUR_L = (114, 178, 108, 255)
    TUR_H = (164, 216, 144, 255)
    RIM_L = (212, 198, 148, 255)
    RIM_D = (156, 142, 98, 255)
    SEA_SHAD = (38, 102, 132, 255)

    def draw_3d_sea_turtle(img: Image.Image, cx: int, cy: int, scale: float, facing: int = -1, in_water: bool = True, coral_back: bool = False) -> None:
        """
        真 3/4 立体雕塑绿海龟（绝非圆盘+方格！）：
        - 沿 2:1 斜向游动轴拉伸的流线泪滴形高拱背甲
        - 真实中脊盾板 + 侧盾板立体分块高光 + 米黄锯齿裙边
        - 宽阔后掠弧形浆状前鳍（自然贴身）+ 伸展颈部与立体龟首 + 水下暗影与白浪花！
        """
        rx = max(4, int(round(12 * scale)))
        ry = max(3, int(round(7.5 * scale)))

        # 1. 水下/沙面真实投影（偏右下，让海龟真正浮于真实海面或趴在真实沙滩上！）
        sh_col = SEA_SHAD if in_water else (132, 114, 82, 255)
        _ellipse(img, cx + int(round(2 * scale)), cy + int(round(4 * scale)), rx * 0.95, ry * 0.85,
                 lambda x, y, nx, ny: sh_col if (x + y) % 2 == 0 else None)
        if in_water:
            # 轻盈吃水白浪圈（紧贴海龟边缘，自然融入真实海水！）
            for deg in range(0, 360, 14):
                rad = math.radians(deg)
                wx = cx + int(round(math.cos(rad) * (rx + 2)))
                wy = cy + int(round(math.sin(rad) * (ry + 1.5)))
                put(img, wx, wy, PAL["water_p"] if deg % 28 == 0 else PAL["water_h"])

        # 2. 宽阔浆状弧形前鳍（自然向后外侧弯曲，绝不竖直伸长！）
        for side in (-1, 1):
            steps = max(5, int(round(10 * scale)))
            for i in range(steps):
                u = i / max(1, steps - 1)
                fx = cx + int(round((facing * 5 - facing * u * 11) * scale))
                fy = cy + int(round((side * (4 + math.sin(u * math.pi * 0.7) * 6.5)) * scale))
                w = max(1, int(round((1.0 - u * 0.55) * 2.8 * scale)))
                for dx in range(-w, w + 1):
                    c = TUR_H if (i % 3 == 0 and dx == 0) else (TUR_L if dx <= 0 else TUR_D)
                    put(img, fx + dx, fy, c)
        # 后鳍
        for side in (-1, 1):
            _ellipse(img, cx - facing * rx * 0.82, cy + side * ry * 0.62, max(2, 3.6 * scale), max(1.5, 2.2 * scale),
                     lambda x, y, nx, ny: TUR_M if ny < 0 else TUR_XD)

        # 3. 粗壮脖颈与立体龟首（略微抬起，带吻部与黑亮眼睛）
        hx = cx + facing * int(round(rx * 1.12))
        hy = cy + int(round(ry * 0.1))
        hrx = max(2, int(round(4.6 * scale)))
        hry = max(2, int(round(3.4 * scale)))
        _ellipse(img, hx, hy, hrx, hry, lambda x, y, nx, ny: TUR_H if ny < -0.25 else (TUR_L if ny < 0.3 else TUR_D))
        put(img, hx + facing * max(1, hrx // 2), hy - max(1, hry // 3), (26, 34, 28, 255))
        put(img, hx + facing * max(1, hrx // 2), hy - max(1, hry // 3) - 1, PAL["snow"])

        # 4. 流线泪滴状 3D 高拱龟壳（前宽后略收，真实六角盾板隆起！）
        dome_h = max(2, int(round(4.5 * scale)))
        for dy in range(-ry - dome_h, ry + 1):
            for dx in range(-rx, rx + 1):
                # 前宽后收的泪滴轮廓
                lx = dx * facing  # +rx 头部端, -rx 尾部端
                taper = 1.0 if lx >= 0 else max(0.55, 1.0 + (lx / max(1, rx)) * 0.35)
                nx = dx / max(1, rx)
                ny = (dy + dome_h * 0.45) / max(1, ry * taper)
                d2 = nx * nx + ny * ny
                if d2 > 1.0:
                    continue
                d = math.sqrt(d2)
                # 外圈米黄盾缘裙边
                if d > 0.82:
                    c = RIM_L if (ny < 0.15 and nx * facing > -0.4) else RIM_D
                else:
                    # 真实中脊盾板（3 块六角形）+ 两侧肋盾板（非方格！）
                    scute_x = abs((nx * 2.2) % 1.0 - 0.5)
                    scute_y = abs((ny * 1.6) % 1.0 - 0.5)
                    is_seam = (scute_x > 0.43 and abs(ny) < 0.65) or (abs(abs(ny) - 0.36) < 0.06 and abs(nx) < 0.72)
                    light = -nx * 0.35 - ny * 0.65 + (1.0 - d) * 0.35
                    if is_seam:
                        c = TUR_XD
                    elif light > 0.45:
                        c = TUR_H
                    elif light > 0.1:
                        c = TUR_L
                    elif light > -0.25:
                        c = TUR_M
                    else:
                        c = TUR_D
                put(img, cx + dx, cy + dy, c)

        # 5. 古龟背上生长的多彩迷你珊瑚与海葵
        if coral_back:
            for ox, oy, ch, cc in [(-5, -8, 5, PAL["sakura_h"]), (1, -10, 6, PAL["tech_m"]), (7, -7, 5, PAL["lava_l"]), (-1, -5, 4, PAL["gold_h"])]:
                for dz in range(ch):
                    put(img, cx + ox, cy + oy - dz, cc if dz >= ch - 2 else PAL["cloth_m"])
                    if dz == ch - 1:
                        put(img, cx + ox - 1, cy + oy - dz, cc)
                        put(img, cx + ox + 1, cy + oy - dz, cc)

    def draw_sand_nest(img: Image.Image, cx: int, cy: int) -> None:
        """真实沙滩浅凹蛋窝（无硬边，自然融入真实沙滩）"""
        _ellipse(img, cx, cy, 12, 6, lambda x, y, nx, ny: PAL["sand_d"] if ny < 0.1 else PAL["sand_m"])
        for ex, ey in ((-4, 1), (0, -1), (4, 1), (-1, 3), (3, 3)):
            _ellipse(img, cx + ex, cy + ey, 2.3, 2.0, lambda x, y, nx, ny: PAL["ivory_h"] if ny < 0 else PAL["ivory_m"])

    def draw_beach_rock(img: Image.Image, cx: int, by: int, rx: int, h: int) -> None:
        _ellipse(img, cx + 2, by + 2, rx + 1, max(2, rx // 2), lambda x, y, nx, ny: (132, 114, 82, 255) if (x + y) % 2 == 0 else None)
        for dz in range(h):
            t = dz / max(1, h - 1)
            crx = max(2, int(round(rx * (1.0 - t * 0.45))))
            for dx in range(-crx, crx + 1):
                c = PAL["leaf_h"] if (dz >= h - 2 and dx <= 0) else (PAL["stone_h"] if dx < -crx // 3 else (PAL["stone_m"] if dx <= crx // 3 else PAL["stone_d"]))
                put(img, cx + dx, by - dz, c)

    # --- S1：沙滩龟蛋窝（紧贴海岸线沙坡，无假水池！） ---
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_nest(s1, CX + 4, CY - 8)
    for gx in (-2, 0, 2):
        draw_line(s1, CX + 14, CY - 12, CX + 14 + gx * 2, CY - 18, PAL["leaf_h"] if gx == 0 else PAL["leaf_m"])

    # --- S2：沙滩蛋窝 + 弯椰树 + 3 只破壳幼龟爬向真实大海！ ---
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sand_nest(s2, CX + 10, CY - 14)
    _palm(s2, CX - 18, CY - 12, -1, 18)
    draw_beach_rock(s2, CX + 24, CY - 12, 6, 7)
    draw_3d_sea_turtle(s2, CX - 6, CY + 2, 0.48, facing=-1, in_water=False)
    draw_3d_sea_turtle(s2, CX + 8, CY + 10, 0.45, facing=-1, in_water=True)
    draw_3d_sea_turtle(s2, CX - 16, CY + 14, 0.48, facing=-1, in_water=True)

    # S3：成年海龟爬上沙岸，龟巢和椰林留在后方。
    voxel_dir = Path(__file__).resolve().parent / "assets" / "voxel_subjects"
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "coast", CX + 6, CY - 8, 39, 16, 3, 460)
    draw_sand_nest(s3, CX + 14, CY - 18)
    _palm(s3, CX - 33, CY - 14, -1, 21)
    _palm(s3, CX + 32, CY - 17, 1, 19)
    draw_beach_rock(s3, CX + 33, CY - 10, 7, 8)
    draw_ground_shadow(s3, CX + 4, CY + 6, 22, 6, (142, 121, 87, 255))
    turtle = process_voxel_subject(voxel_dir / "sea-turtle-lagoon_s3.png", "coast", target_h=51, max_w=75, chroma="magenta", pixel_step=1)
    seat_voxel_subject(s3, turtle, (CX + 5 - turtle.width // 2, CY + 9 - turtle.height))
    draw_beach_rock(s3, CX + 27, CY + 8, 4, 3)
    add_biome_bottom_underglow(s3, "coast", strength=0.24)

    # S4：母龟与两只幼龟在真实岸线前回游。
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s4, "coast", CX + 6, CY - 8, 46, 18, 3, 460)
    draw_sand_nest(s4, CX + 16, CY - 20)
    _palm(s4, CX - 39, CY - 15, -1, 23)
    _palm(s4, CX + 38, CY - 17, 1, 20)
    draw_beach_rock(s4, CX - 34, CY - 8, 9, 11)
    draw_beach_rock(s4, CX + 37, CY - 10, 9, 10)
    draw_water_shadow_and_foam(s4, CX - 16, CY + 13, 18, 6, SEA_SHAD)
    draw_water_shadow_and_foam(s4, CX + 16, CY + 13, 18, 6, SEA_SHAD)
    turtles = process_voxel_subject(voxel_dir / "sea-turtle-lagoon_s4.png", "coast", target_h=66, max_w=106, chroma="magenta", pixel_step=1)
    seat_voxel_subject(s4, turtles, (CX + 3 - turtles.width // 2, CY + 19 - turtles.height), wet_edge=True)
    draw_beach_rock(s4, CX + 37, CY + 8, 5, 4)
    add_biome_bottom_underglow(s4, "coast", strength=0.26)

    base = "/assets/landmarks/coast/sea-turtle-lagoon"
    return save_landmark(
        pub / "coast/sea-turtle-lagoon",
        [s1, s2, s3, s4],
        {
            "id": "sea-turtle-lagoon",
            "name": "海龟产卵碧蓝湾",
            "subtitle": "沙滩龟蛋窝 → 幼龟入海 → 成年海龟登岸 → 海龟携幼归湾",
            "theme": "coast",
            "medium": "coast",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.34,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "沙滩龟蛋窝", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "幼龟入海", "minRichness": 0.28, "src": f"{base}/stage_2.png",
                 "animFx": [{"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 26, "ry": 9, "count": 4, "color": "#a8ecff"}]},
                {"stage": 3, "label": "成年海龟登岸", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 38, "ry": 12, "count": 6, "color": "#a8ecff"}]},
                {
                    "stage": 4,
                    "label": "海龟携幼归湾",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 2, "dy": 0, "color": "#ffe8be"}, {"dx": -32, "dy": 14, "color": "#ccf8ff"}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 16, "rx": 48, "ry": 15, "count": 8, "color": "#ffd87a"},
                        {"type": "fireflies", "dx": 0, "dy": -4, "rx": 46, "ry": 16, "count": 8, "color": "#d8f8ff"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. 海风盐田风车栈（严格 2:1 等距整数网格零重合！共用木堤坝 + 内凹盐池水体 + 扎根白风车与蓝顶盐仓）
# =============================================================================
def craft_coastal_salt_pan_windmill(pub: Path) -> dict:
    """滨海 07：海风盐田风车栈：木框卤水池 → 阶梯粉白盐田 → 提水白风车 → 双风车彩盐栈道"""
    W, H = 184, 144
    CX, CY = 92, 92

    # 严格 2:1 等距网格步长：任意整数格 (gu, gv) 共享堤坝边界，数学上 100% 零重合！
    CELL_RX = 15
    CELL_RY = 8

    PAN_PINK = (242, 178, 192, 255)
    PAN_PINK_L = (252, 208, 218, 255)
    PAN_CREAM = (246, 238, 220, 255)
    PAN_AQUA = (114, 202, 216, 255)
    PAN_AQUA_L = (168, 232, 238, 255)
    SAND_SHAD = (132, 114, 82, 255)

    def cell_xy(gu: int, gv: int) -> tuple[int, int]:
        return CX + (gu - gv) * CELL_RX, CY + (gu + gv) * CELL_RY

    def draw_salt_grid(img: Image.Image, cells: dict[tuple[int, int], tuple[RGBA, RGBA]]) -> None:
        """按 (gu + gv) 从后往前渲染严格零重合的 2:1 盐田格网（带外侧接地暗影、木堤侧壁、池内凹阴影！）"""
        ordered = sorted(cells.keys(), key=lambda p: p[0] + p[1])
        for gu, gv in ordered:
            cx, cy = cell_xy(gu, gv)
            fc, hc = cells[(gu, gv)]
            # 外侧底缘接地暗影（仅在无相邻前格时绘制）
            has_front_u = (gu + 1, gv) in cells
            has_front_v = (gu, gv + 1) in cells
            for dy in range(0, CELL_RY + 1):
                span = int(round(CELL_RX * (1.0 - dy / max(1, CELL_RY))))
                if not has_front_v:
                    for dz in range(1, 4):
                        put(img, cx - span, cy + dy + dz, PAL["wood_m"])
                        put(img, cx - span + 1, cy + dy + dz, PAL["wood_m"])
                    put(img, cx - span, cy + dy + 4, SAND_SHAD)
                if not has_front_u:
                    for dz in range(1, 4):
                        put(img, cx + span, cy + dy + dz, PAL["wood_d"])
                        put(img, cx + span - 1, cy + dy + dz, PAL["wood_d"])
                    put(img, cx + span, cy + dy + 4, SAND_SHAD)
            # 菱形盐池顶面（木框堤坝 + 后壁内凹暗影 + 卤水波纹）
            for dy in range(-CELL_RY, CELL_RY + 1):
                span = int(round(CELL_RX * (1.0 - abs(dy) / max(1, CELL_RY))))
                for dx in range(-span, span + 1):
                    is_rim = abs(dx) >= span - 2 or abs(dy) >= CELL_RY - 1
                    is_inner_shad = (not is_rim) and dy < 0 and (abs(dx) >= span - 4 or abs(dy) >= CELL_RY - 2)
                    if is_rim:
                        c = PAL["wood_h"] if (dy < 0 and dx <= 0) else (PAL["wood_l"] if dy < 0 else PAL["wood_m"])
                    elif is_inner_shad:
                        # 内壁凹陷投影，让盐水真正“盛在池子里”而非贴在平面上！
                        c = (max(0, fc[0] - 32), max(0, fc[1] - 32), max(0, fc[2] - 28), 255)
                    else:
                        ripple = ((dx + dy * 2) % 6 == 0) and (dx < span // 2)
                        c = hc if ripple else fc
                    put(img, cx + dx, cy + dy, c)

    def draw_wood_deck_cell(img: Image.Image, gu: int, gv: int) -> None:
        cx, cy = cell_xy(gu, gv)
        draw_iso_box(img, cx, cy + 2, CELL_RX - 1, CELL_RY - 1, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], gu * 13 + gv)

    def draw_salt_mound(img: Image.Image, cx: int, by: int, r: int) -> None:
        for dy in range(r):
            hw = max(0, int(round((r - dy) * 1.15)))
            for dx in range(-hw, hw + 1):
                c = PAL["snow"] if dx < -hw // 4 else (PAL["ivory_h"] if dx <= hw // 3 else PAL["ivory_m"])
                put(img, cx + dx, by - dy, c)

    def draw_coastal_windmill(img: Image.Image, cx: int, by: int, h: int, arm: int, blue_cap: bool = True, spout_dir: int = -1, angle_deg: float = 45.0) -> None:
        # 接地暗影 + 石砌基座
        _ellipse(img, cx + 2, by + 2, 10, 5, lambda x, y, nx, ny: SAND_SHAD if (x + y) % 2 == 0 else None)
        for dz in range(h):
            t = dz / max(1, h - 1)
            r = max(4, int(round((7.5 if h >= 20 else 5.5) * (1.0 - t * 0.28))))
            for dx in range(-r, r + 1):
                if dz < 4:
                    c = PAL["stone_l"] if dx <= 0 else PAL["stone_d"]
                else:
                    c = PAL["snow"] if dx < -r // 3 else (PAL["ivory_h"] if dx <= r // 3 else PAL["ivory_m"])
                put(img, cx + dx, by - dz, c)
        for dy in range(5):
            put(img, cx + 1, by - dy, PAL["wood_d"])
            put(img, cx + 2, by - dy, PAL["wood_m"])
        cap_r = max(5, int(round((7.5 if h >= 20 else 5.5) * 0.85)))
        for dz in range(7):
            hw = max(0, int(round(cap_r * (1.0 - dz / 6.5))))
            for dx in range(-hw, hw + 1):
                c = (PAL["water_h"] if dx < 0 else PAL["water_d"]) if blue_cap else (PAL["wood_l"] if dx < 0 else PAL["wood_d"])
                put(img, cx + dx, by - h - dz, c)
        hub_x, hub_y = cx - 2, by - h + 2
        for k in range(4):
            rad = math.radians(angle_deg + k * 90.0)
            ca, sa = math.cos(rad), math.sin(rad)
            nx, ny = -sa, ca
            for t_i in range(2, arm + 1):
                px, py = hub_x + ca * t_i, hub_y + sa * t_i
                put(img, int(round(px)), int(round(py)), PAL["wood_d"])
                if t_i >= 3:
                    put(img, int(round(px + nx)), int(round(py + ny)), PAL["ivory_h"])
                    put(img, int(round(px + nx * 2)), int(round(py + ny * 2)), PAL["sand_h"] if t_i % 3 != 0 else PAL["wood_l"])
        put(img, hub_x, hub_y, PAL["wood_d"])
        sx = cx + spout_dir * 5
        sy = by - 5
        draw_line(img, cx + spout_dir * 3, sy, sx + spout_dir * 5, sy + 3, PAL["wood_m"])
        for dy in range(6):
            put(img, sx + spout_dir * 5, sy + 3 + dy, PAL["water_p"] if dy % 2 == 0 else PAL["water_h"])

    # --- S1：单格木框卤水池 + 盐堆 ---
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_salt_grid(s1, {(0, 0): (PAN_AQUA, PAN_AQUA_L)})
    draw_salt_mound(s1, CX + 5, CY - 2, 5)
    draw_line(s1, CX + 11, CY - 9, CX + 13, CY, PAL["wood_d"])

    # --- S2：严格零重合 3 格阶梯盐池 + 左侧木台双盐堆 ---
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_salt_grid(s2, {
        (0, -1): (PAN_PINK, PAN_PINK_L),
        (1, -1): (PAN_AQUA, PAN_AQUA_L),
        (0, 0): (PAN_CREAM, PAL["snow"]),
    })
    draw_wood_deck_cell(s2, -1, 0)
    dx2, dy2 = cell_xy(-1, 0)
    draw_salt_mound(s2, dx2 - 4, dy2, 5)
    draw_salt_mound(s2, dx2 + 5, dy2 - 2, 5)

    # --- S3：严格零重合 4 格盐田 + 白墙提水风车 + 右侧盐堆木台 ---
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_salt_grid(s3, {
        (-1, 0): (PAN_PINK, PAN_PINK_L),
        (0, 0): (PAN_CREAM, PAL["snow"]),
        (-1, 1): ((248, 202, 174, 255), PAL["sand_p"]),
        (0, 1): (PAN_AQUA, PAN_AQUA_L),
    })
    draw_wood_deck_cell(s3, 1, 0)
    wx3, wy3 = cell_xy(0, -1)
    draw_coastal_windmill(s3, wx3, wy3 + 2, 20, 12, blue_cap=False, spout_dir=-1)
    sx3, sy3 = cell_xy(1, 0)
    draw_salt_mound(s3, sx3 - 4, sy3, 5)
    draw_salt_mound(s3, sx3 + 5, sy3 + 1, 5)

    # --- S4：严格零重合 6 格（3×2）粉白蓝阶梯盐田 + 双蓝顶白风车（原生 4 帧旋转）+ 蓝顶盐仓 + 三座雪白盐山 ---
    def _build_salt_s4(frame_idx: int) -> Image.Image:
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_salt_grid(im, {
            (-1, -1): (PAN_PINK, PAN_PINK_L),
            (0, -1): (PAN_AQUA, PAN_AQUA_L),
            (-1, 0): (PAN_PINK, PAN_PINK_L),
            (0, 0): (PAN_CREAM, PAL["snow"]),
            (-1, 1): (PAN_CREAM, PAL["snow"]),
            (0, 1): (PAN_AQUA, PAN_AQUA_L),
        })
        draw_wood_deck_cell(im, 1, 1)
        shx, shy = cell_xy(1, 0)
        draw_iso_box(im, shx, shy + 2, 11, 6, 9, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 6)
        draw_gable_roof(im, shx, shy - 7, 13, 7, 6, PAL["water_l"], PAL["water_d"], PAL["water_p"])
        w1x, w1y = cell_xy(0, -2)
        w2x, w2y = cell_xy(-2, -1)
        draw_coastal_windmill(im, w1x + 4, w1y + 4, 24, 14, blue_cap=True, spout_dir=-1, angle_deg=45.0 + frame_idx * 22.5)
        draw_coastal_windmill(im, w2x + 4, w2y + 4, 17, 10, blue_cap=True, spout_dir=1, angle_deg=20.0 + frame_idx * 22.5)
        smx, smy = cell_xy(1, 1)
        draw_salt_mound(im, smx - 6, smy, 5)
        draw_salt_mound(im, smx + 1, smy + 2, 6)
        draw_salt_mound(im, smx + 7, smy - 1, 5)
        return im

    s4_frames = [_build_salt_s4(i) for i in range(4)]
    s4 = s4_frames[0]

    base = "/assets/landmarks/coast/coastal-salt-pan-windmill"
    return save_landmark(
        pub / "coast/coastal-salt-pan-windmill",
        [s1, s2, s3, s4],
        {
            "id": "coastal-salt-pan-windmill",
            "name": "海风盐田风车栈",
            "subtitle": "木框卤水池 → 阶梯粉白盐田 → 提水白风车 → 双风车彩盐栈道",
            "theme": "coast",
            "medium": "coast",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "木框卤水池", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "粉白盐田", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "提水白风车", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "drifting_clouds", "dx": 0, "dy": -34, "span": 52, "count": 2}]},
                {
                    "stage": 4,
                    "label": "双风车彩盐栈",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "frames": [f"{base}/stage_4_f{i}.png" for i in range(4)],
                    "fps": 4,
                    "glows": [{"dx": 28, "dy": -24, "color": "#fff2c6"}, {"dx": 15, "dy": 0, "color": "#ffe28a"}],
                    "animFx": [
                        {"type": "drifting_clouds", "dx": 0, "dy": -40, "span": 64, "count": 3},
                        {"type": "fireflies", "dx": 0, "dy": 4, "rx": 50, "ry": 18, "count": 9, "color": "#fff2f8"},
                    ],
                },
            ],
        },
        extra_frames={f"stage_4_f{i}.png": s4_frames[i] for i in range(4)},
    )


# =============================================================================
# 4. 热带棕榈提基海滩吧（2:1 严格网格木栈台 + 接地沙影 + 立体竹桩双层茅草提基营地）
# =============================================================================
def craft_tropical_tiki_beach_bar(pub: Path) -> dict:
    """滨海 08：热带棕榈提基海滩吧：椰影冲浪板 → 竹编遮阳亭 → 篝火提基吧 → 双层棕榈海滩营地"""
    W, H = 180, 142
    CX, CY = 90, 92

    THATCH_L = (232, 186, 98, 255)
    THATCH_M = (196, 146, 68, 255)
    THATCH_D = (146, 102, 46, 255)
    SAND_SHAD = (132, 114, 82, 255)
    SAND_SHAD_D = (104, 88, 62, 255)

    def draw_tiki_hut(img: Image.Image, cx: int, by: int, rx: int, h: int, grounded: bool = True) -> None:
        if grounded:
            draw_ground_shadow(img, cx + 2, by + 3, rx + 4, max(4, rx // 2 + 2), SAND_SHAD_D, SAND_SHAD)
        draw_iso_box(img, cx, by, rx, max(3, rx // 2), 4, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], cx)
        for px in (cx - rx + 2, cx, cx + rx - 2):
            for dy in range(h):
                put(img, px, by - 4 - dy, PAL["wood_l"] if px < cx else (PAL["wood_m"] if dy % 2 == 0 else PAL["wood_d"]))
        draw_gable_roof(img, cx, by - 3 - h, rx + 4, max(4, rx // 2 + 2), max(6, rx // 2 + 2), THATCH_L, THATCH_D, PAL["gold_h"])
        for lx in range(-rx + 2, rx - 1, 4):
            put(img, cx + lx, by - 2 - h, PAL["gold_h"])

    def draw_palm_grounded(img: Image.Image, cx: int, by: int, lean: int, h: int) -> None:
        draw_ground_shadow(img, cx + lean * 4, by + 2, 7, 3, SAND_SHAD, SAND_SHAD)
        _palm(img, cx, by, lean, h)

    # S1：椰树与彩色冲浪板（带沙地接地影）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_palm_grounded(s1, CX - 6, CY + 2, -1, 18)
    draw_ground_shadow(s1, CX + 7, CY + 3, 5, 2, SAND_SHAD)
    for dy in range(11):
        put(s1, CX + 6, CY + 2 - dy, PAL["cloth_h"] if dy % 3 != 0 else PAL["snow"])
        put(s1, CX + 7, CY + 2 - dy, PAL["cloth_m"])
    draw_brazier(s1, CX + 14, CY + 6, lit=True)

    # S2：竹编海滩遮阳亭 + 双椰树
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_palm_grounded(s2, CX - 24, CY, -1, 19)
    draw_palm_grounded(s2, CX + 26, CY - 2, 1, 17)
    draw_tiki_hut(s2, CX, CY + 2, 11, 8, grounded=True)
    draw_brazier(s2, CX - 14, CY + 10, lit=True)

    # S3：严格 2:1 木栈平台 + 篝火提基吧
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_palm_grounded(s3, CX - 38, CY - 2, -1, 21)
    draw_palm_grounded(s3, CX + 38, CY - 4, 1, 20)
    draw_ground_shadow(s3, CX + 2, CY + 12, 30, 12, SAND_SHAD_D, SAND_SHAD)
    draw_iso_box(s3, CX, CY + 10, 26, 12, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 81)
    draw_tiki_hut(s3, CX + 4, CY - 2, 13, 10, grounded=False)
    draw_tiki_hut(s3, CX - 22, CY + 8, 8, 7, grounded=True)
    draw_brazier(s3, CX - 4, CY + 15, lit=True, flame_c=PAL["lava_h"])
    draw_brazier(s3, CX + 22, CY + 12, lit=True, flame_c=PAL["lava_h"])

    # S4：严格 2:1 拼合木栈双层棕榈提基海滩营地（接地暗影 + 零重叠布局）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g4 = IsoGrid21(CX, CY + 8, 16, 8)
    draw_palm_grounded(s4, CX - 52, CY - 2, -1, 24)
    draw_palm_grounded(s4, CX - 36, CY - 14, -1, 19)
    draw_palm_grounded(s4, CX + 50, CY - 4, 1, 22)
    draw_palm_grounded(s4, CX + 36, CY - 16, 1, 18)
    for gu, gv in ((-1, 0), (0, 0), (1, 0), (0, 1)):
        px, py = g4.cell_xy(gu, gv)
        draw_ground_shadow(s4, px + 2, py + 4, 17, 9, SAND_SHAD_D, SAND_SHAD)
        draw_iso_box(s4, px, py + 2, 15, 7, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], gu * 7 + gv)
    mx, my = g4.cell_xy(0, -1)
    draw_tiki_hut(s4, mx + 6, my + 2, 15, 10, grounded=True)
    draw_tiki_hut(s4, mx + 6, my - 14, 10, 8, grounded=False)
    draw_line(s4, mx + 6, my - 28, mx + 6, my - 37, PAL["wood_d"])
    draw_banner(s4, mx + 7, my - 37, 10, 3)
    lx, ly = g4.cell_xy(-1, 0)
    rx, ry = g4.cell_xy(1, 0)
    draw_tiki_hut(s4, lx - 6, ly, 9, 8, grounded=False)
    draw_tiki_hut(s4, rx + 6, ry, 9, 7, grounded=False)
    for bx, by in ((-10, 14), (6, 18), (22, 14), (-38, 10)):
        draw_brazier(s4, CX + bx, CY + by, lit=True, flame_c=PAL["lava_h"])

    base = "/assets/landmarks/coast/tropical-tiki-beach-bar"
    return save_landmark(
        pub / "coast/tropical-tiki-beach-bar",
        [s1, s2, s3, s4],
        {
            "id": "tropical-tiki-beach-bar",
            "name": "热带棕榈提基海滩吧",
            "subtitle": "椰影冲浪板 → 竹编遮阳亭 → 篝火提基吧 → 双层棕榈海滩营地",
            "theme": "coast",
            "medium": "coast",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.34,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "椰影冲浪板", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 14, "dy": 2, "color": "#ffb84d"}]},
                {"stage": 2, "label": "竹编遮阳亭", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 0, "dy": -8, "color": "#ffe28a"}]},
                {"stage": 3, "label": "篝火提基吧", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -4, "dy": 11, "color": "#ffaa38"}, {"dx": 4, "dy": -12, "color": "#ffe28a"}],
                 "animFx": [{"type": "chimney_smoke", "dx": -4, "dy": 8, "seed": 21}]},
                {
                    "stage": 4,
                    "label": "棕榈海滩营地",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 22, "dy": -20, "color": "#fff0a0"}, {"dx": 6, "dy": 14, "color": "#ffaa38"}, {"dx": -22, "dy": -2, "color": "#ffe28a"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 6, "dy": 10, "seed": 22},
                        {"type": "fireflies", "dx": 0, "dy": -8, "rx": 48, "ry": 20, "count": 12, "color": "#ffd87a"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 5. 海崖潮汐水车磨坊（锚定真实海岸线 + 石崖接地暗影 + 双木水轮直浸真实大海溅白浪）
# =============================================================================
def craft_cliffside_tidal_watermill(pub: Path) -> dict:
    """滨海 09：海崖潮汐水车磨坊：海崖石基 → 临海木水轮 → 崖壁磨坊屋 → 双轮潮汐引水磨坊"""
    W, H = 176, 144
    CX, CY = 88, 94
    SAND_SHAD = (132, 114, 82, 255)
    SAND_SHAD_D = (104, 88, 62, 255)

    def draw_waterwheel(img: Image.Image, cx: int, cy: int, r: int, angle_offset: float = 0.0) -> None:
        # 水轮下方真实海水投影与飞溅白浪花
        draw_water_shadow_and_foam(img, cx, cy + r - 1, max(6, r * 0.7), 3)
        for deg in range(0, 360, 6):
            rad = math.radians(deg)
            x = cx + int(round(math.cos(rad) * r * 0.72))
            y = cy + int(round(math.sin(rad) * r))
            put(img, x, y, PAL["wood_h"] if deg < 180 else PAL["wood_d"])
            put(img, x + 1, y, PAL["wood_m"])
        for ang in range(0, 180, 30):
            rad = math.radians(ang + angle_offset)
            dx = int(round(math.cos(rad) * r * 0.72))
            dy = int(round(math.sin(rad) * r))
            draw_line(img, cx - dx, cy - dy, cx + dx, cy + dy, PAL["wood_d"])
            # 外圈木叶拨水板
            put(img, cx + dx, cy + dy, PAL["wood_h"])
            put(img, cx - dx, cy - dy, PAL["wood_h"])
        put(img, cx, cy, PAL["gold_l"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s1, "coast", CX - 4, CY + 6, rx=22, ry=11, thickness=4, seed=911, lava_fissures=False)
    draw_iso_box(s1, CX - 4, CY + 2, 15, 8, 12, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 91)
    draw_water_shadow_and_foam(s1, CX + 10, CY + 8, 13, 4)
    add_biome_bottom_underglow(s1, "coast", strength=0.30)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s2, "coast", CX - 6, CY + 7, rx=26, ry=13, thickness=4, seed=912, lava_fissures=False)
    draw_iso_box(s2, CX - 6, CY + 2, 18, 9, 16, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 92)
    draw_iso_box(s2, CX - 6, CY - 14, 10, 5, 9, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 93)
    draw_gable_roof(s2, CX - 6, CY - 23, 12, 6, 6, PAL["cloth_h"], PAL["cloth_m"], PAL["gold_h"])
    draw_waterwheel(s2, CX + 14, CY - 1, 9)
    add_biome_bottom_underglow(s2, "coast", strength=0.30)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "coast", CX - 10, CY + 9, rx=34, ry=16, thickness=5, seed=913, lava_fissures=False)
    draw_iso_box(s3, CX - 10, CY + 4, 24, 12, 20, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 94)
    draw_iso_box(s3, CX - 10, CY - 16, 15, 8, 13, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 95)
    draw_gable_roof(s3, CX - 10, CY - 29, 17, 9, 8, PAL["water_l"], PAL["water_d"], PAL["water_p"])
    draw_waterwheel(s3, CX + 16, CY, 12)
    for dy in range(18):
        put(s3, CX + 12, CY - 20 + dy, PAL["water_p"] if dy % 2 == 0 else PAL["water_h"])
        put(s3, CX + 13, CY - 20 + dy, PAL["water_h"])
    add_biome_bottom_underglow(s3, "coast", strength=0.32)

    def _build_watermill_s4(frame_idx: int) -> Image.Image:
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        # 自然海蚀礁石护岸裙边替代生硬暗影方底，让方形石基有机扎根于海岸礁崖！
        draw_biome_foundation_skirt(im, "coast", CX - 13, CY + 11, rx=41, ry=19, thickness=5, seed=914, lava_fissures=False)
        draw_iso_box(im, CX - 14, CY + 6, 30, 15, 24, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 96)
        draw_iso_box(im, CX - 16, CY - 18, 18, 9, 15, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 97)
        draw_gable_roof(im, CX - 16, CY - 33, 21, 11, 9, PAL["water_l"], PAL["water_d"], PAL["water_p"])
        draw_iso_box(im, CX - 24, CY - 36, 9, 5, 11, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 98)
        draw_gable_roof(im, CX - 24, CY - 47, 11, 6, 6, PAL["cloth_h"], PAL["cloth_m"], PAL["gold_h"])
        draw_waterwheel(im, CX + 14, CY - 8, 12, angle_offset=frame_idx * 7.5)
        draw_waterwheel(im, CX + 28, CY + 4, 13, angle_offset=frame_idx * 7.5 + 3.5)
        for dy in range(24):
            put(im, CX + 10, CY - 26 + dy, PAL["water_p"] if (dy + frame_idx) % 2 == 0 else PAL["water_h"])
            put(im, CX + 11, CY - 26 + dy, PAL["water_h"])
        for dy in range(18):
            put(im, CX + 24, CY - 10 + dy, PAL["water_p"] if (dy + frame_idx) % 2 == 0 else PAL["water_h"])
        draw_brazier(im, CX - 42, CY + 12, lit=True)
        # 临海侧激起白色潮汐拍岸浪花
        for sx in range(-6, 34, 4):
            put(im, CX + sx, CY + 18 - sx // 5, PAL["snow"] if (sx + frame_idx) % 2 == 0 else PAL["water_p"])
        add_biome_bottom_underglow(im, "coast", strength=0.32)
        return im

    wm_frames = [_build_watermill_s4(i) for i in range(4)]
    s4 = wm_frames[0]

    base = "/assets/landmarks/coast/cliffside-tidal-watermill"
    return save_landmark(
        pub / "coast/cliffside-tidal-watermill",
        [s1, s2, s3, s4],
        {
            "id": "cliffside-tidal-watermill",
            "name": "海崖潮汐水车磨坊",
            "subtitle": "海崖石基 → 临海木水轮 → 崖壁磨坊屋 → 双轮潮汐引水磨坊",
            "theme": "coast",
            "medium": "coast",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.34,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "海崖石基", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "临海木水轮", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "崖壁磨坊屋", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "waterfall_spray", "dx": 12, "dy": -18, "height": 18, "width": 3}]},
                {
                    "stage": 4,
                    "label": "双轮潮汐磨坊",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "frames": [f"{base}/stage_4_f{i}.png" for i in range(4)],
                    "fps": 5,
                    "glows": [{"dx": -24, "dy": -40, "color": "#fff0a0"}, {"dx": -16, "dy": -24, "color": "#ffe28a"}],
                    "animFx": [
                        {"type": "waterfall_spray", "dx": 10, "dy": -24, "height": 22, "width": 3},
                        {"type": "waterfall_spray", "dx": 24, "dy": -8, "height": 16, "width": 3},
                        {"type": "chimney_smoke", "dx": -24, "dy": -52, "seed": 31},
                    ],
                },
            ],
        },
        extra_frames={f"stage_4_f{i}.png": wm_frames[i] for i in range(4)},
    )


# =============================================================================
# 6. 搁浅巨鲸珊瑚肋骨湾（彻底删除假水池！巨鲸头骨搁浅在真实沙滩，3D 脊柱与肋骨拱廊直接探入真实大海！）
# =============================================================================
def craft_whale_fall_rib_cove(pub: Path) -> dict:
    """滨海 10：搁浅巨鲸珊瑚肋骨湾：半露鲸骨 → 搁浅鲸首 → 巨鲸肋骨拱廊 → 荧光珊瑚鲸落圣湾"""
    W, H = 184, 140
    CX, CY = 92, 90

    BONE_XD = (132, 120, 102, 255)
    BONE_D = (168, 156, 136, 255)
    BONE_M = (206, 196, 174, 255)
    BONE_L = (238, 232, 214, 255)
    BONE_H = (252, 250, 242, 255)
    BONE5 = (BONE_XD, BONE_D, BONE_M, BONE_L, BONE_H)
    SAND_SHAD = (132, 114, 82, 255)

    def draw_rib_arch(img: Image.Image, bx: int, by: int, span_x: int, h: int, in_water: bool = True) -> None:
        # 肋骨两脚接地影或水花
        if in_water:
            draw_water_shadow_and_foam(img, bx - span_x, by, 4, 2)
            draw_water_shadow_and_foam(img, bx + span_x, by, 4, 2)
        else:
            draw_ground_shadow(img, bx - span_x, by + 1, 4, 2, SAND_SHAD)
            draw_ground_shadow(img, bx + span_x, by + 1, 4, 2, SAND_SHAD)
        pts = []
        for i in range(7):
            u = i / 6.0
            px = bx + (u - 0.5) * span_x * 2.0
            py = by - math.sin(u * math.pi) * h
            r = 2.4 - abs(u - 0.5) * 1.4
            pts.append((px, py, r))
        draw_3d_tapered_tube(img, pts, BONE5)

    def draw_whale_skull(img: Image.Image, sx: int, sy: int, scale: float) -> None:
        draw_ground_shadow(img, sx + 2, sy + 5, 14 * scale, 6 * scale, SAND_SHAD)
        draw_3d_tapered_tube(
            img,
            [(sx - 12 * scale, sy + 3 * scale, 4.5 * scale), (sx, sy, 8.2 * scale), (sx + 10 * scale, sy - 2 * scale, 6.2 * scale)],
            BONE5,
        )
        _ellipse(img, sx - int(round(2 * scale)), sy, max(2, int(round(2.5 * scale))), max(1.5, int(round(2 * scale))), lambda x, y, nx, ny: PAL["water_d"])

    # S1：真实沙滩与浅海交界处半露两根巨鲸肋骨
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_rib_arch(s1, CX - 6, CY + 4, 10, 12, in_water=True)
    draw_rib_arch(s1, CX + 8, CY, 8, 9, in_water=False)

    # S2：半埋巨鲸头骨（真实沙滩侧）+ 三道肋骨伸入真实海面
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_whale_skull(s2, CX - 28, CY + 4, 0.95)
    for ox, oy, sx, sh, iw in ((21, -8, 9, 11, False), (9, -3, 11, 14, False), (-4, 2, 12, 16, True)):
        draw_rib_arch(s2, CX + ox, CY + oy, sx, sh, in_water=iw)

    # S3：鲸颅与前段肋骨露出，脊尾仍埋在沙岸下。
    voxel_dir = Path(__file__).resolve().parent / "assets" / "voxel_subjects"
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s3, "coast", CX - 8, CY + 5, 46, 18, 3, 440)
    draw_ground_shadow(s3, CX - 19, CY + 10, 30, 7, SAND_SHAD)
    for dx, dy in ((-38, 14), (-4, 15), (23, 11)):
        draw_water_shadow_and_foam(s3, CX + dx, CY + dy, 8, 3)
    fossil = process_voxel_subject(voxel_dir / "whale-fall-rib-cove_s3.png", "coast", target_h=47, max_w=89, pixel_step=1)
    seat_voxel_subject(s3, fossil, (CX - 3 - fossil.width // 2, CY + 11 - fossil.height), wet_edge=True)
    add_biome_bottom_underglow(s3, "coast", strength=0.24)

    # S4：整段珊瑚鲸骨自沙岸延伸至真实潮水。
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_biome_foundation_skirt(s4, "coast", CX - 8, CY + 5, 60, 22, 4, 440)
    draw_ground_shadow(s4, CX - 18, CY + 13, 36, 9, SAND_SHAD)
    for dx, dy in ((-49, 18), (-17, 19), (20, 11), (45, 6)):
        draw_water_shadow_and_foam(s4, CX + dx, CY + dy, 9, 3)
    fossil = process_voxel_subject(voxel_dir / "whale-fall-rib-cove_s4.png", "coast", target_h=65, max_w=119, pixel_step=1)
    seat_voxel_subject(s4, fossil, (CX + 7 - fossil.width // 2, CY + 15 - fossil.height), wet_edge=True)
    for dx, dy in ((-35, 15), (-11, 13), (24, 10)):
        draw_line(s4, CX + dx, CY + dy, CX + dx + 4, CY + dy + 1, PAL["water_h"])
    add_biome_bottom_underglow(s4, "coast", strength=0.27)

    base = "/assets/landmarks/coast/whale-fall-rib-cove"
    return save_landmark(
        pub / "coast/whale-fall-rib-cove",
        [s1, s2, s3, s4],
        {
            "id": "whale-fall-rib-cove",
            "name": "搁浅巨鲸珊瑚肋骨湾",
            "subtitle": "半露鲸骨 → 搁浅鲸首 → 巨鲸肋骨拱廊 → 荧光珊瑚鲸落圣湾",
            "theme": "coast",
            "medium": "coast",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "半露鲸骨", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "搁浅鲸首", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "肋骨拱廊", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "swimming_fish", "dx": -14, "dy": 14, "rx": 32, "ry": 11, "count": 6, "color": "#a8ecff"}]},
                {
                    "stage": 4,
                    "label": "珊瑚鲸落圣湾",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -6, "dy": 8, "color": "#a8f4ff"}, {"dx": -18, "dy": 16, "color": "#f6b8d8"}, {"dx": 16, "dy": 4, "color": "#ffe28a"}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": -14, "dy": 16, "rx": 42, "ry": 14, "count": 9, "color": "#ffd88a"},
                        {"type": "fireflies", "dx": 0, "dy": -10, "rx": 48, "ry": 20, "count": 11, "color": "#c6f6ff"},
                    ],
                },
            ],
        },
    )


def build_pack_coast(pub: Path) -> list[dict]:
    return [
        craft_hermit_crab_shell_town(pub),
        craft_sea_turtle_lagoon(pub),
        craft_coastal_salt_pan_windmill(pub),
        craft_tropical_tiki_beach_bar(pub),
        craft_cliffside_tidal_watermill(pub),
        craft_whale_fall_rib_cove(pub),
    ]
