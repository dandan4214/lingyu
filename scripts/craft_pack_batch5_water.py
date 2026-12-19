"""
灵屿 · 第五批精选扩充（Part B：纯水域 Water × 6 套高精雕海洋奇观）
严格遵循纯水域铁律：零陆地房屋、零陆生树木、零风车！全部为深海/珊瑚/礁石/海洋奇观！
1. 深海热泉黑烟囱（hydrothermal-black-smoker）
2. 鹦鹉螺海底实验穹顶（nautilus-subsea-dome）
3. 大漩涡深渊（abyssal-maelstrom-vortex）
4. 海马海草床（seahorse-seagrass-meadow）
5. 塞壬竖琴礁（siren-harp-reef）
6. 海葵小丑鱼城（anemone-clownfish-city）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    PAL,
    draw_3d_tapered_tube,
    draw_dome,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_sparkle,
    draw_thick_seg,
    draw_water_shadow_and_foam,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

SEA_SHAD = (38, 100, 130, 255)
SEA_SHAD_OUT = (52, 122, 152, 255)

BRASS_TOP = ((246, 206, 98, 255), (218, 164, 52, 255))
BRASS_L = ((216, 162, 54, 255), (174, 120, 34, 255))
BRASS_R = ((156, 102, 28, 255), (114, 70, 20, 255))
BRASS_5 = ((108, 66, 20, 255), (156, 104, 32, 255), (206, 152, 48, 255), (242, 198, 86, 255), (255, 240, 174, 255))

REEF_H = (162, 178, 186, 255)
REEF_L = (122, 142, 154, 255)
REEF_M = (86, 108, 122, 255)
REEF_D = (56, 76, 92, 255)


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _draw_sea_rock_base(img: Image.Image, cx: int, cy: int, rx: int, ry: int, h: int, seed: int = 1) -> None:
    """深海玄武礁石丘基座（带柔和海床投影）"""
    draw_ground_shadow(img, cx + 2, cy + 3, rx * 0.96, ry * 0.9, SEA_SHAD, SEA_SHAD_OUT)
    for dy in range(-h, ry + 1):
        for dx in range(-rx, rx + 1):
            d = math.hypot(dx / max(1, rx), dy / max(1, h if dy <= 0 else ry))
            if d + (hash2(dx // 2, dy // 2, seed) - 0.5) * 0.16 > 1.0:
                continue
            light = (-dx / max(1, rx)) * 0.45 + (-dy / max(1, h)) * 0.55 + (hash2(dx, dy, seed + 5) - 0.5) * 0.18
            c = REEF_H if light > 0.42 else (REEF_L if light > 0.1 else (REEF_M if light > -0.25 else REEF_D))
            put(img, cx + dx, cy + dy, c)


# =============================================================================
# 1. WATER: 深海热泉黑烟囱
# =============================================================================
def craft_hydrothermal_black_smoker(pub: Path) -> dict:
    """纯水域：深海热泉黑烟囱：海底裂缝 → 矿物烟囱 → 红管虫丛 → 深海热泉生态群"""
    W, H = 166, 140
    CX, CY = 83, 96

    VENT_XD = (34, 30, 40, 255)
    VENT_D = (54, 48, 62, 255)
    VENT_M = (82, 74, 92, 255)
    VENT_L = (116, 106, 126, 255)
    PLUME_D = (44, 46, 58, 225)
    PLUME_M = (68, 72, 86, 210)
    PLUME_L = (98, 106, 122, 190)

    def draw_fissure(img: Image.Image, cx: int, cy: int, rx: int, ry: int) -> None:
        _ellipse(
            img,
            cx,
            cy,
            rx,
            ry,
            lambda x, y, nx, ny: VENT_D if (nx * nx + ny * ny) > 0.45 else VENT_XD,
        )
        # 炽橙琥珀色海底热泉裂缝微光
        draw_line(img, cx - rx // 2, cy - 1, cx + rx // 2, cy + 2, PAL["lava_l"])
        draw_line(img, cx - rx // 3, cy, cx + rx // 3, cy + 1, PAL["gold_h"])

    def draw_chimney_cone(img: Image.Image, tx: int, by: int, r_bot: int, r_top: int, h: int, smoke_h: int = 0) -> None:
        """层叠硫化物深海黑烟囱锥塔 + 连续向上翻涌的黑色矿物烟柱（绝对零纵向断层！）"""
        for dz in range(h):
            t = dz / max(1, h - 1)
            r = max(2, int(round(r_bot * (1.0 - t) + r_top * t + math.sin(dz * 0.9) * 1.1)))
            for dx in range(-r, r + 1):
                light = -dx / max(1, r)
                c = VENT_L if light > 0.42 else (VENT_M if light > 0.0 else (VENT_D if light > -0.45 else VENT_XD))
                put(img, tx + dx, by - dz, c)
        # 烟囱顶口微弱琥珀热流光
        top_y = by - h
        for dx in range(-r_top + 1, r_top):
            put(img, tx + dx, top_y, PAL["lava_l"] if abs(dx) <= 1 else PAL["lava_d"])
        # 连续翻涌的深灰黑矿物烟柱（从顶口紧连向上，无断开！）
        if smoke_h > 0:
            for dy in range(1, smoke_h + 1):
                t = dy / max(1, smoke_h)
                sway = int(round(math.sin(dy * 0.35 + tx) * (1.8 + t * 2.5)))
                pr = max(2, int(round(r_top + t * 6.5)))
                _ellipse(
                    img,
                    tx + sway,
                    top_y - dy,
                    pr,
                    max(2, pr * 0.55),
                    lambda x, y, nx, ny: PLUME_L if nx < -0.2 else (PLUME_M if ny < 0.2 else PLUME_D),
                )

    def draw_tube_worm(img: Image.Image, wx: int, wy: int, h: int, tilt: int = 0) -> None:
        """深海巨型红羽管虫（苍白几丁质管鞘 + 鲜红羽毛鳃冠！）"""
        draw_thick_seg(img, wx, wy, wx + tilt, wy - h, 1.3, 1.1, (PAL["ivory_d"], PAL["ivory_m"], PAL["ivory_h"], PAL["snow"]))
        # 鲜红羽鳃冠
        tx, ty = wx + tilt, wy - h
        _ellipse(img, tx, ty - 2, 2.8, 2.2, lambda x, y, nx, ny: PAL["cloth_h"] if ny < 0 else PAL["cloth_m"])
        put(img, tx, ty - 3, PAL["sakura_h"])

    def draw_yeti_crab(img: Image.Image, cx: int, cy: int) -> None:
        """深海苍白雪人蟹（毛茸茸象牙白蟹壳 + 长螯）"""
        _ellipse(img, cx, cy, 3.2, 2.0, lambda x, y, nx, ny: PAL["snow"] if ny < 0 else PAL["ivory_h"])
        draw_line(img, cx - 3, cy, cx - 6, cy + 2, PAL["ivory_h"])
        draw_line(img, cx + 3, cy, cx + 6, cy + 2, PAL["ivory_h"])
        put(img, cx - 2, cy - 1, PAL["obs_d"])
        put(img, cx + 2, cy - 1, PAL["obs_d"])

    # S1: 海底裂缝（火山海床裂缝 + 暖橙矿物微光）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fissure(s1, CX, CY + 6, 26, 12)
    draw_chimney_cone(s1, CX - 6, CY + 4, 6, 3, 9, smoke_h=0)

    # S2: 矿物烟囱（成簇硫化物黑烟囱喷出深色矿物烟柱）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fissure(s2, CX, CY + 8, 34, 15)
    draw_chimney_cone(s2, CX - 14, CY + 6, 8, 4, 20, smoke_h=12)
    draw_chimney_cone(s2, CX + 10, CY + 8, 7, 3, 16, smoke_h=10)
    draw_chimney_cone(s2, CX - 2, CY + 4, 10, 5, 28, smoke_h=16)

    # S3: 红管虫丛（高耸热泉烟囱 + 簇生鲜红巨型管虫群与苍白海底岩块）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fissure(s3, CX, CY + 10, 44, 18)
    draw_chimney_cone(s3, CX - 22, CY + 6, 9, 4, 26, smoke_h=14)
    draw_chimney_cone(s3, CX + 20, CY + 8, 8, 4, 22, smoke_h=12)
    draw_chimney_cone(s3, CX, CY + 4, 12, 5, 36, smoke_h=18)
    for wx, wy, wh, wt in ((-32, 12, 11, -3), (-26, 15, 13, -1), (-16, 16, 10, 2), (24, 16, 12, 3), (32, 12, 10, 4)):
        draw_tube_worm(s3, CX + wx, CY + wy, wh, wt)

    # S4: 深海热泉生态群（层叠擎天黑烟囱群 + 连续矿物黑烟柱 + 茂密鲜红管虫花园 + 雪人蟹 + 炽烈热泉裂口！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_fissure(s4, CX, CY + 12, 56, 22)
    # 苍白深海矿石块
    for rx, ry in ((-46, 12), (44, 14), (-14, 22), (18, 22)):
        _ellipse(s4, CX + rx, CY + ry, 6, 3.5, lambda x, y, nx, ny: PAL["ivory_h"] if ny < 0 else PAL["stone_m"])
    # 五座高低错落硫化物大烟囱 + 连续翻涌黑烟柱
    draw_chimney_cone(s4, CX - 32, CY + 6, 10, 4, 30, smoke_h=16)
    draw_chimney_cone(s4, CX + 32, CY + 8, 10, 4, 28, smoke_h=15)
    draw_chimney_cone(s4, CX - 14, CY + 2, 12, 5, 42, smoke_h=22)
    draw_chimney_cone(s4, CX + 14, CY + 4, 11, 5, 38, smoke_h=20)
    draw_chimney_cone(s4, CX, CY + 4, 15, 6, 50, smoke_h=26)
    # 茂密鲜红羽冠巨型管虫花园
    worm_specs = [
        (-44, 14, 12, -4), (-38, 18, 15, -2), (-30, 20, 13, 1), (-20, 20, 14, -1),
        (16, 20, 13, 2), (26, 20, 15, 3), (36, 18, 14, 4), (44, 14, 11, 5),
    ]
    for wx, wy, wh, wt in worm_specs:
        draw_tube_worm(s4, CX + wx, CY + wy, wh, wt)
    # 3 只苍白雪人蟹爬行在热泉岩边
    draw_yeti_crab(s4, CX - 8, CY + 20)
    draw_yeti_crab(s4, CX + 8, CY + 22)
    draw_yeti_crab(s4, CX - 36, CY + 24)

    base = "/assets/landmarks/water/hydrothermal-black-smoker"
    return save_landmark(
        pub / "water/hydrothermal-black-smoker",
        [s1, s2, s3, s4],
        {
            "id": "hydrothermal-black-smoker",
            "name": "深海热泉黑烟囱",
            "subtitle": "海底裂缝 → 矿物烟囱 → 红管虫丛 → 深海热泉生态群",
            "theme": "water",
            "medium": "water",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "海底裂缝", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 0, "dy": 6, "color": "#ff9838"}]},
                {"stage": 2, "label": "矿物烟囱", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": -2, "dy": -24, "color": "#ff8828"}]},
                {"stage": 3, "label": "红管虫丛", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 0, "dy": -32, "color": "#ff8828"}]},
                {
                    "stage": 4,
                    "label": "深海热泉生态群",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 0, "dy": -46, "color": "#ff9838"},
                        {"dx": -14, "dy": -40, "color": "#ff7824"},
                        {"dx": 14, "dy": -34, "color": "#ff7824"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 0, "dy": -68, "seed": 601},
                        {"type": "lava_bubbles", "dx": 0, "dy": 8, "rx": 46, "ry": 16, "count": 10},
                        {"type": "swimming_fish", "dx": 0, "dy": -16, "rx": 52, "ry": 22, "count": 5, "color": "#fff2d0"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 2. WATER: 鹦鹉螺海底实验穹顶
# =============================================================================
def craft_nautilus_subsea_dome(pub: Path) -> dict:
    """纯水域：鹦鹉螺海底实验穹顶：深海锚桩 → 透明观测穹顶 → 连通管廊 → 潜艇停靠基地"""
    W, H = 170, 138
    CX, CY = 85, 94

    GLASS_4 = ((52, 138, 174, 232), (94, 198, 228, 228), (156, 234, 248, 228), (232, 252, 255, 246))
    STEEL_D = (56, 70, 84, 255)
    STEEL_M = (88, 106, 124, 255)
    STEEL_L = (128, 148, 166, 255)

    def draw_anchor_pylon(img: Image.Image, px: int, py: int, h: int = 12) -> None:
        draw_iso_box(img, px, py, 5, 3, h, BRASS_TOP, BRASS_L, BRASS_R, PAL["obs_d"], px + h)
        put(img, px, py - h - 1, PAL["tech_h"])
        put(img, px, py - h - 2, PAL["snow"])

    def draw_subsea_dome(img: Image.Image, dx: int, dy: int, r: int, h: int) -> None:
        """
        真正 3D 圆柱形黄铜耐压环底座 + 深度嵌入 3~4px 的测地线观测穹顶：
        底座与玻璃穹顶呈同心椭圆咬合，并用前侧黄铜压环包覆穹顶底缘，彻底零缝隙、零错位！
        """
        rx_ring = r + 3
        ry_ring = max(4, int(round(rx_ring * 0.50)))
        ring_h = max(7, min(10, r // 2 + 2))
        top_y = dy - ring_h + 5

        draw_ground_shadow(img, dx + 2, dy + 7, rx_ring + 3, ry_ring + 2, SEA_SHAD, SEA_SHAD_OUT)

        # 1. 圆柱形黄铜/深海精钢耐压环基座（侧面柱壁 + 铆钉）
        for dz in range(ring_h):
            cy_row = dy + 5 - dz
            for ox in range(-rx_ring, rx_ring + 1):
                u = ox / max(1, rx_ring)
                if abs(u) > 1.0:
                    continue
                arc_y = int(round(math.sqrt(max(0.0, 1.0 - u * u)) * ry_ring))
                # 顶部两层黄铜压环 + 中部深海钢壁 + 底部黄铜地脚环
                if dz >= ring_h - 2 or dz <= 1:
                    c = BRASS_5[4] if u < -0.35 else (BRASS_5[3] if u < 0.05 else (BRASS_5[2] if u < 0.45 else BRASS_5[1]))
                else:
                    rivet = (dz == ring_h // 2) and (abs(ox) % 5 == 2)
                    if rivet:
                        c = BRASS_5[3] if u < 0.2 else BRASS_5[1]
                    else:
                        c = STEEL_L if u < -0.25 else (STEEL_M if u < 0.3 else STEEL_D)
                put(img, dx + ox, cy_row + arc_y, c)

        # 2. 耐压环顶面暗腔（穹顶嵌入的凹槽底座）
        _ellipse(
            img,
            dx,
            top_y,
            rx_ring,
            ry_ring,
            lambda x, y, nx, ny: BRASS_5[3] if (nx * nx + ny * ny) > 0.72 else STEEL_D,
        )

        # 3. 内部暖金实验控制台剪影（稳稳立在基座内部）
        draw_iso_box(
            img,
            dx,
            top_y + 1,
            max(4, r // 2),
            max(2, r // 4),
            max(5, h // 2),
            (PAL["gold_h"], PAL["gold_l"]),
            BRASS_L,
            BRASS_R,
            PAL["obs_d"],
            dx + 3,
        )

        # 4. 碧蓝半透测地线耐压观测穹顶（基线向下深深嵌入金属基座 3px！）
        dome_by = top_y + 2
        draw_dome(img, dx, dome_by, r, h, GLASS_4, rim=None, finial=PAL["tech_h"])

        # 黄铜经纬耐压肋骨（从顶部汇聚并插入基座压环）
        for rib_x in (-r // 2, 0, r // 2):
            for dz in range(0, h - 1):
                u = dz / max(1, h)
                px = dx + int(round(rib_x * math.sqrt(max(0.0, 1.0 - u * u))))
                put(img, px, dome_by - dz, PAL["gold_m"] if rib_x >= 0 else PAL["gold_h"])

        # 内部暖黄实验仪发光点
        put(img, dx - 3, dome_by - 6, PAL["gold_h"])
        put(img, dx + 3, dome_by - 5, PAL["tech_h"])
        put(img, dx, dome_by - 9, PAL["snow"])

        # 5. 前侧黄铜咬合压环盖在玻璃穹顶底缘之上（物理卡紧，绝对零裂缝！）
        for ox in range(-rx_ring, rx_ring + 1):
            u = ox / max(1, rx_ring)
            if abs(u) > 1.0:
                continue
            arc_y = int(round(math.sqrt(max(0.0, 1.0 - u * u)) * ry_ring))
            c_top = BRASS_5[4] if u < -0.3 else (BRASS_5[3] if u < 0.2 else BRASS_5[2])
            c_bot = BRASS_5[2] if u < 0.1 else BRASS_5[1]
            put(img, dx + ox, top_y + arc_y - 1, c_top)
            put(img, dx + ox, top_y + arc_y, c_bot)

    def draw_glass_tunnel(img: Image.Image, x0: int, y0: int, x1: int, y1: int) -> None:
        """
        水下发光透明连接管廊（两端深深插入两侧穹顶舱壁，并配重型黄铜气闸法兰环！）
        """
        # 管廊底影
        draw_ground_shadow(img, (x0 + x1) * 0.5, (y0 + y1) * 0.5 + 6, max(6.0, abs(x1 - x0) * 0.45), 4.0, SEA_SHAD, SEA_SHAD_OUT)
        # 玻璃管廊主体 + 均匀黄铜耐压加固环
        draw_3d_tapered_tube(
            img,
            [(x0, y0, 4.6), (x1, y1, 4.6)],
            (PAL["water_d"], PAL["water_m"], PAL["water_l"], PAL["tech_m"], PAL["tech_h"]),
            ring_freq=5.0,
        )
        # 中段及两处舱壁对接黄铜法兰环
        for u_ring in (0.28, 0.50, 0.72):
            rx_p = x0 + (x1 - x0) * u_ring
            ry_p = y0 + (y1 - y0) * u_ring
            _ellipse(
                img,
                rx_p,
                ry_p,
                2.6,
                5.2,
                lambda x, y, nx, ny: BRASS_5[4] if ny < -0.3 else (BRASS_5[3] if ny < 0.2 else BRASS_5[1]),
            )

    def draw_mini_sub(img: Image.Image, sx: int, sy: int) -> None:
        """凡尔纳鹦鹉螺风黄铜青绿迷你潜水艇（圆舷窗 + 螺旋桨尾翼 + 探照灯！）"""
        draw_ground_shadow(img, sx + 1, sy + 7, 15, 5, SEA_SHAD, SEA_SHAD_OUT)
        _ellipse(
            img,
            sx,
            sy,
            15,
            6.5,
            lambda x, y, nx, ny: BRASS_5[4] if ny < -0.35 else (BRASS_5[3] if ny < 0.05 else (BRASS_5[2] if ny < 0.45 else BRASS_5[1])),
        )
        draw_iso_box(img, sx - 2, sy - 5, 4, 2, 5, BRASS_TOP, BRASS_L, BRASS_R, PAL["obs_d"], 77)
        draw_line(img, sx - 2, sy - 10, sx - 2, sy - 14, PAL["gold_h"])
        for wx in (-6, 0, 6):
            _ellipse(img, sx + wx, sy, 2.0, 2.0, lambda x, y, nx, ny: PAL["snow"] if (nx < 0 and ny < 0) else PAL["tech_h"])
        _ellipse(img, sx - 15, sy, 2.2, 2.2, lambda x, y, nx, ny: PAL["gold_h"])
        draw_line(img, sx + 15, sy - 4, sx + 18, sy + 4, PAL["gold_m"])
        draw_line(img, sx + 15, sy + 4, sx + 18, sy - 4, PAL["gold_h"])

    # S1: 深海锚桩（黄铜海底锚桩与荧光青深度信标）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s1, CX, CY + 6, 18, 9, 4, (PAL["stone_l"], PAL["stone_m"]), (PAL["stone_m"], PAL["stone_d"]), (PAL["stone_d"], PAL["obs_d"]), PAL["obs_d"], 21)
    for px, py in ((-14, 6), (14, 6), (0, -2)):
        draw_anchor_pylon(s1, CX + px, CY + py, h=12)

    # S2: 透明观测穹顶（单个发光碧蓝测地线观测穹顶，无缝咬合圆柱黄铜基座）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_anchor_pylon(s2, CX - 26, CY + 10, h=10)
    draw_anchor_pylon(s2, CX + 26, CY + 10, h=10)
    draw_subsea_dome(s2, CX, CY + 4, r=20, h=19)

    # S3: 连通管廊（主穹顶与副舱由发光玻璃管廊物理插接，两端深嵌舱壁 + 气闸法兰）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_subsea_dome(s3, CX - 16, CY + 2, r=22, h=21)
    # 管廊从主穹顶右侧内壁直插副穹顶中心
    draw_glass_tunnel(s3, CX - 2, CY + 2, CX + 34, CY + 10)
    draw_subsea_dome(s3, CX + 34, CY + 10, r=13, h=13)
    draw_anchor_pylon(s3, CX - 42, CY + 10, h=11)

    # S4: 潜艇停靠基地（后侧主穹顶 + 双管廊物理深插左右副舱 + 停靠黄铜迷你潜艇！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 1. 后侧高大主实验穹顶
    draw_subsea_dome(s4, CX - 4, CY - 10, r=25, h=24)
    # 2. 两条水下透明管廊（从主穹顶前左/前右内壁直插两座前侧副舱内部，绝无悬空断口！）
    draw_glass_tunnel(s4, CX - 16, CY - 4, CX - 44, CY + 10)
    draw_glass_tunnel(s4, CX + 10, CY - 4, CX + 40, CY + 10)
    # 3. 前左与前右副实验穹顶（自然包覆管廊末端）
    draw_subsea_dome(s4, CX - 44, CY + 10, r=13, h=13)
    draw_subsea_dome(s4, CX + 40, CY + 10, r=15, h=14)
    # 4. 前侧停靠的黄铜迷你潜艇与锚桩信标
    draw_mini_sub(s4, CX + 2, CY + 23)
    draw_anchor_pylon(s4, CX - 28, CY + 22, h=10)
    draw_anchor_pylon(s4, CX + 50, CY + 22, h=10)
    for bx, by in ((-18, -32), (-14, -26), (22, -20), (26, -14), (16, 14)):
        put(s4, CX + bx, CY + by, PAL["snow"])
        put(s4, CX + bx + 1, CY + by + 1, PAL["tech_h"])

    base = "/assets/landmarks/water/nautilus-subsea-dome"
    return save_landmark(
        pub / "water/nautilus-subsea-dome",
        [s1, s2, s3, s4],
        {
            "id": "nautilus-subsea-dome",
            "name": "鹦鹉螺海底实验穹顶",
            "subtitle": "深海锚桩 → 透明观测穹顶 → 连通管廊 → 潜艇停靠基地",
            "theme": "water",
            "medium": "water",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "深海锚桩", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 0, "dy": -14, "color": "#76ecff"}]},
                {"stage": 2, "label": "透明观测穹顶", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 0, "dy": -4, "color": "#ffe89a"}]},
                {"stage": 3, "label": "连通管廊", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -16, "dy": -6, "color": "#ffe89a"}, {"dx": 34, "dy": 4, "color": "#76ecff"}]},
                {
                    "stage": 4,
                    "label": "潜艇停靠基地",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -4, "dy": -20, "color": "#ffe89a"},
                        {"dx": -44, "dy": 4, "color": "#76ecff"},
                        {"dx": 40, "dy": 4, "color": "#76ecff"},
                        {"dx": -13, "dy": 23, "color": "#fff4b8"},
                    ],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": -14, "rx": 54, "ry": 24, "count": 6, "color": "#9cf4ff"},
                        {"type": "fireflies", "dx": 0, "dy": -10, "rx": 50, "ry": 22, "count": 12, "color": "#dcfdff"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. WATER: 大漩涡深渊
# =============================================================================
def craft_abyssal_maelstrom_vortex(pub: Path) -> dict:
    """纯水域：大漩涡深渊：水面涡纹 → 旋转涡流 → 漂木漩涡 → 无底深渊漩涡"""
    W, H = 176, 128
    CX, CY = 88, 74

    ABYSS_PIT = (7, 15, 34, 255)
    ABYSS_XD = (14, 30, 60, 255)
    ABYSS_D = (24, 58, 98, 255)
    ABYSS_M = (40, 104, 146, 255)
    ABYSS_L = (72, 162, 198, 255)
    TEAL_SWIRL = (104, 214, 232, 255)
    FOAM_H = (232, 248, 255, 255)

    def draw_vortex_funnel(img: Image.Image, cx: int, cy: int, rx: int, ry: int, depth: int, arms: int = 4, deep_abyss: bool = False, phase_rad: float = 0.0) -> None:
        """
        真正向下螺旋吞噬的深海大漩涡漏斗（支持原生多帧缓慢旋转）：
        外圈碧青浪脊 -> 层叠靛蓝/深海蓝旋涡壁 -> 中心深邃漆黑无底深渊漏斗喉部（绝无突兀白柱或白点！）
        """
        rings = max(6, depth)
        for k in range(rings):
            t = k / max(1, rings - 1)  # 0=外缘海面, 1=深渊最底喉部
            crx = max(4, int(round(rx * (1.0 - t * 0.84))))
            cry = max(2, int(round(ry * (1.0 - t * 0.84))))
            cy_k = cy + int(round((t ** 1.15) * depth))

            def ring_fn(x: int, y: int, nx: float, ny: float, t_val: float = t) -> RGBA:
                ang = math.atan2(ny, nx) - phase_rad
                swirl = math.sin(ang * arms + t_val * 11.5)
                if t_val > 0.80:
                    return ABYSS_PIT
                if t_val > 0.62:
                    return ABYSS_XD if swirl > -0.25 else ABYSS_PIT
                if swirl > 0.66 and t_val < 0.56:
                    return FOAM_H if t_val < 0.28 else TEAL_SWIRL
                if t_val < 0.22:
                    return ABYSS_L if swirl > -0.15 else ABYSS_M
                if t_val < 0.44:
                    return ABYSS_M if swirl > -0.2 else ABYSS_D
                return ABYSS_D if swirl > 0.0 else ABYSS_XD

            _ellipse(img, cx, cy_k, crx, cry, ring_fn)

        # 多条有力螺旋白浪/碧青泡沫涡臂，顺漏斗壁盘旋向下卷入深渊！
        for arm in range(arms):
            base_ang = arm * (2.0 * math.pi / arms) + phase_rad
            steps = 36 if deep_abyss else 28
            for s in range(steps):
                u = s / max(1, steps - 1)  # 0=内喉边缘, 1=外圈海面
                ang = base_ang + u * (3.1 if deep_abyss else 2.5)
                rrx = rx * (0.18 + u * 0.84)
                rry = ry * (0.18 + u * 0.84)
                px = int(round(cx + math.cos(ang) * rrx))
                py = int(round(cy + math.sin(ang) * rry + ((1.0 - u) ** 1.15) * depth * 0.82))
                if u < 0.22:
                    col = ABYSS_M if s % 2 == 0 else TEAL_SWIRL
                elif u < 0.55:
                    col = TEAL_SWIRL if s % 2 == 0 else FOAM_H
                else:
                    col = FOAM_H if s % 3 != 0 else PAL["water_h"]
                put(img, px, py, col)
                if u > 0.42:
                    put(img, px, py - 1, FOAM_H if u > 0.62 else TEAL_SWIRL)
                    if deep_abyss and u > 0.72:
                        put(img, px + 1, py - 1, FOAM_H)

        # 中心深邃漆黑无底深渊喉口（纯暗色递进下沉，彻底杜绝任何突兀白点/白柱！）
        pit_y = cy + depth
        pit_rx = max(4, int(round(rx * (0.20 if deep_abyss else 0.16))))
        pit_ry = max(2, int(round(ry * (0.20 if deep_abyss else 0.16))))
        _ellipse(img, cx, pit_y, pit_rx + 2, pit_ry + 1, lambda x, y, nx, ny: ABYSS_XD if (nx * nx + ny * ny) > 0.52 else ABYSS_PIT)
        if deep_abyss:
            # 仅在深渊喉壁外缘一圈极其克制的深青幽光螺旋线，中心保持漆黑无底！
            for deg in range(0, 360, 12):
                rad = math.radians(deg)
                if math.sin(rad * 3.0) > 0.25:
                    gx = int(round(cx + math.cos(rad) * (pit_rx + 3)))
                    gy = int(round(pit_y - 2 + math.sin(rad) * (pit_ry + 1.5)))
                    put(img, gx, gy, TEAL_SWIRL)

    def draw_flotsam_plank(img: Image.Image, px: int, py: int, dx: int, dy: int) -> None:
        draw_thick_seg(img, px, py, px + dx, py + dy, 1.8, 1.4, (PAL["wood_d"], PAL["wood_m"], PAL["wood_l"], PAL["wood_h"]))

    # S1: 水面涡纹（深蓝海面上的同心泡沫螺旋涟漪）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_vortex_funnel(s1, CX, CY + 2, 28, 13, depth=6, arms=3, deep_abyss=False)

    # S2: 旋转涡流（阶梯下陷的等距漩涡漏斗 + 卷起白浪环）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_vortex_funnel(s2, CX, CY + 2, 40, 18, depth=10, arms=4, deep_abyss=False)

    # S3: 漂木漩涡（巨型漩涡边缘卷入断木梁与沉船木桶）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_vortex_funnel(s3, CX, CY + 2, 52, 23, depth=14, arms=4, deep_abyss=False)
    draw_flotsam_plank(s3, CX - 38, CY + 2, 12, -5)
    draw_flotsam_plank(s3, CX + 24, CY + 12, 13, -4)
    _ellipse(s3, CX - 18, CY + 18, 4.2, 3.0, lambda x, y, nx, ny: PAL["wood_h"] if ny < 0 else PAL["wood_d"])

    # S4: 无底深渊漩涡（原生 4 帧舒缓旋涡旋转：6 条白浪螺旋臂 60° 周期丝滑循环，清晰可见漆黑深渊喉底，绝不晕眩！）
    def _build_vortex_s4(frame_idx: int) -> Image.Image:
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        phase_rad = math.radians(frame_idx * 15.0)
        draw_vortex_funnel(im, CX, CY - 2, 72, 32, depth=21, arms=6, deep_abyss=True, phase_rad=phase_rad)
        for start_deg, end_deg in ((148, 208), (-32, 28), (62, 118), (242, 298)):
            for deg in range(start_deg, end_deg + 1, 1):
                rad = math.radians(deg)
                u = (deg - start_deg) / max(1, end_deg - start_deg)
                crest_h = int(round(math.sin(u * math.pi) * (5.2 if (frame_idx % 2 == 0) else 4.6)))
                if crest_h <= 0:
                    continue
                px = int(round(CX + math.cos(rad) * 70))
                py = int(round(CY - 2 + math.sin(rad) * 31))
                tang_x = -math.sin(rad)
                for dz in range(crest_h + 1):
                    curl_x = int(round(tang_x * dz * 0.45))
                    col = FOAM_H if dz >= crest_h - 1 else (TEAL_SWIRL if dz >= crest_h - 2 else ABYSS_L)
                    put(im, px + curl_x, py - dz, col)
        draw_flotsam_plank(im, CX - 52, CY + 6, 15, -6)
        draw_flotsam_plank(im, CX + 36, CY + 14, 15, -5)
        draw_flotsam_plank(im, CX + 28, CY - 22, 13, 4)
        _ellipse(im, CX - 26, CY + 24, 4.8, 3.3, lambda x, y, nx, ny: PAL["wood_h"] if ny < 0 else PAL["wood_d"])
        _ellipse(im, CX + 50, CY - 4, 4.0, 2.8, lambda x, y, nx, ny: PAL["wood_l"] if ny < 0 else PAL["wood_d"])
        return im

    vortex_frames = [_build_vortex_s4(i) for i in range(4)]
    s4 = vortex_frames[0]

    base = "/assets/landmarks/water/abyssal-maelstrom-vortex"
    return save_landmark(
        pub / "water/abyssal-maelstrom-vortex",
        [s1, s2, s3, s4],
        {
            "id": "abyssal-maelstrom-vortex",
            "name": "大漩涡深渊",
            "subtitle": "水面涡纹 → 旋转涡流 → 漂木漩涡 → 无底深渊漩涡",
            "theme": "water",
            "medium": "water",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "水面涡纹", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "旋转涡流", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "漂木漩涡", "minRichness": 0.58, "src": f"{base}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "无底深渊漩涡",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "frames": [f"{base}/stage_4_f{i}.png" for i in range(4)],
                    "fps": 4,
                    "glows": [
                        {"dx": -14, "dy": 8, "color": "#48d4f0"},
                        {"dx": 16, "dy": 12, "color": "#76ecff"},
                    ],
                    "animFx": [
                        {"type": "fireflies", "dx": 0, "dy": 4, "rx": 58, "ry": 24, "count": 12, "color": "#aef4ff"},
                    ],
                },
            ],
        },
        extra_frames={f"stage_4_f{i}.png": vortex_frames[i] for i in range(4)},
    )


# =============================================================================
# 4. WATER: 海马海草床
# =============================================================================
def craft_seahorse_seagrass_meadow(pub: Path) -> dict:
    """纯水域：海马海草床：稀疏海草 → 茂密草甸 → 主角金海马 → 金琥珀大王海马海草床"""
    W, H = 176, 140
    CX, CY = 88, 96

    KELP_XD = (16, 72, 68, 255)
    KELP_D = (24, 96, 86, 255)
    KELP_M = (44, 142, 118, 255)
    KELP_L = (84, 188, 148, 255)
    KELP_H = (146, 226, 178, 255)

    SH_GOLD = ((156, 82, 16, 255), (214, 134, 28, 255), (248, 188, 62, 255), (255, 232, 138, 255), (255, 248, 206, 255))
    SH_CORAL = ((152, 46, 62, 255), (212, 82, 102, 255), (246, 134, 148, 255), (255, 192, 198, 255), (255, 232, 236, 255))
    SH_JADE = ((28, 104, 106, 255), (52, 158, 154, 255), (96, 212, 198, 255), (168, 244, 228, 255), (232, 255, 248, 255))
    FIN_GOLD = (255, 238, 170, 255)
    FIN_CORAL = (255, 206, 214, 255)
    FIN_JADE = (188, 252, 240, 255)

    def draw_eelgrass_blade(img: Image.Image, bx: int, by: int, h: int, sway_dir: float, width: float = 1.6) -> None:
        """优雅摇曳的翡翠青鳗草叶片"""
        pts = []
        steps = 6
        for i in range(steps + 1):
            u = i / steps
            px = bx + math.sin(u * math.pi * 1.15) * sway_dir * 6.5 + u * sway_dir * 3.2
            py = by - u * h
            r = max(0.7, width * (1.0 - u * 0.68))
            pts.append((px, py, r))
        draw_3d_tapered_tube(img, pts, (KELP_XD, KELP_D, KELP_M, KELP_L, KELP_H))

    def draw_seagrass_tuft(img: Image.Image, tx: int, ty: int, blades: int, max_h: int, seed: int = 1) -> None:
        """有机错落的自然海草丛（自带小鹅卵石根部与高矮不一、自然摇曳的叶片！）"""
        draw_ground_shadow(img, tx, ty + 2, 6 + blades, 3.2, SEA_SHAD, SEA_SHAD_OUT)
        for i in range(blades):
            u = (i / max(1, blades - 1)) * 2.0 - 1.0 if blades > 1 else 0.0
            ox = int(round(u * (3.2 + blades * 0.8)))
            oy = int(round((hash2(i, seed, 1) - 0.5) * 3.0))
            bh = int(round(max_h * (0.58 + 0.44 * hash2(i, seed, 2))))
            sway = u * 0.75 + (hash2(i, seed, 3) - 0.5) * 0.65
            draw_eelgrass_blade(img, tx + ox, ty + oy, bh, sway, width=1.45 + 0.45 * hash2(i, seed, 4))

    def draw_seahorse(
        img: Image.Image,
        hx: int,
        hy: int,
        scale: float,
        pal5: tuple[RGBA, RGBA, RGBA, RGBA, RGBA],
        fin_col: RGBA,
        facing: int = 1,
        hero: bool = False,
    ) -> None:
        """
        高辨识度像素海马（支持超大主角精雕版 hero=True）：
        - 紧卷螺旋状卷尾（真正盘绕感！）
        - 饱满带骨节环纹的优雅弧形躯干与鼓腹
        - 精致骨质头冠（Coronet）+ 灵动大眼 + 标志性前伸喇叭口管状海马吻
        - 扇形半透发光背鳍（带清晰鳍条！）与颊侧小胸鳍
        """
        s = scale
        f = facing

        # 1. 精致半透扇形背鳍（先画在脊背外侧，带发光鳍条）
        fin_h = max(4, int(round((8.5 if hero else 5.5) * s)))
        fin_w = max(3, int(round((6.0 if hero else 3.8) * s)))
        for dy in range(-fin_h // 2, fin_h // 2 + 1):
            u = abs(dy) / max(1.0, fin_h * 0.5)
            reach = int(round(fin_w * (1.0 - u * 0.45)))
            for k in range(1, reach + 1):
                px = int(round(hx - f * (2.5 * s + k)))
                py = int(round(hy + (1.0 * s) + dy))
                is_ray = (dy % 2 == 0) or (k == reach)
                put(img, px, py, pal5[4] if k == reach else (fin_col if is_ray else pal5[2]))

        # 2. 紧卷螺旋状卷尾 + 饱满骨节躯干 + 细长颈弯 + 昂首头部（连续 3D 管体 + 骨环！）
        pts = [
            (hx + f * 0.5 * s, hy + 13.5 * s, 1.0 * s),    # 卷尾内卷尖端
            (hx - f * 2.8 * s, hy + 14.2 * s, 1.3 * s),    # 卷尾左环
            (hx - f * 2.4 * s, hy + 17.2 * s, 1.6 * s),    # 卷尾底环
            (hx + f * 1.8 * s, hy + 16.5 * s, 1.9 * s),    # 卷尾右环
            (hx + f * 2.2 * s, hy + 11.2 * s, 2.4 * s),    # 下身收腰
            (hx + f * 3.8 * s, hy + 3.2 * s, 4.3 * s),     # 饱满鼓腹
            (hx + f * 1.2 * s, hy - 3.5 * s, 3.2 * s),     # 胸背
            (hx - f * 1.2 * s, hy - 8.5 * s, 2.3 * s),     # 优雅颈弯
            (hx + f * 1.6 * s, hy - 12.8 * s, 3.4 * s),    # 昂首头部
        ]
        draw_3d_tapered_tube(img, pts, pal5, ring_freq=9.5 if hero else 6.0)

        # 3. 骨质海马头冠（Coronet，主角标志性皇冠棘刺！）
        crown_x = int(round(hx + f * 0.2 * s))
        crown_y = int(round(hy - 15.5 * s))
        for ci, (cdx, cdy) in enumerate(((-2, -2), (0, -3), (2, -2))):
            tx_c = crown_x + int(round(f * cdx * s * 0.65))
            ty_c = crown_y + int(round(cdy * s * 0.65))
            draw_line(img, crown_x, crown_y + 1, tx_c, ty_c, pal5[4] if ci == 1 else pal5[3])
            if hero:
                put(img, tx_c, ty_c, PAL["snow"])

        # 4. 标志性长管状海马吻（微带喇叭口吻尖）
        sn_x0, sn_y0 = hx + f * 3.6 * s, hy - 12.2 * s
        sn_x1, sn_y1 = hx + f * 10.5 * s, hy - 10.2 * s
        draw_thick_seg(img, sn_x0, sn_y0, sn_x1, sn_y1, 1.7 * s, 0.95 * s, (pal5[1], pal5[2], pal5[3], pal5[4]))
        put(img, int(round(sn_x1)), int(round(sn_y1 - 1)), pal5[4])
        put(img, int(round(sn_x1)), int(round(sn_y1 + 1)), pal5[2])

        # 5. 主角鼓腹高光骨节纹 + 颊侧小胸鳍
        if hero:
            for ri in range(4):
                ry_r = int(round(hy - 1.5 * s + ri * 2.8 * s))
                rx_r = int(round(hx + f * (2.5 + (1 - abs(ri - 1.5) * 0.35)) * s))
                draw_line(img, rx_r - f * 2, ry_r, rx_r + f * 3, ry_r + 1, pal5[4])
            # 颊后小胸鳍
            px_f = int(round(hx - f * 0.8 * s))
            py_f = int(round(hy - 9.8 * s))
            draw_line(img, px_f, py_f, px_f - f * 3, py_f - 2, fin_col)
            draw_line(img, px_f, py_f + 1, px_f - f * 3, py_f + 1, pal5[3])

        # 6. 灵动明亮大眼睛（暗瞳 + 暖金眼圈 + 纯白高光）
        ex = int(round(hx + f * 2.4 * s))
        ey = int(round(hy - 13.0 * s))
        if hero:
            _ellipse(img, ex, ey, 1.9, 1.9, lambda x, y, nx, ny: PAL["obs_d"] if (nx * nx + ny * ny) < 0.45 else pal5[4])
            put(img, ex - f, ey - 1, PAL["snow"])
        else:
            put(img, ex, ey, PAL["obs_d"])
            put(img, ex, ey - 1, PAL["snow"])

    # S1: 稀疏海草（沙质海床抽芽的错落翡翠鳗草丛）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_seagrass_tuft(s1, CX - 12, CY + 8, blades=3, max_h=22, seed=11)
    draw_seagrass_tuft(s1, CX + 10, CY + 10, blades=3, max_h=18, seed=12)

    # S2: 茂密草甸（多丛高矮错落摇曳海草甸 + 贝壳海星点缀）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_seagrass_tuft(s2, CX - 34, CY + 10, blades=4, max_h=28, seed=21)
    draw_seagrass_tuft(s2, CX - 8, CY + 4, blades=4, max_h=38, seed=22)
    draw_seagrass_tuft(s2, CX + 24, CY + 12, blades=4, max_h=30, seed=23)
    draw_seagrass_tuft(s2, CX + 4, CY + 18, blades=3, max_h=20, seed=24)
    for sx, sy in ((-18, 18), (18, 20)):
        _ellipse(s2, CX + sx, CY + sy, 3.2, 2.0, lambda x, y, nx, ny: PAL["sakura_h"] if ny < 0 else PAL["ivory_m"])

    # S3: 主角金海马（大比例金琥珀海马卷尾攀附高海草 + 一只俏皮小珊瑚海马伴游！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_seagrass_tuft(s3, CX - 44, CY + 10, blades=4, max_h=34, seed=31)
    draw_seagrass_tuft(s3, CX - 14, CY + 6, blades=5, max_h=46, seed=32)
    draw_seagrass_tuft(s3, CX + 22, CY + 8, blades=4, max_h=40, seed=33)
    draw_seagrass_tuft(s3, CX + 44, CY + 14, blades=3, max_h=26, seed=34)
    draw_seahorse(s3, CX - 12, CY - 14, 1.38, SH_GOLD, FIN_GOLD, facing=1, hero=True)
    draw_seahorse(s3, CX + 28, CY - 4, 0.85, SH_CORAL, FIN_CORAL, facing=-1, hero=False)
    draw_seagrass_tuft(s3, CX - 26, CY + 20, blades=3, max_h=18, seed=35)

    # S4: 金琥珀大王海马海草床（铺满 176px 全地块的有机高矮海草丛 + 1 只超大精雕金琥珀大王海马主角 + 4 只错落散布的彩色小海马！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 后景与两侧有机散布的高矮海草丛（彻底告别等距排队！）
    draw_seagrass_tuft(s4, CX - 60, CY + 10, blades=4, max_h=36, seed=41)
    draw_seagrass_tuft(s4, CX - 36, CY - 2, blades=4, max_h=52, seed=42)
    draw_seagrass_tuft(s4, CX - 10, CY + 2, blades=5, max_h=58, seed=43)  # 大王海马卷尾攀附的巨型海草
    draw_seagrass_tuft(s4, CX + 20, CY - 4, blades=4, max_h=48, seed=44)
    draw_seagrass_tuft(s4, CX + 48, CY + 4, blades=4, max_h=42, seed=45)
    draw_seagrass_tuft(s4, CX + 64, CY + 14, blades=3, max_h=28, seed=46)
    # 1 只超大精雕金琥珀主角海马（偏左中昂首游弋，卷尾紧缠海草，骨冠与扇形背鳍清晰锐利！）
    draw_seahorse(s4, CX - 12, CY - 22, 1.82, SH_GOLD, FIN_GOLD, facing=1, hero=True)
    # 4 只错落散布在不同高度、方向与尺寸的多彩小海马（完全打破排队对称！）
    draw_seahorse(s4, CX + 38, CY - 16, 0.92, SH_CORAL, FIN_CORAL, facing=-1, hero=False)
    draw_seahorse(s4, CX - 48, CY + 2, 0.80, SH_JADE, FIN_JADE, facing=1, hero=False)
    draw_seahorse(s4, CX + 18, CY + 12, 0.64, SH_CORAL, FIN_CORAL, facing=-1, hero=False)
    draw_seahorse(s4, CX + 56, CY + 6, 0.62, SH_JADE, FIN_JADE, facing=-1, hero=False)
    # 前景零星矮海草丛、彩贝壳与小红海星
    draw_seagrass_tuft(s4, CX - 34, CY + 22, blades=3, max_h=20, seed=47)
    draw_seagrass_tuft(s4, CX + 4, CY + 24, blades=3, max_h=17, seed=48)
    draw_seagrass_tuft(s4, CX + 38, CY + 22, blades=3, max_h=19, seed=49)
    for sx, sy, sc in ((-52, 20, PAL["sakura_h"]), (-16, 25, PAL["gold_h"]), (26, 25, PAL["ivory_h"])):
        _ellipse(s4, CX + sx, CY + sy, 3.6, 2.2, lambda x, y, nx, ny, c=sc: c if ny < 0 else PAL["ivory_d"])
    # 升腾细小珍珠气泡（紧贴海马与海草范围，0 断层）
    for bx, by in ((-2, -46), (2, -40), (32, -30), (-42, -14)):
        put(s4, CX + bx, CY + by, PAL["snow"])
        put(s4, CX + bx + 1, CY + by + 1, PAL["tech_h"])

    base = "/assets/landmarks/water/seahorse-seagrass-meadow"
    return save_landmark(
        pub / "water/seahorse-seagrass-meadow",
        [s1, s2, s3, s4],
        {
            "id": "seahorse-seagrass-meadow",
            "name": "海马海草床",
            "subtitle": "稀疏海草 → 茂密草甸 → 主角金海马 → 金琥珀大王海马海草床",
            "theme": "water",
            "medium": "water",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "稀疏海草", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "茂密草甸", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "主角金海马", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -12, "dy": -16, "color": "#ffe89a"}]},
                {
                    "stage": 4,
                    "label": "金琥珀海马床",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -10, "dy": -26, "color": "#fff0a0"},
                        {"dx": 38, "dy": -16, "color": "#ffb8c8"},
                        {"dx": -48, "dy": 2, "color": "#9cf4ff"},
                    ],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": -14, "rx": 54, "ry": 24, "count": 6, "color": "#ffe89a"},
                        {"type": "fireflies", "dx": 0, "dy": -18, "rx": 52, "ry": 24, "count": 14, "color": "#dcfdff"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 5. WATER: 塞壬竖琴礁
# =============================================================================
def craft_siren_harp_reef(pub: Path) -> dict:
    """纯水域：塞壬竖琴礁：海面礁石 → 竖琴礁石 → 月光塞壬礁 → 塞壬月光音乐礁"""
    W, H = 172, 142
    CX, CY = 86, 98

    ROCK_5 = (REEF_D, REEF_D, REEF_M, REEF_L, REEF_H)
    DARK_ROCK_5 = ((36, 52, 68, 255), (48, 68, 86, 255), (72, 94, 112, 255), (104, 126, 144, 255), (140, 160, 174, 255))
    PEARL_CORAL = ((146, 86, 128, 255), (196, 124, 168, 255), (236, 174, 206, 255), (255, 224, 238, 255), (255, 248, 252, 255))

    SKIN_D = (212, 166, 154, 255)
    SKIN_M = (242, 204, 188, 255)
    SKIN_L = (255, 228, 214, 255)
    SKIN_H = (255, 244, 236, 255)
    HAIR_D = (128, 198, 224, 255)
    HAIR_M = (182, 236, 248, 255)
    HAIR_GOLD = (255, 238, 184, 255)
    HAIR_H = (244, 254, 255, 255)
    TAIL_5 = ((20, 108, 132, 255), (38, 162, 182, 255), (86, 218, 230, 255), (168, 248, 252, 255), (240, 255, 255, 255))

    def draw_harp_arch(img: Image.Image, cx: int, cy: int, rx: int, h: int, strings: int = 6, pal5=ROCK_5) -> None:
        """天然新月海蚀竖琴拱礁 + 闪耀金珠光弦！"""
        pts = [
            (cx - rx, cy + 2, 5.2),
            (cx - rx * 0.9, cy - h * 0.55, 4.4),
            (cx - rx * 0.35, cy - h, 3.8),
            (cx + rx * 0.45, cy - h * 0.88, 3.6),
            (cx + rx, cy - h * 0.25, 4.2),
            (cx + rx * 0.92, cy + 4, 5.0),
        ]
        draw_3d_tapered_tube(img, pts, pal5)
        if strings > 0:
            for i in range(strings):
                u = (i + 1) / (strings + 1)
                sx = int(round(cx - rx * 0.65 + u * rx * 1.3))
                top_y = int(round(cy - h * (0.85 - abs(u - 0.45) * 0.45)))
                draw_line(img, sx, top_y, sx, cy + 1, PAL["gold_h"] if i % 2 == 0 else PAL["tech_h"])
                put(img, sx, top_y, PAL["snow"])

    def draw_siren(img: Image.Image, sx: int, sy: int, harp_x: int, scale: float = 1.0) -> None:
        """
        清晰优雅、一眼认出的像素美人鱼/塞壬（栖坐斜倚在竖琴旁的深色礁岩台座上）：
        - 虹彩碧青鳞光大鱼尾优雅弯垂入海，半透分叉大尾鳍拍起洁白浪花飞沫！
        - 清晰温润象牙粉白上身剪影（纤腰、贝壳胸衣、双肩与优雅前伸轻拨琴弦的双臂！）
        - 清晰圆润头部 + 珍珠发饰 + 飘逸柔长冰青银金长发随海风向后飘洒！
        """
        s = scale

        # 1. 飘逸冰青银金长发后层（随海风向左后方优雅飞扬，形成超高辨识度剪影！）
        hair_back = [
            (sx + 1 * s, sy - 16.5 * s, 3.6 * s),
            (sx - 4.5 * s, sy - 15.5 * s, 3.4 * s),
            (sx - 10.5 * s, sy - 12.0 * s, 2.8 * s),
            (sx - 16.0 * s, sy - 7.5 * s, 2.0 * s),
            (sx - 20.0 * s, sy - 4.0 * s, 1.2 * s),
        ]
        draw_3d_tapered_tube(img, hair_back, (HAIR_D, HAIR_D, HAIR_M, HAIR_GOLD, HAIR_H))
        # 几缕银金色飘散发梢
        draw_line(img, int(round(sx - 10 * s)), int(round(sy - 13 * s)), int(round(sx - 21 * s)), int(round(sy - 9 * s)), HAIR_GOLD)
        draw_line(img, int(round(sx - 12 * s)), int(round(sy - 9 * s)), int(round(sx - 22 * s)), int(round(sy - 5 * s)), HAIR_H)

        # 2. 虹彩碧青发光大鱼尾（从腰际优雅弧形垂入海面，带闪亮鱼鳞反光！）
        tail_pts = [
            (sx + 1.0 * s, sy - 2.0 * s, 3.6 * s),     # 腰臀衔接
            (sx - 3.5 * s, sy + 4.5 * s, 3.8 * s),     # 饱满鱼尾上段
            (sx - 11.0 * s, sy + 10.5 * s, 3.1 * s),   # 弯曲中段
            (sx - 19.5 * s, sy + 11.8 * s, 2.2 * s),   # 尾柄
            (sx - 24.5 * s, sy + 8.5 * s, 1.6 * s),    # 翘起尾尖
        ]
        draw_3d_tapered_tube(img, tail_pts, TAIL_5, ring_freq=7.0)
        # 宽大优雅的半透虹彩分叉鱼尾鳍！
        fx, fy = sx - 24.5 * s, sy + 8.5 * s
        for lobe_dy, lobe_dx in ((-7.5, -8.0), (5.5, -9.0)):
            steps = max(7, int(round(10 * s)))
            for i in range(steps):
                u = i / max(1, steps - 1)
                px = int(round(fx + u * lobe_dx * s))
                py = int(round(fy + u * lobe_dy * s))
                w = max(1, int(round(math.sin(u * math.pi) * 3.0 * s)))
                for d in range(-w, w + 1):
                    c = TAIL_5[4] if (abs(d) == w or u > 0.72) else (TAIL_5[3] if d < 0 else TAIL_5[2])
                    put(img, px, py + d, c)
        # 鱼尾拍击海面溅起的洁白浪花与水珠！
        for wx, wy in ((-29, 13), (-25, 15), (-20, 16), (-14, 15), (-32, 9), (-27, 4), (-33, 14)):
            px_w = int(round(sx + wx * s))
            py_w = int(round(sy + wy * s))
            put(img, px_w, py_w, PAL["snow"])
            put(img, px_w + 1, py_w, PAL["water_p"])

        # 3. 优雅清晰的温润上身剪影（纤细腰身 -> 挺拔胸肩 -> 修长脖颈）
        draw_thick_seg(img, sx + 1.0 * s, sy - 2.0 * s, sx + 2.5 * s, sy - 11.5 * s, 3.0 * s, 2.5 * s, (SKIN_D, SKIN_M, SKIN_L, SKIN_H))
        # 珍珠贝壳胸衣点缀（一眼增强美人鱼古典气质）
        _ellipse(img, sx + 2.8 * s, sy - 8.2 * s, 2.6 * s, 1.8 * s, lambda x, y, nx, ny: PAL["sakura_p"] if ny < 0 else PAL["sakura_h"])
        # 脖颈
        draw_line(img, int(round(sx + 2.5 * s)), int(round(sy - 11.5 * s)), int(round(sx + 2.8 * s)), int(round(sy - 14.0 * s)), SKIN_L)

        # 4. 双臂优雅伸向右方，纤手轻拨发光竖琴琴弦！
        sh_x, sh_y = sx + 3.2 * s, sy - 10.5 * s
        reach_x = min(harp_x, int(round(sx + 15.5 * s)))
        # 上抬拨弦右手臂
        draw_thick_seg(img, sh_x, sh_y, (sh_x + reach_x) * 0.5, sh_y - 2.8 * s, 1.2 * s, 1.0 * s, (SKIN_D, SKIN_M, SKIN_L, SKIN_H))
        draw_thick_seg(img, (sh_x + reach_x) * 0.5, sh_y - 2.8 * s, reach_x, sh_y - 1.5 * s, 1.0 * s, 0.85 * s, (SKIN_D, SKIN_M, SKIN_L, SKIN_H))
        # 轻抚低音弦左手臂
        draw_thick_seg(img, sh_x, sh_y + 1.5 * s, reach_x - 2, sh_y + 3.0 * s, 1.1 * s, 0.85 * s, (SKIN_D, SKIN_M, SKIN_L, SKIN_H))
        # 拨弦指尖闪出微光
        put(img, int(round(reach_x)), int(round(sh_y - 1.5 * s)), PAL["snow"])

        # 5. 清晰精致美人鱼头部 + 侧脸 + 银金冰青刘海与珍珠发冠
        head_x = sx + 2.8 * s
        head_y = sy - 16.5 * s
        hr = max(2.6, 3.3 * s)
        _ellipse(img, head_x, head_y, hr, hr * 1.05, lambda x, y, nx, ny: SKIN_H if (nx > 0 and ny < 0) else (SKIN_L if nx > -0.2 else SKIN_M))
        # 精致黑瞳（望向竖琴）
        put(img, int(round(head_x + 1.6 * s)), int(round(head_y - 0.3 * s)), (44, 52, 74, 255))
        # 额前银金冰青秀发覆顶 + 珍珠发冠高光
        _ellipse(img, head_x - 0.8 * s, head_y - 1.8 * s, hr * 1.05, hr * 0.62, lambda x, y, nx, ny: HAIR_H if ny < -0.2 else (HAIR_GOLD if nx > 0 else HAIR_M))
        put(img, int(round(head_x + 0.8 * s)), int(round(head_y - 3.2 * s)), PAL["snow"])

    def draw_note(img: Image.Image, nx: int, ny: int, col: RGBA) -> None:
        put(img, nx, ny, col)
        put(img, nx + 1, ny, col)
        for dz in range(1, 6):
            put(img, nx + 1, ny - dz, col)
        put(img, nx + 2, ny - 5, col)

    # S1: 海面礁石（白浪拍打的天然海蚀礁石）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_shadow_and_foam(s1, CX, CY + 8, 28, 12, SEA_SHAD)
    _draw_sea_rock_base(s1, CX, CY + 6, 22, 10, 18, seed=51)

    # S2: 竖琴礁石（新月海拱礁 + 闪耀金色光弦）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_shadow_and_foam(s2, CX, CY + 8, 36, 15, SEA_SHAD)
    _draw_sea_rock_base(s2, CX + 4, CY + 8, 28, 11, 14, seed=52)
    draw_harp_arch(s2, CX + 6, CY + 4, rx=22, h=30, strings=5, pal5=ROCK_5)

    # S3: 月光塞壬礁（海竖琴礁石 + 清晰优雅栖坐抚琴的月光塞壬 + 发光珍珠！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_shadow_and_foam(s3, CX, CY + 10, 48, 18, SEA_SHAD)
    _draw_sea_rock_base(s3, CX + 10, CY + 8, 32, 13, 14, seed=53)
    # 左侧专属深色美人鱼礁石坐台（让亮色塞壬剪影清晰跃出！）
    _draw_sea_rock_base(s3, CX - 18, CY + 12, 18, 9, 10, seed=55)
    draw_harp_arch(s3, CX + 14, CY + 2, rx=26, h=38, strings=6, pal5=ROCK_5)
    draw_siren(s3, CX - 14, CY + 4, harp_x=CX + 2, scale=1.08)
    _ellipse(s3, CX + 34, CY + 8, 3.8, 3.8, lambda x, y, nx, ny: PAL["snow"] if ny < 0 else PAL["gold_h"])

    # S4: 塞壬月光音乐礁（雄伟珍珠珊瑚竖琴圣礁 + 清晰高对比虹彩月光塞壬抚琴拍浪 + 月光巨珠贝座 + 漂浮发光音符！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_shadow_and_foam(s4, CX, CY + 12, 60, 22, SEA_SHAD)
    _draw_sea_rock_base(s4, CX + 12, CY + 10, 40, 15, 16, seed=54)
    # 左侧专属美人鱼礁石坐台（身后留出干净海空背景，绝不拿杂乱背景遮挡塞壬！）
    _draw_sea_rock_base(s4, CX - 20, CY + 13, 22, 10, 11, seed=56)
    # 右后方点缀精巧粉珍珠珊瑚副拱 + 中右宏伟主竖琴海拱
    draw_harp_arch(s4, CX + 34, CY + 4, rx=16, h=26, strings=4, pal5=PEARL_CORAL)
    draw_harp_arch(s4, CX + 14, CY, rx=32, h=48, strings=8, pal5=DARK_ROCK_5)
    # 清晰优雅的虹彩月光塞壬栖坐左侧礁台，纤手轻拨主竖琴金弦，虹彩碧青鱼尾拍起洁白浪花！
    draw_siren(s4, CX - 14, CY + 5, harp_x=CX + 2, scale=1.24)
    # 右前侧发光月光巨珠贝座
    _ellipse(s4, CX + 44, CY + 12, 8, 5, lambda x, y, nx, ny: PAL["sakura_h"] if ny < 0 else PAL["sakura_d"])
    _ellipse(s4, CX + 44, CY + 8, 5, 5, lambda x, y, nx, ny: PAL["snow"] if (nx * nx + ny * ny) < 0.45 else PAL["gold_h"])
    # 环绕竖琴拱飞舞的发光音符与星辉（全部落在拱顶垂直范围内，0 断层！）
    draw_note(s4, CX - 4, CY - 34, PAL["tech_h"])
    draw_note(s4, CX + 22, CY - 38, PAL["gold_h"])
    draw_note(s4, CX + 40, CY - 24, PAL["sakura_h"])
    draw_sparkle(s4, CX + 10, CY - 46, PAL["snow"], PAL["gold_h"])

    base = "/assets/landmarks/water/siren-harp-reef"
    return save_landmark(
        pub / "water/siren-harp-reef",
        [s1, s2, s3, s4],
        {
            "id": "siren-harp-reef",
            "name": "塞壬竖琴礁",
            "subtitle": "海面礁石 → 竖琴礁石 → 月光塞壬礁 → 塞壬月光音乐礁",
            "theme": "water",
            "medium": "water",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "海面礁石", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "竖琴礁石", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 6, "dy": -16, "color": "#ffe89a"}]},
                {
                    "stage": 3,
                    "label": "月光塞壬礁",
                    "minRichness": 0.58,
                    "src": f"{base}/stage_3.png",
                    "glows": [{"dx": 14, "dy": -20, "color": "#9cf4ff"}, {"dx": 34, "dy": 8, "color": "#fff4b8"}],
                    "animFx": [
                        {"type": "musical_notes", "dx": 0, "dy": -34, "rx": 36, "height": 34, "count": 7, "color": "#a8f2ff"},
                    ],
                },
                {
                    "stage": 4,
                    "label": "塞壬月光音乐礁",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 10, "dy": -44, "color": "#fff8d6"},
                        {"dx": 44, "dy": 8, "color": "#fff4b8"},
                        {"dx": -14, "dy": -8, "color": "#a8f2ff"},
                    ],
                    "animFx": [
                        {"type": "musical_notes", "dx": 0, "dy": -34, "rx": 36, "height": 34, "count": 7, "color": "#a8f2ff"},
                        {"type": "fireflies", "dx": 0, "dy": -20, "rx": 52, "ry": 26, "count": 14, "color": "#fff4c0"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 6. WATER: 海葵小丑鱼城
# =============================================================================
def craft_anemone_clownfish_city(pub: Path) -> dict:
    """纯水域：海葵小丑鱼城：彻底重做真实摇曳海葵触手冠 + 暗色礁岩 + 钻入触手间的鲜亮小丑鱼群！"""
    W, H = 176, 138
    CX, CY = 88, 94

    # 柔和半透海葵色板：(基柱暗, 触手暗, 触手中, 触手亮, 荧光发光球尖)
    ANEM_ROSE = ((126, 46, 76, 255), (178, 74, 114, 255), (232, 126, 166, 255), (255, 186, 214, 255), (255, 242, 250, 255))
    ANEM_CORAL = ((146, 54, 48, 255), (204, 88, 76, 255), (246, 138, 118, 255), (255, 198, 178, 255), (255, 244, 224, 255))
    ANEM_MINT = ((24, 98, 102, 255), (46, 152, 154, 255), (96, 208, 204, 255), (172, 244, 238, 255), (236, 255, 254, 255))
    ANEM_AMBER = ((142, 82, 24, 255), (196, 128, 42, 255), (244, 184, 78, 255), (255, 226, 144, 255), (255, 250, 214, 255))
    ANEM_LILAC = ((86, 52, 126, 255), (132, 86, 186, 255), (186, 140, 236, 255), (228, 202, 255, 255), (252, 246, 255, 255))

    DARK_STONE_H = (98, 122, 138, 255)
    DARK_STONE_L = (72, 94, 110, 255)
    DARK_STONE_M = (48, 66, 82, 255)
    DARK_STONE_D = (30, 44, 58, 255)

    def draw_dark_reef_stone(img: Image.Image, cx: int, cy: int, rx: int, ry: int, h: int, seed: int = 1) -> None:
        """自然深海暗色礁岩块（有机不规则轮廓，衬托明亮柔光海葵！）"""
        draw_ground_shadow(img, cx + 2, cy + 3, rx * 0.96, ry * 0.9, SEA_SHAD, SEA_SHAD_OUT)
        for dy in range(-h, ry + 1):
            for dx in range(-rx, rx + 1):
                d = math.hypot(dx / max(1, rx), dy / max(1, h if dy <= 0 else ry))
                if d + (hash2(dx // 2, dy // 2, seed) - 0.5) * 0.22 > 1.0:
                    continue
                light = (-dx / max(1, rx)) * 0.45 + (-dy / max(1, h)) * 0.55 + (hash2(dx, dy, seed + 7) - 0.5) * 0.22
                c = DARK_STONE_H if light > 0.44 else (DARK_STONE_L if light > 0.12 else (DARK_STONE_M if light > -0.24 else DARK_STONE_D))
                put(img, cx + dx, cy + dy, c)

    def draw_clownfish(img: Image.Image, fx: int, fy: int, facing: int = 1, scale: float = 1.0) -> None:
        """鲜亮橘白条纹小丑鱼（亮橙身 + 暗边洁白三道经典竖纹 + 圆尾鳍 + 灵动黑眼！）"""
        s = scale
        rx = max(4, int(round(5.8 * s)))
        ry = max(2, int(round(3.4 * s)))
        # 圆润橘白尾鳍
        tx = fx - facing * (rx + 1)
        for dy in range(-2, 3):
            put(img, tx, fy + dy, PAL["lava_l"])
            put(img, tx - facing, fy + dy, PAL["snow"] if abs(dy) == 2 else PAL["lava_m"])
            if s >= 0.95:
                put(img, tx - facing * 2, fy + dy, PAL["obs_d"] if abs(dy) == 2 else PAL["lava_l"])
        # 鱼身 + 标志性暗边洁白条纹
        def fish_fn(x: int, y: int, nx: float, ny: float) -> RGBA:
            stripe_core = (abs(nx - 0.24 * facing) < 0.14) or (abs(nx + 0.36 * facing) < 0.13)
            stripe_edge = (abs(nx - 0.24 * facing) < 0.21) or (abs(nx + 0.36 * facing) < 0.20)
            if stripe_core:
                return PAL["snow"] if ny < 0.25 else PAL["ivory_h"]
            if stripe_edge:
                return (112, 42, 24, 255)
            return (255, 148, 52, 255) if ny < 0.0 else (232, 92, 32, 255)

        _ellipse(img, fx, fy, rx, ry, fish_fn)
        # 背鳍小弧与黑亮鱼眼
        for dx in range(-rx // 2, rx // 3):
            put(img, fx + dx, fy - ry - 1, (255, 164, 66, 255))
        put(img, int(round(fx + facing * (rx - 2))), fy - 1, (24, 22, 30, 255))
        put(img, int(round(fx + facing * (rx - 2))), fy - 2, PAL["snow"])

    def draw_tentacle(
        img: Image.Image,
        x0: float,
        y0: float,
        cx_c: float,
        cy_c: float,
        x1: float,
        y1: float,
        r_base: float,
        r_tip: float,
        pal5: tuple[RGBA, RGBA, RGBA, RGBA, RGBA],
        dark_layer: bool = False,
    ) -> None:
        """真实柔软弯曲摇曳的单根海葵触手（二次贝塞尔曲线 + 柔光发光球尖！）"""
        steps = max(7, int(math.hypot(x1 - x0, y1 - y0) * 1.4))
        for i in range(steps + 1):
            u = i / steps
            inv = 1.0 - u
            px = inv * inv * x0 + 2 * inv * u * cx_c + u * u * x1
            py = inv * inv * y0 + 2 * inv * u * cy_c + u * u * y1
            r = r_base * (1.0 - u) + r_tip * u
            ir = max(1, int(math.ceil(r)))
            for dy in range(-ir, ir + 1):
                for dx in range(-ir, ir + 1):
                    if dx * dx + dy * dy <= r * r + 0.15:
                        if dark_layer:
                            c = pal5[2] if u > 0.72 else (pal5[1] if u > 0.35 else pal5[0])
                        else:
                            if u > 0.80:
                                c = pal5[4] if (dx + dy) <= 0 else pal5[3]
                            elif u > 0.45:
                                c = pal5[3] if dx <= 0 else pal5[2]
                            else:
                                c = pal5[2] if dx <= 0 else pal5[1]
                        put(img, int(round(px)) + dx, int(round(py)) + dy, c)
        # 触手尖端柔光水滴球尖
        tip_r = max(1.2, r_tip * 1.25)
        _ellipse(
            img,
            x1,
            y1,
            tip_r,
            tip_r,
            lambda x, y, nx, ny: pal5[4] if (not dark_layer and (nx + ny) < 0.2) else pal5[3],
        )

    def draw_real_anemone(
        img: Image.Image,
        ax: int,
        ay: int,
        rx: int,
        h: int,
        pal5: tuple[RGBA, RGBA, RGBA, RGBA, RGBA],
        seed: int = 1,
        nestled_fish: list[tuple[float, float, int, float]] | None = None,
    ) -> None:
        """
        彻底重做的真实海葵：
        - 绝无塑料花盆/方块！仅有柔软收腰的短肉质足盘隐约扎根在礁岩缝隙中；
        - 三层（后层暗影 + 中层饱满 + 前层垂拂）共 20~36 根长短不一、柔美弯曲摇曳的半透触手，
          顶端泛出璀璨柔光球尖；
        - 支持将小丑鱼直接画在中层与前层触手之间，呈现真实钻进海葵触手丛中嬉戏的立体感！
        """
        # 1. 柔软收腰肉质足盘（小巧自然，大部分被溢出垂拂的触手冠自然遮掩，彻底告别塑料盆！）
        stalk_rx = max(4, int(round(rx * 0.48)))
        stalk_h = max(3, int(round(h * 0.30)))
        for dz in range(stalk_h):
            t = dz / max(1, stalk_h - 1)
            # 微微收腰的有机肉质弧线
            cur_rx = max(3, int(round(stalk_rx * (1.06 - 0.18 * math.sin(t * math.pi) + 0.12 * t))))
            for dx in range(-cur_rx, cur_rx + 1):
                u = dx / max(1, cur_rx)
                c = pal5[1] if u < -0.15 else pal5[0]
                put(img, ax + dx, ay - dz, c)
        oral_y = ay - stalk_h

        # 2. 后层弯曲触手（深色背光层，铺出丰满立体的海葵花冠轮廓）
        n_back = max(8, int(round(rx * 0.72)))
        for i in range(n_back):
            u = (i / max(1, n_back - 1)) * 2.0 - 1.0
            ang = math.radians(-162 + (i / max(1, n_back - 1)) * 144)
            length = h * (0.78 + 0.38 * hash2(i, seed, 1))
            sway = (hash2(i, seed, 2) - 0.45) * rx * 0.48 + u * 3.0
            x0 = ax + u * rx * 0.42
            y0 = oral_y - 1
            x1 = x0 + math.cos(ang) * (rx * 0.92) + sway * 0.45
            y1 = y0 + math.sin(ang) * length
            cx_c = (x0 + x1) * 0.5 + sway * 0.55
            cy_c = (y0 + y1) * 0.5 - length * 0.18
            draw_tentacle(img, x0, y0, cx_c, cy_c, x1, y1, 1.5, 1.0, pal5, dark_layer=True)

        # 3. 中层丰满主触手（长短错落、柔美波浪曲线 + 明亮发光尖端）
        n_mid = max(10, int(round(rx * 0.92)))
        for i in range(n_mid):
            u = (i / max(1, n_mid - 1)) * 2.0 - 1.0
            ang = math.radians(-172 + (i / max(1, n_mid - 1)) * 164)
            length = h * (0.68 + 0.42 * hash2(i, seed, 3)) * (0.85 + 0.25 * (1.0 - abs(u)))
            wave = (hash2(i, seed, 4) - 0.5) * rx * 0.55 + math.sin(i * 1.7 + seed) * 3.5
            x0 = ax + u * rx * 0.52
            y0 = oral_y + (1.0 - abs(u)) * 1.5
            x1 = x0 + math.cos(ang) * (rx * 0.95) + wave * 0.35
            y1 = y0 + math.sin(ang) * length
            cx_c = (x0 + x1) * 0.5 + wave * 0.65
            cy_c = (y0 + y1) * 0.5 - length * 0.14
            draw_tentacle(img, x0, y0, cx_c, cy_c, x1, y1, 1.65, 1.1, pal5, dark_layer=False)

        # 4. 钻入海葵触手间的鲜亮小丑鱼（画在中层与前层触手之间，自然藏身海葵怀抱！）
        if nestled_fish:
            for fx_off, fy_off, face, sc in nestled_fish:
                draw_clownfish(img, int(round(ax + fx_off)), int(round(oral_y + fy_off)), facing=face, scale=sc)

        # 5. 前层垂拂触手（柔和垂覆在口盘前缘与小丑鱼身前，彻底融为有机一体！）
        n_front = max(6, int(round(rx * 0.58)))
        for i in range(n_front):
            u = (i / max(1, n_front - 1)) * 2.0 - 1.0
            x0 = ax + u * rx * 0.54
            y0 = oral_y + 1.5
            length = h * (0.34 + 0.26 * hash2(i, seed, 5))
            wave = u * rx * 0.55 + (hash2(i, seed, 6) - 0.5) * 4.0
            x1 = x0 + wave
            y1 = y0 - length * (0.45 - 0.55 * abs(u)) + 2.5
            cx_c = (x0 + x1) * 0.5 + u * 2.5
            cy_c = y0 - length * 0.42
            draw_tentacle(img, x0, y0, cx_c, cy_c, x1, y1, 1.45, 1.05, pal5, dark_layer=False)

    # S1: 单株海葵（自然深海暗礁上绽放的一株柔美玫瑰粉触手海葵）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_dark_reef_stone(s1, CX, CY + 10, 22, 10, 9, seed=61)
    draw_real_anemone(s1, CX, CY + 4, rx=14, h=17, pal5=ANEM_ROSE, seed=1)

    # S2: 彩色海葵丛（暗礁群上错落绽放玫瑰粉主海葵 + 两侧薄荷青与暖琥珀小海葵）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_dark_reef_stone(s2, CX - 10, CY + 10, 28, 13, 11, seed=62)
    draw_dark_reef_stone(s2, CX + 22, CY + 14, 18, 9, 8, seed=63)
    draw_real_anemone(s2, CX - 10, CY + 2, rx=17, h=22, pal5=ANEM_ROSE, seed=2)
    draw_real_anemone(s2, CX + 22, CY + 8, rx=12, h=15, pal5=ANEM_MINT, seed=3)
    draw_real_anemone(s2, CX - 30, CY + 12, rx=10, h=13, pal5=ANEM_AMBER, seed=4)

    # S3: 小丑鱼出没（偏左主海葵簇 + 散落多色海葵 + 钻入触手间的橘白小丑鱼！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_dark_reef_stone(s3, CX - 16, CY + 10, 34, 15, 13, seed=64)
    draw_dark_reef_stone(s3, CX + 28, CY + 12, 24, 11, 10, seed=65)
    draw_dark_reef_stone(s3, CX - 42, CY + 18, 16, 8, 7, seed=66)
    draw_real_anemone(s3, CX + 26, CY + 4, rx=15, h=19, pal5=ANEM_MINT, seed=5, nestled_fish=[(2, -10, -1, 0.92)])
    draw_real_anemone(s3, CX - 16, CY + 2, rx=20, h=26, pal5=ANEM_ROSE, seed=6, nestled_fish=[(-4, -13, 1, 1.05)])
    draw_real_anemone(s3, CX - 42, CY + 14, rx=12, h=14, pal5=ANEM_AMBER, seed=7)
    draw_real_anemone(s3, CX + 6, CY + 18, rx=12, h=14, pal5=ANEM_LILAC, seed=8)
    draw_clownfish(s3, CX + 8, CY - 14, facing=1, scale=0.88)

    # S4: 彩色海葵大城（铺展 176px 全地块的自然深海礁岩 + 1 座偏左超大主角玫瑰粉海葵簇 + 6 株错落散布的薄荷青/琥珀/珊瑚/丁香海葵 + 穿梭钻入触手间的 6 条鲜亮小丑鱼！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 有机散布的深海暗色礁岩（非单块椭圆大饼！）
    draw_dark_reef_stone(s4, CX - 20, CY + 8, 38, 17, 15, seed=71)
    draw_dark_reef_stone(s4, CX + 30, CY + 8, 30, 14, 13, seed=72)
    draw_dark_reef_stone(s4, CX - 50, CY + 18, 20, 9, 8, seed=73)
    draw_dark_reef_stone(s4, CX + 48, CY + 18, 20, 9, 8, seed=74)
    draw_dark_reef_stone(s4, CX + 4, CY + 22, 26, 11, 9, seed=75)

    # 后排错落次海葵
    draw_real_anemone(s4, CX + 6, CY - 8, rx=13, h=16, pal5=ANEM_LILAC, seed=11)
    draw_real_anemone(s4, CX + 34, CY - 2, rx=18, h=23, pal5=ANEM_MINT, seed=12, nestled_fish=[(3, -12, -1, 0.98)])
    # 1 座超大偏左主角玫瑰珊瑚海葵簇（密集摇曳长触手 + 两尾小丑鱼钻在触手冠间！）
    draw_real_anemone(
        s4,
        CX - 20,
        CY - 2,
        rx=25,
        h=32,
        pal5=ANEM_ROSE,
        seed=13,
        nestled_fish=[(-7, -16, 1, 1.10), (9, -11, -1, 0.95)],
    )
    # 两侧与前景自然错落散布的多彩小海葵
    draw_real_anemone(s4, CX - 52, CY + 14, rx=14, h=17, pal5=ANEM_CORAL, seed=14, nestled_fish=[(1, -8, 1, 0.84)])
    draw_real_anemone(s4, CX + 50, CY + 14, rx=14, h=17, pal5=ANEM_AMBER, seed=15)
    draw_real_anemone(s4, CX - 28, CY + 22, rx=13, h=15, pal5=ANEM_MINT, seed=16)
    draw_real_anemone(s4, CX + 12, CY + 18, rx=15, h=18, pal5=ANEM_AMBER, seed=17, nestled_fish=[(-2, -9, 1, 0.92)])
    # 游弋穿梭于海葵下方与水中的 2 条小丑鱼（全部沉在海面下方，绝不在空中漂浮！）
    draw_clownfish(s4, CX + 8, CY + 6, facing=-1, scale=1.0)
    draw_clownfish(s4, CX - 36, CY + 12, facing=1, scale=0.88)
    # 细小珍珠气泡（紧贴海葵与小丑鱼高度，0 断层）
    for bx, by in ((-24, -18), (18, -14), (-44, 4), (40, 6)):
        put(s4, CX + bx, CY + by, PAL["snow"])
        put(s4, CX + bx + 1, CY + by + 1, PAL["tech_h"])

    base = "/assets/landmarks/water/anemone-clownfish-city"
    return save_landmark(
        pub / "water/anemone-clownfish-city",
        [s1, s2, s3, s4],
        {
            "id": "anemone-clownfish-city",
            "name": "海葵小丑鱼城",
            "subtitle": "单株海葵 → 彩色海葵丛 → 小丑鱼出没 → 彩色海葵大城",
            "theme": "water",
            "medium": "water",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "单株海葵", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "彩色海葵丛", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "小丑鱼出没", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -16, "dy": -14, "color": "#ffb8d8"}]},
                {
                    "stage": 4,
                    "label": "彩色海葵大城",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -20, "dy": -20, "color": "#ff9ad5"},
                        {"dx": 34, "dy": -14, "color": "#9cf4ff"},
                        {"dx": 12, "dy": 6, "color": "#ffe89a"},
                    ],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 12, "rx": 46, "ry": 12, "count": 5, "color": "#ff8e42"},
                        {"type": "fireflies", "dx": 0, "dy": 6, "rx": 46, "ry": 14, "count": 10, "color": "#dcfdff"},
                    ],
                },
            ],
        },
    )


def build_pack_batch5_water(pub: Path) -> list[dict]:
    return [
        craft_hydrothermal_black_smoker(pub),
        craft_nautilus_subsea_dome(pub),
        craft_abyssal_maelstrom_vortex(pub),
        craft_seahorse_seagrass_meadow(pub),
        craft_siren_harp_reef(pub),
        craft_anemone_clownfish_city(pub),
    ]
