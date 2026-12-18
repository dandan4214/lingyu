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

    GLASS_4 = ((52, 138, 174, 230), (94, 198, 228, 225), (156, 234, 248, 225), (232, 252, 255, 245))

    def draw_anchor_pylon(img: Image.Image, px: int, py: int, h: int = 12) -> None:
        draw_iso_box(img, px, py, 5, 3, h, BRASS_TOP, BRASS_L, BRASS_R, PAL["obs_d"], px + h)
        put(img, px, py - h - 1, PAL["tech_h"])
        put(img, px, py - h - 2, PAL["snow"])

    def draw_subsea_dome(img: Image.Image, dx: int, dy: int, r: int, h: int) -> None:
        """黄铜骨架海底观测穹顶 + 内部暖金控制台光晕（绝不使用陆地民房意象！）"""
        draw_ground_shadow(img, dx + 2, dy + 4, r + 4, r // 2 + 2, SEA_SHAD, SEA_SHAD_OUT)
        # 厚重黄铜环状耐压舱基座
        draw_iso_box(img, dx, dy + 4, r + 2, r // 2 + 2, 7, BRASS_TOP, BRASS_L, BRASS_R, PAL["obs_d"], dx + r)
        # 内部暖金实验控制台剪影（透过透明穹顶可见）
        draw_iso_box(img, dx, dy - 2, max(4, r // 2), max(2, r // 4), max(5, h // 2), (PAL["gold_h"], PAL["gold_l"]), BRASS_L, BRASS_R, PAL["obs_d"], dx + 3)
        # 碧蓝半透测地线耐压观测穹顶（向下压入基座 3px 紧咬合）
        draw_dome(img, dx, dy - 1, r, h, GLASS_4, rim=PAL["gold_m"], finial=PAL["tech_h"])
        # 黄铜经纬耐压肋骨
        for rib_x in (-r // 2, 0, r // 2):
            for dz in range(0, h - 1):
                u = dz / max(1, h)
                px = dx + int(round(rib_x * math.sqrt(max(0.0, 1.0 - u * u))))
                put(img, px, dy - 1 - dz, PAL["gold_m"] if rib_x >= 0 else PAL["gold_h"])
        # 内部暖黄实验仪发光点
        put(img, dx - 3, dy - 6, PAL["gold_h"])
        put(img, dx + 3, dy - 5, PAL["tech_h"])
        put(img, dx, dy - 9, PAL["snow"])

    def draw_glass_tunnel(img: Image.Image, x0: int, y0: int, x1: int, y1: int) -> None:
        """水下发光透明连接管廊（带黄铜耐压环）"""
        draw_3d_tapered_tube(
            img,
            [(x0, y0, 4.5), (x1, y1, 4.5)],
            (PAL["water_d"], PAL["water_m"], PAL["water_l"], PAL["tech_m"], PAL["tech_h"]),
            ring_freq=5.0,
        )

    def draw_mini_sub(img: Image.Image, sx: int, sy: int) -> None:
        """凡尔纳鹦鹉螺风黄铜青绿迷你潜水艇（圆舷窗 + 螺旋桨尾翼 + 探照灯！）"""
        draw_ground_shadow(img, sx + 1, sy + 7, 15, 5, SEA_SHAD, SEA_SHAD_OUT)
        # 纺锤形潜艇艇身
        _ellipse(
            img,
            sx,
            sy,
            15,
            6.5,
            lambda x, y, nx, ny: BRASS_5[4] if ny < -0.35 else (BRASS_5[3] if ny < 0.05 else (BRASS_5[2] if ny < 0.45 else BRASS_5[1])),
        )
        # 艇顶潜望塔
        draw_iso_box(img, sx - 2, sy - 5, 4, 2, 5, BRASS_TOP, BRASS_L, BRASS_R, PAL["obs_d"], 77)
        draw_line(img, sx - 2, sy - 10, sx - 2, sy - 14, PAL["gold_h"])
        # 三个发光青金圆舷窗
        for wx in (-6, 0, 6):
            _ellipse(img, sx + wx, sy, 2.0, 2.0, lambda x, y, nx, ny: PAL["snow"] if (nx < 0 and ny < 0) else PAL["tech_h"])
        # 艇头探照灯 + 艇尾青铜螺旋桨
        _ellipse(img, sx - 15, sy, 2.2, 2.2, lambda x, y, nx, ny: PAL["gold_h"])
        draw_line(img, sx + 15, sy - 4, sx + 18, sy + 4, PAL["gold_m"])
        draw_line(img, sx + 15, sy + 4, sx + 18, sy - 4, PAL["gold_h"])

    # S1: 深海锚桩（黄铜海底锚桩与荧光青深度信标）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s1, CX, CY + 6, 18, 9, 4, (PAL["stone_l"], PAL["stone_m"]), (PAL["stone_m"], PAL["stone_d"]), (PAL["stone_d"], PAL["obs_d"]), PAL["obs_d"], 21)
    for px, py in ((-14, 6), (14, 6), (0, -2)):
        draw_anchor_pylon(s1, CX + px, CY + py, h=12)

    # S2: 透明观测穹顶（单个发光碧蓝测地线观测穹顶）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_anchor_pylon(s2, CX - 26, CY + 10, h=10)
    draw_anchor_pylon(s2, CX + 26, CY + 10, h=10)
    draw_subsea_dome(s2, CX, CY + 4, r=20, h=19)

    # S3: 连通管廊（主穹顶经发光水下玻璃管廊连接副实验舱）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_subsea_dome(s3, CX - 16, CY + 2, r=22, h=21)
    draw_glass_tunnel(s3, CX + 4, CY + 4, CX + 26, CY + 10)
    draw_subsea_dome(s3, CX + 34, CY + 10, r=13, h=13)
    draw_anchor_pylon(s3, CX - 42, CY + 10, h=11)

    # S4: 潜艇停靠基地（鹦鹉螺风双层主实验穹顶 + 双管廊 + 副生态舱 + 停靠黄铜迷你潜艇 + 海床上升气泡柱！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 后侧高塔主实验穹顶
    draw_subsea_dome(s4, CX - 8, CY - 8, r=26, h=25)
    # 两条水下透明管廊分别连接左侧观测舱与右侧停泊舱
    draw_glass_tunnel(s4, CX - 28, CY - 2, CX - 44, CY + 8)
    draw_glass_tunnel(s4, CX + 14, CY - 2, CX + 34, CY + 8)
    draw_subsea_dome(s4, CX - 46, CY + 10, r=13, h=13)
    draw_subsea_dome(s4, CX + 38, CY + 10, r=15, h=14)
    # 前侧停靠的黄铜迷你潜艇（探照灯照向深海！）
    draw_mini_sub(s4, CX + 4, CY + 22)
    # 锚桩信标与连贯上升的小气泡点（垂直高度与主体完全重叠，绝无断层）
    draw_anchor_pylon(s4, CX - 30, CY + 22, h=10)
    draw_anchor_pylon(s4, CX + 48, CY + 22, h=10)
    for bx, by in ((-18, -34), (-14, -28), (22, -20), (26, -14), (16, 14)):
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
                        {"dx": -8, "dy": -18, "color": "#ffe89a"},
                        {"dx": -46, "dy": 4, "color": "#76ecff"},
                        {"dx": 38, "dy": 4, "color": "#76ecff"},
                        {"dx": -11, "dy": 22, "color": "#fff4b8"},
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
    """纯水域：大漩涡深渊：水面涡纹 → 旋转涡流 → 漂木漩涡 → 深渊巨眼漩涡"""
    W, H = 176, 128
    CX, CY = 88, 76

    ABYSS_XD = (18, 38, 68, 255)
    ABYSS_D = (28, 68, 108, 255)
    ABYSS_M = (44, 112, 152, 255)
    ABYSS_L = (78, 168, 202, 255)
    FOAM_H = (232, 248, 255, 255)

    def draw_vortex_funnel(img: Image.Image, cx: int, cy: int, rx: int, ry: int, depth: int, glow_eye: bool = False) -> None:
        """阶梯下旋等距深海大漩涡漏斗 + 白色螺旋泡沫浪脊 + 可选深渊发光巨眼核心！"""
        rings = max(4, depth // 2)
        for k in range(rings):
            t = k / max(1, rings - 1)
            crx = max(5, int(round(rx * (1.0 - t * 0.78))))
            cry = max(3, int(round(ry * (1.0 - t * 0.78))))
            cy_k = cy + int(round(t * depth))

            def ring_fn(x: int, y: int, nx: float, ny: float, t_val: float = t, k_val: int = k) -> RGBA:
                ang = math.atan2(ny, nx)
                swirl = math.sin(ang * 3.0 + t_val * 10.0)
                if t_val > 0.78:
                    return ABYSS_XD
                if swirl > 0.62 and t_val < 0.72:
                    return FOAM_H if t_val < 0.35 else PAL["water_h"]
                if t_val < 0.25:
                    return ABYSS_L if swirl > -0.1 else ABYSS_M
                if t_val < 0.55:
                    return ABYSS_M if swirl > -0.2 else ABYSS_D
                return ABYSS_D if swirl > 0.0 else ABYSS_XD

            _ellipse(img, cx, cy_k, crx, cry, ring_fn)
        # 外圈翻腾白浪螺旋臂（4 条有力海浪臂向外卷出）
        for arm in range(4):
            base_ang = arm * math.pi * 0.5
            for s in range(28):
                u = s / 27.0
                ang = base_ang + u * 2.6
                rrx = rx * (0.30 + u * 0.74)
                rry = ry * (0.30 + u * 0.74)
                px = int(round(cx + math.cos(ang) * rrx))
                py = int(round(cy + math.sin(ang) * rry + (1.0 - u) * depth * 0.55))
                put(img, px, py, FOAM_H if s % 3 != 0 else PAL["water_h"])
                if u > 0.45:
                    put(img, px, py - 1, FOAM_H)
        # 终极深渊核心：璀璨青金发光深渊巨眼/传送漩涡！
        if glow_eye:
            eye_y = cy + depth - 1
            _ellipse(img, cx, eye_y, 13, 6, lambda x, y, nx, ny: PAL["tech_m"] if (nx * nx + ny * ny) > 0.4 else PAL["tech_h"])
            _ellipse(img, cx, eye_y, 7, 3.2, lambda x, y, nx, ny: PAL["gold_h"] if abs(nx) < 0.45 else PAL["snow"])
            # 漩涡中心向上升腾的青金灵光柱（与涡环无缝重叠，0 断层）
            for dz in range(1, 22):
                hw = max(1, int(round(3 * (1.0 - dz / 24.0))))
                for dx in range(-hw, hw + 1):
                    c = PAL["snow"] if (dx == 0 and dz < 12) else (PAL["tech_h"] if dz < 16 else PAL["gold_h"])
                    put(img, cx + dx, eye_y - dz, c)

    def draw_flotsam_plank(img: Image.Image, px: int, py: int, dx: int, dy: int) -> None:
        draw_thick_seg(img, px, py, px + dx, py + dy, 1.8, 1.4, (PAL["wood_d"], PAL["wood_m"], PAL["wood_l"], PAL["wood_h"]))

    # S1: 水面涡纹（深蓝海面上的同心泡沫螺旋涟漪）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_vortex_funnel(s1, CX, CY + 2, 28, 13, depth=5, glow_eye=False)

    # S2: 旋转涡流（阶梯下陷的等距漩涡漏斗 + 卷起白浪环）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_vortex_funnel(s2, CX, CY + 2, 40, 18, depth=10, glow_eye=False)

    # S3: 漂木漩涡（巨型漩涡边缘卷入断木梁与沉船木桶）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_vortex_funnel(s3, CX, CY + 2, 52, 23, depth=14, glow_eye=False)
    draw_flotsam_plank(s3, CX - 38, CY + 2, 12, -5)
    draw_flotsam_plank(s3, CX + 24, CY + 12, 13, -4)
    # 漩涡边漂浮木桶
    _ellipse(s3, CX - 18, CY + 18, 4.2, 3.0, lambda x, y, nx, ny: PAL["wood_h"] if ny < 0 else PAL["wood_d"])

    # S4: 深渊巨眼漩涡（覆满海面的史诗巨型大漩涡 + 发光青金深渊巨眼与上升灵光柱 + 卷起的激荡浪峰与沉船断木！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_vortex_funnel(s4, CX, CY, 68, 30, depth=18, glow_eye=True)
    # 外圈翻卷的弧形激荡浪峰与飞沫
    for start_deg, end_deg in ((155, 205), (-25, 25), (65, 115), (245, 295)):
        for deg in range(start_deg, end_deg + 1, 5):
            rad = math.radians(deg)
            u = (deg - start_deg) / max(1, end_deg - start_deg)
            crest_h = int(round(math.sin(u * math.pi) * 6))
            px = int(round(CX + math.cos(rad) * 66))
            py = int(round(CY + math.sin(rad) * 29))
            for dz in range(crest_h + 1):
                put(s4, px, py - dz, FOAM_H if dz >= crest_h - 1 else PAL["water_h"])
    draw_flotsam_plank(s4, CX - 48, CY + 6, 14, -6)
    draw_flotsam_plank(s4, CX + 34, CY + 14, 14, -5)
    _ellipse(s4, CX - 26, CY + 24, 4.5, 3.2, lambda x, y, nx, ny: PAL["wood_h"] if ny < 0 else PAL["wood_d"])
    draw_sparkle(s4, CX, CY - 4, PAL["snow"], PAL["tech_h"])

    base = "/assets/landmarks/water/abyssal-maelstrom-vortex"
    return save_landmark(
        pub / "water/abyssal-maelstrom-vortex",
        [s1, s2, s3, s4],
        {
            "id": "abyssal-maelstrom-vortex",
            "name": "大漩涡深渊",
            "subtitle": "水面涡纹 → 旋转涡流 → 漂木漩涡 → 深渊巨眼漩涡",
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
                    "label": "深渊巨眼漩涡",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 0, "dy": 14, "color": "#76ecff"},
                        {"dx": 0, "dy": 4, "color": "#fff4b8"},
                    ],
                    "animFx": [
                        {"type": "waterfall_spray", "dx": 0, "dy": 6, "height": 18, "width": 44},
                        {"type": "fireflies", "dx": 0, "dy": 2, "rx": 54, "ry": 22, "count": 14, "color": "#9cf4ff"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 4. WATER: 海马海草床
# =============================================================================
def craft_seahorse_seagrass_meadow(pub: Path) -> dict:
    """纯水域：海马海草床：稀疏海草 → 茂密草甸 → 成对海马 → 海马育儿群"""
    W, H = 174, 138
    CX, CY = 87, 94

    KELP_D = (24, 96, 86, 255)
    KELP_M = (44, 142, 118, 255)
    KELP_L = (84, 188, 148, 255)
    KELP_H = (146, 226, 178, 255)

    SH_GOLD = ((156, 86, 18, 255), (214, 136, 32, 255), (248, 188, 66, 255), (255, 232, 142, 255), (255, 248, 208, 255))
    SH_CORAL = ((152, 46, 62, 255), (212, 82, 102, 255), (246, 134, 148, 255), (255, 192, 198, 255), (255, 232, 236, 255))
    SH_JADE = ((28, 104, 106, 255), (52, 158, 154, 255), (96, 212, 198, 255), (168, 244, 228, 255), (232, 255, 248, 255))

    def draw_eelgrass_blade(img: Image.Image, bx: int, by: int, h: int, sway_dir: float, width: float = 1.6) -> None:
        """优雅摇曳的翡翠青鳗草叶片"""
        pts = []
        steps = 5
        for i in range(steps + 1):
            u = i / steps
            px = bx + math.sin(u * math.pi * 1.1) * sway_dir * 6.0 + u * sway_dir * 3.0
            py = by - u * h
            r = max(0.7, width * (1.0 - u * 0.68))
            pts.append((px, py, r))
        draw_3d_tapered_tube(img, pts, (KELP_D, KELP_D, KELP_M, KELP_L, KELP_H))

    def draw_seahorse(img: Image.Image, hx: int, hy: int, scale: float, pal5: tuple[RGBA, RGBA, RGBA, RGBA, RGBA], facing: int = 1) -> None:
        """高辨识度像素海马（卷曲尾钩 + 饱满鼓腹 + 弯曲细颈 + 标志性长管状海马吻 + 背鳍！）"""
        s = scale
        # S 形海马躯干与卷曲小尾（使用连续 3D 管体，绝无断片！）
        pts = [
            (hx - facing * 2 * s, hy + 12 * s, 1.3 * s),   # 卷尾尖
            (hx + facing * 2 * s, hy + 14 * s, 1.7 * s),   # 卷尾底环
            (hx + facing * 1 * s, hy + 8 * s, 2.3 * s),    # 下身
            (hx + facing * 3 * s, hy + 1 * s, 3.8 * s),    # 鼓腹
            (hx - facing * 1 * s, hy - 6 * s, 2.4 * s),    # 颈弯
            (hx + facing * 1 * s, hy - 11 * s, 3.1 * s),   # 头部
        ]
        draw_3d_tapered_tube(img, pts, pal5, ring_freq=6.0)
        # 标志性前伸长管状海马吻（Snout）
        draw_thick_seg(
            img,
            hx + facing * 3 * s,
            hy - 11 * s,
            hx + facing * 8.5 * s,
            hy - 9.5 * s,
            1.6 * s,
            0.9 * s,
            (pal5[1], pal5[2], pal5[3], pal5[4]),
        )
        # 精致小背鳍
        draw_line(
            img,
            int(round(hx - facing * 2 * s)),
            int(round(hy - 1 * s)),
            int(round(hx - facing * 5 * s)),
            int(round(hy - 3 * s)),
            pal5[4],
        )
        draw_line(
            img,
            int(round(hx - facing * 2 * s)),
            int(round(hy + 2 * s)),
            int(round(hx - facing * 5 * s)),
            int(round(hy + 1 * s)),
            pal5[3],
        )
        # 明亮小眼睛
        put(img, int(round(hx + facing * 2 * s)), int(round(hy - 12 * s)), PAL["obs_d"])
        put(img, int(round(hx + facing * 2 * s)), int(round(hy - 13 * s)), PAL["snow"])

    # S1: 稀疏海草（沙质海床抽芽的翡翠鳗草）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s1, CX, CY + 8, 22, 9, SEA_SHAD, SEA_SHAD_OUT)
    for bx, by, bh, sw in ((-12, 8, 20, -0.7), (-4, 10, 26, 0.5), (4, 8, 24, -0.4), (12, 10, 18, 0.8)):
        draw_eelgrass_blade(s1, CX + bx, CY + by, bh, sw, width=1.6)

    # S2: 茂密草甸（多层摇曳海草甸 + 贝壳点缀）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s2, CX, CY + 10, 38, 15, SEA_SHAD, SEA_SHAD_OUT)
    for bx, by, bh, sw in (
        (-30, 10, 24, -0.9), (-20, 12, 34, -0.5), (-10, 8, 38, 0.4),
        (0, 12, 32, -0.6), (10, 9, 36, 0.6), (22, 12, 30, 0.8), (32, 10, 22, 1.0),
    ):
        draw_eelgrass_blade(s2, CX + bx, CY + by, bh, sw, width=1.8)
    for sx, sy in ((-18, 16), (16, 18)):
        _ellipse(s2, CX + sx, CY + sy, 3.2, 2.0, lambda x, y, nx, ny: PAL["sakura_h"] if ny < 0 else PAL["ivory_m"])

    # S3: 成对海马（金黄与珊瑚粉两只像素海马卷尾攀附海草间！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s3, CX, CY + 10, 48, 18, SEA_SHAD, SEA_SHAD_OUT)
    for bx, by, bh, sw in (
        (-40, 10, 28, -0.9), (-30, 12, 42, -0.5), (-18, 10, 46, 0.4), (-6, 14, 40, -0.5),
        (6, 10, 48, 0.5), (18, 12, 44, -0.4), (30, 10, 38, 0.7), (40, 12, 26, 0.9),
    ):
        draw_eelgrass_blade(s3, CX + bx, CY + by, bh, sw, width=1.9)
    draw_seahorse(s3, CX - 14, CY - 16, 1.15, SH_GOLD, facing=1)
    draw_seahorse(s3, CX + 16, CY - 12, 1.05, SH_CORAL, facing=-1)

    # S4: 海马育儿群（铺展全地块的茂密阳光海草森林 + 5 只金黄/珊瑚/翡翠大海马与 3 只迷你小海马宝宝 + 珍珠气泡！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ground_shadow(s4, CX, CY + 12, 62, 22, SEA_SHAD, SEA_SHAD_OUT)
    # 后排高耸海草林
    for bx, by, bh, sw in (
        (-54, 10, 34, -1.0), (-44, 8, 48, -0.6), (-32, 6, 56, 0.4), (-20, 8, 52, -0.5),
        (-8, 6, 62, 0.5), (4, 8, 58, -0.4), (16, 6, 54, 0.6), (28, 8, 50, -0.5),
        (40, 8, 44, 0.8), (52, 12, 32, 1.0),
    ):
        draw_eelgrass_blade(s4, CX + bx, CY + by, bh, sw, width=2.0)
    # 5 只多彩大/中型海马（错落分布、朝向各异！）
    draw_seahorse(s4, CX - 2, CY - 28, 1.32, SH_GOLD, facing=1)
    draw_seahorse(s4, CX - 36, CY - 14, 1.12, SH_CORAL, facing=1)
    draw_seahorse(s4, CX + 34, CY - 18, 1.15, SH_JADE, facing=-1)
    draw_seahorse(s4, CX - 18, CY + 2, 0.92, SH_JADE, facing=1)
    draw_seahorse(s4, CX + 20, CY + 4, 0.95, SH_GOLD, facing=-1)
    # 3 只俏皮小海马宝宝
    draw_seahorse(s4, CX - 48, CY + 4, 0.65, SH_GOLD, facing=1)
    draw_seahorse(s4, CX + 4, CY - 4, 0.65, SH_CORAL, facing=-1)
    draw_seahorse(s4, CX + 46, CY + 2, 0.62, SH_CORAL, facing=-1)
    # 前景嫩草与贝壳、小海星
    for bx, by, bh, sw in ((-42, 20, 22, -0.7), (-12, 24, 20, 0.5), (14, 24, 22, -0.5), (42, 20, 20, 0.8)):
        draw_eelgrass_blade(s4, CX + bx, CY + by, bh, sw, width=1.6)
    for sx, sy, sc in ((-28, 22, PAL["sakura_h"]), (26, 24, PAL["gold_h"]), (0, 24, PAL["ivory_h"])):
        _ellipse(s4, CX + sx, CY + sy, 3.5, 2.2, lambda x, y, nx, ny, c=sc: c if ny < 0 else PAL["ivory_d"])

    base = "/assets/landmarks/water/seahorse-seagrass-meadow"
    return save_landmark(
        pub / "water/seahorse-seagrass-meadow",
        [s1, s2, s3, s4],
        {
            "id": "seahorse-seagrass-meadow",
            "name": "海马海草床",
            "subtitle": "稀疏海草 → 茂密草甸 → 成对海马 → 海马育儿群",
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
                {"stage": 3, "label": "成对海马", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -14, "dy": -16, "color": "#ffe89a"}]},
                {
                    "stage": 4,
                    "label": "海马育儿群",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -2, "dy": -28, "color": "#fff0a0"},
                        {"dx": 34, "dy": -18, "color": "#9cf4ff"},
                        {"dx": -36, "dy": -14, "color": "#ffb8c8"},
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
    W, H = 168, 140
    CX, CY = 84, 96

    ROCK_5 = (REEF_D, REEF_D, REEF_M, REEF_L, REEF_H)
    PEARL_CORAL = ((146, 86, 128, 255), (196, 124, 168, 255), (236, 174, 206, 255), (255, 224, 238, 255), (255, 248, 252, 255))

    def draw_harp_arch(img: Image.Image, cx: int, cy: int, rx: int, h: int, strings: int = 5, pal5=ROCK_5) -> None:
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
        # 紧绷发光金珠竖琴琴弦
        if strings > 0:
            for i in range(strings):
                u = (i + 1) / (strings + 1)
                sx = int(round(cx - rx * 0.65 + u * rx * 1.3))
                top_y = int(round(cy - h * (0.85 - abs(u - 0.45) * 0.45)))
                draw_line(img, sx, top_y, sx, cy + 1, PAL["gold_h"] if i % 2 == 0 else PAL["tech_h"])
                put(img, sx, top_y, PAL["snow"])

    def draw_siren(img: Image.Image, sx: int, sy: int, scale: float = 1.0) -> None:
        """优雅栖坐于海礁上的虹彩月光塞壬（流光青蓝鱼尾拍浪 + 长发 + 珍珠光晕！）"""
        s = scale
        # 虹彩碧青鱼尾（自然垂入海面浪花！）
        tail_pts = [
            (sx, sy, 3.0 * s),
            (sx - 4 * s, sy + 6 * s, 2.5 * s),
            (sx - 10 * s, sy + 11 * s, 2.0 * s),
            (sx - 16 * s, sy + 9 * s, 1.4 * s),
        ]
        draw_3d_tapered_tube(img, tail_pts, (PAL["water_d"], PAL["water_m"], PAL["tech_m"], PAL["tech_h"], PAL["snow"]))
        # 尾鳍两瓣（溅起洁白浪花）
        draw_line(img, int(round(sx - 16 * s)), int(round(sy + 9 * s)), int(round(sx - 21 * s)), int(round(sy + 5 * s)), PAL["tech_h"])
        draw_line(img, int(round(sx - 16 * s)), int(round(sy + 9 * s)), int(round(sx - 21 * s)), int(round(sy + 12 * s)), PAL["snow"])
        # 上身与柔光长发
        draw_thick_seg(img, sx, sy, sx + 1 * s, sy - 9 * s, 2.4 * s, 1.8 * s, (PAL["sakura_m"], PAL["sakura_h"], PAL["ivory_h"], PAL["snow"]))
        # 头部与披散海蓝长发
        hy = int(round(sy - 12 * s))
        _ellipse(img, sx + 1 * s, hy, 2.5 * s, 2.5 * s, lambda x, y, nx, ny: PAL["ivory_h"])
        draw_thick_seg(img, sx - 1 * s, hy, sx - 5 * s, sy - 4 * s, 1.8 * s, 1.0 * s, (PAL["star_m"], PAL["star_l"], PAL["tech_m"], PAL["tech_h"]))
        # 轻抚琴弦的手臂
        draw_line(img, int(round(sx + 2 * s)), int(round(sy - 7 * s)), int(round(sx + 8 * s)), int(round(sy - 8 * s)), PAL["ivory_h"])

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
    _draw_sea_rock_base(s2, CX, CY + 8, 28, 11, 14, seed=52)
    draw_harp_arch(s2, CX, CY + 4, rx=22, h=30, strings=5, pal5=ROCK_5)

    # S3: 月光塞壬礁（海竖琴礁石 + 栖坐弹奏的月光塞壬与发光珍珠）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_shadow_and_foam(s3, CX, CY + 10, 44, 18, SEA_SHAD)
    _draw_sea_rock_base(s3, CX, CY + 8, 34, 13, 16, seed=53)
    draw_harp_arch(s3, CX + 4, CY + 2, rx=26, h=36, strings=6, pal5=ROCK_5)
    draw_siren(s3, CX - 10, CY + 2, scale=1.05)
    _ellipse(s3, CX + 24, CY + 6, 3.5, 3.5, lambda x, y, nx, ny: PAL["snow"] if ny < 0 else PAL["gold_h"])

    # S4: 塞壬月光音乐礁（双拱珍珠珊瑚竖琴圣礁 + 虹彩塞壬鱼尾击浪 + 月光大珍珠灯柱 + 漂浮发光音符！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_shadow_and_foam(s4, CX, CY + 12, 56, 22, SEA_SHAD)
    _draw_sea_rock_base(s4, CX - 6, CY + 10, 44, 16, 18, seed=54)
    # 后层雄伟珊瑚珍珠大竖琴拱 + 前侧精巧副拱
    draw_harp_arch(s4, CX + 6, CY, rx=34, h=48, strings=8, pal5=ROCK_5)
    draw_harp_arch(s4, CX - 24, CY + 6, rx=18, h=28, strings=4, pal5=PEARL_CORAL)
    # 虹彩月光塞壬优雅抚琴，鱼尾溅起洁白水花！
    draw_siren(s4, CX - 6, CY + 4, scale=1.18)
    # 右侧发光月光巨珠贝座
    _ellipse(s4, CX + 34, CY + 10, 8, 5, lambda x, y, nx, ny: PAL["sakura_h"] if ny < 0 else PAL["sakura_d"])
    _ellipse(s4, CX + 34, CY + 6, 5, 5, lambda x, y, nx, ny: PAL["snow"] if (nx * nx + ny * ny) < 0.45 else PAL["gold_h"])
    # 环绕竖琴拱飞舞的发光音符与星辉（全部落在拱顶垂直范围内，0 断层！）
    draw_note(s4, CX - 12, CY - 34, PAL["gold_h"])
    draw_note(s4, CX + 20, CY - 38, PAL["tech_h"])
    draw_note(s4, CX + 36, CY - 22, PAL["sakura_h"])
    draw_sparkle(s4, CX + 4, CY - 46, PAL["snow"], PAL["gold_h"])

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
                {"stage": 2, "label": "竖琴礁石", "minRichness": 0.28, "src": f"{base}/stage_2.png", "glows": [{"dx": 0, "dy": -16, "color": "#ffe89a"}]},
                {"stage": 3, "label": "月光塞壬礁", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 4, "dy": -20, "color": "#9cf4ff"}, {"dx": 24, "dy": 6, "color": "#fff4b8"}]},
                {
                    "stage": 4,
                    "label": "塞壬月光音乐礁",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": 4, "dy": -44, "color": "#fff8d6"},
                        {"dx": 34, "dy": 6, "color": "#fff4b8"},
                        {"dx": -24, "dy": -14, "color": "#ffb8d8"},
                    ],
                    "animFx": [
                        {"type": "waterfall_spray", "dx": -18, "dy": 14, "height": 14, "width": 32},
                        {"type": "fireflies", "dx": 0, "dy": -20, "rx": 52, "ry": 26, "count": 16, "color": "#fff4c0"},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 6. WATER: 海葵小丑鱼城
# =============================================================================
def craft_anemone_clownfish_city(pub: Path) -> dict:
    """纯水域：海葵小丑鱼城：单株海葵 → 彩色海葵丛 → 小丑鱼出没 → 彩色海葵大城"""
    W, H = 176, 136
    CX, CY = 88, 92

    ANEM_ROSE = ((148, 42, 84, 255), (206, 72, 126, 255), (244, 128, 174, 255), (255, 198, 224, 255), (255, 240, 248, 255))
    ANEM_GOLD = ((156, 88, 20, 255), (218, 138, 34, 255), (250, 192, 72, 255), (255, 232, 146, 255), (255, 248, 212, 255))
    ANEM_LILAC = ((86, 52, 144, 255), (138, 86, 206, 255), (192, 142, 246, 255), (232, 206, 255, 255), (252, 244, 255, 255))
    ANEM_TEAL = ((22, 102, 118, 255), (44, 158, 174, 255), (92, 214, 224, 255), (174, 244, 248, 255), (236, 254, 255, 255))
    ANEM_TANG = ((158, 52, 26, 255), (222, 88, 38, 255), (252, 142, 66, 255), (255, 204, 134, 255), (255, 242, 208, 255))

    def draw_anemone(img: Image.Image, ax: int, ay: int, rx: int, h: int, pal5: tuple[RGBA, RGBA, RGBA, RGBA, RGBA], seed: int = 1) -> None:
        """丰满肉质海葵基柱 + 放射状摇曳球头荧光触手！"""
        # 肉质基座
        _ellipse(img, ax, ay, rx * 0.72, max(4, rx * 0.42), lambda x, y, nx, ny: pal5[2] if ny < 0 else pal5[0])
        for dz in range(max(4, h // 2)):
            for dx in range(-int(rx * 0.65), int(rx * 0.65) + 1):
                put(img, ax + dx, ay - dz, pal5[2] if dx < 0 else pal5[1])
        # 放射状摇曳球头海葵触手（12 根饱满弧形触手）
        base_y = ay - max(3, h // 2)
        count = max(8, rx)
        for i in range(count):
            u = (i / max(1, count - 1)) * 2.0 - 1.0
            tip_x = ax + u * rx * 1.15
            tip_y = base_y - h * (0.72 + 0.35 * (1.0 - abs(u))) + (hash2(i, seed, 3) - 0.5) * 4.0
            mid_x = ax + u * rx * 0.65
            mid_y = base_y - h * 0.45
            draw_3d_tapered_tube(img, [(ax + u * rx * 0.35, base_y, 2.0), (mid_x, mid_y, 1.7), (tip_x, tip_y, 1.5)], pal5)
            # 触手尖端发亮小圆球
            _ellipse(img, tip_x, tip_y, 2.0, 2.0, lambda x, y, nx, ny: pal5[4] if (nx + ny) < 0 else pal5[3])

    def draw_clownfish(img: Image.Image, fx: int, fy: int, facing: int = 1, scale: float = 1.0) -> None:
        """鲜橙白条纹小丑鱼（橘红身 + 洁白双竖纹 + 小尾鳍 + 黑眼！）"""
        s = scale
        rx = max(4, int(round(5.5 * s)))
        ry = max(2, int(round(3.2 * s)))
        # 尾鳍
        tx = fx - facing * (rx + 2)
        for dy in range(-2, 3):
            put(img, tx, fy + dy, PAL["lava_l"])
            put(img, tx - facing, fy + dy, PAL["ivory_h"] if abs(dy) == 2 else PAL["lava_m"])
        # 鱼身 + 经典洁白双条纹
        def fish_fn(x: int, y: int, nx: float, ny: float) -> RGBA:
            stripe = (abs(nx - 0.15 * facing) < 0.18) or (abs(nx + 0.45 * facing) < 0.16)
            if stripe:
                return PAL["snow"] if ny < 0.2 else PAL["ivory_h"]
            return PAL["lava_l"] if ny < 0.1 else PAL["lava_m"]

        _ellipse(img, fx, fy, rx, ry, fish_fn)
        # 鱼眼
        put(img, int(round(fx + facing * (rx - 2))), fy - 1, PAL["obs_d"])

    # S1: 单株海葵（礁石上摇曳的饱满玫瑰粉海葵）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_sea_rock_base(s1, CX, CY + 8, 22, 10, 10, seed=61)
    draw_anemone(s1, CX, CY + 2, rx=14, h=18, pal5=ANEM_ROSE, seed=1)

    # S2: 彩色海葵丛（玫瑰粉、暖金、丁香紫三株多彩海葵聚落）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_sea_rock_base(s2, CX, CY + 10, 36, 15, 13, seed=62)
    draw_anemone(s2, CX - 18, CY + 6, rx=13, h=16, pal5=ANEM_GOLD, seed=2)
    draw_anemone(s2, CX + 18, CY + 6, rx=13, h=17, pal5=ANEM_LILAC, seed=3)
    draw_anemone(s2, CX, CY + 2, rx=16, h=22, pal5=ANEM_ROSE, seed=4)

    # S3: 小丑鱼出没（海葵丛扩大 + 鲜亮橘白条纹小丑鱼探头游弋！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_sea_rock_base(s3, CX, CY + 10, 46, 18, 15, seed=63)
    draw_anemone(s3, CX - 26, CY + 6, rx=14, h=18, pal5=ANEM_TEAL, seed=5)
    draw_anemone(s3, CX + 26, CY + 6, rx=14, h=18, pal5=ANEM_GOLD, seed=6)
    draw_anemone(s3, CX - 6, CY, rx=17, h=24, pal5=ANEM_ROSE, seed=7)
    draw_anemone(s3, CX + 12, CY + 10, rx=12, h=15, pal5=ANEM_LILAC, seed=8)
    draw_clownfish(s3, CX - 16, CY - 14, facing=1, scale=1.05)
    draw_clownfish(s3, CX + 20, CY - 10, facing=-1, scale=0.95)
    draw_clownfish(s3, CX + 2, CY + 4, facing=1, scale=0.85)

    # S4: 彩色海葵大城（8 株绚丽荧光海葵遍布整座珊瑚礁丘 + 6 条鲜亮小丑鱼游弋穿梭 + 珍珠气泡！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _draw_sea_rock_base(s4, CX, CY + 12, 60, 24, 18, seed=64)
    # 后排高大主海葵群
    draw_anemone(s4, CX - 36, CY + 2, rx=15, h=22, pal5=ANEM_LILAC, seed=11)
    draw_anemone(s4, CX + 36, CY + 2, rx=15, h=22, pal5=ANEM_TEAL, seed=12)
    draw_anemone(s4, CX - 12, CY - 6, rx=20, h=30, pal5=ANEM_ROSE, seed=13)
    draw_anemone(s4, CX + 16, CY - 4, rx=18, h=26, pal5=ANEM_GOLD, seed=14)
    # 前排错落小海葵
    draw_anemone(s4, CX - 46, CY + 14, rx=12, h=14, pal5=ANEM_TANG, seed=15)
    draw_anemone(s4, CX - 18, CY + 16, rx=14, h=16, pal5=ANEM_TEAL, seed=16)
    draw_anemone(s4, CX + 10, CY + 18, rx=14, h=16, pal5=ANEM_LILAC, seed=17)
    draw_anemone(s4, CX + 42, CY + 14, rx=13, h=15, pal5=ANEM_ROSE, seed=18)
    # 6 条活泼游弋的橘白条纹小丑鱼群！
    clown_specs = [
        (-28, -22, 1, 1.05),
        (6, -30, -1, 1.12),
        (34, -20, -1, 1.00),
        (-36, 4, 1, 0.90),
        (0, 6, 1, 0.95),
        (28, 8, -1, 0.88),
    ]
    for fx, fy, face, sc in clown_specs:
        draw_clownfish(s4, CX + fx, CY + fy, facing=face, scale=sc)
    # 珍珠小气泡（垂直高度紧贴海葵与小丑鱼，0 断层）
    for bx, by in ((-18, -32), (20, -28), (-42, -10), (44, -12)):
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
                {"stage": 3, "label": "小丑鱼出没", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": -6, "dy": -12, "color": "#ffb8d8"}]},
                {
                    "stage": 4,
                    "label": "彩色海葵大城",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [
                        {"dx": -12, "dy": -24, "color": "#ff9ad5"},
                        {"dx": 16, "dy": -20, "color": "#ffe89a"},
                        {"dx": 36, "dy": -12, "color": "#9cf4ff"},
                    ],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": -14, "rx": 54, "ry": 24, "count": 6, "color": "#ff8e42"},
                        {"type": "fireflies", "dx": 0, "dy": -14, "rx": 54, "ry": 24, "count": 14, "color": "#dcfdff"},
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
