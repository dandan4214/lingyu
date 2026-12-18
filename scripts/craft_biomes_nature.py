"""
灵屿 · 自然三大地貌（land 陆地 / coast 滨海 / water 纯水域）12 套旗舰奇观精绘模块
每地貌 4 套高辨识度、风格迥异、4 阶连续进化 + 终极 animFx 动效的旗舰主景：
- 🌿 陆地（land，禾夏水乡/东方治愈风）：禾夏竹林茶亭、樱丘古社、风车梯田农庄、擎天树冠木屋
- 🏖️ 滨海（coast，海岛/地中海风）：珊瑚白崖灯塔、水上高脚渔村、珍珠贝壳剧场、椰林热气球海湾
- 🌊 纯水域（water，深海浮岛秘境）：沧海浮殿、千瓣睡莲浮岛、荧光珊瑚环礁、深海潮汐星塔
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    PAL,
    draw_banner,
    draw_brazier,
    draw_canopy,
    draw_crystal,
    draw_dome,
    draw_gable_roof,
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_soft_root,
    draw_sparkle,
    draw_willow,
    put,
    save_landmark,
)

WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
IVORY_TOP = (PAL["ivory_h"], PAL["ivory_m"])
IVORY_L = (PAL["ivory_m"], PAL["ivory_d"])
IVORY_R = (PAL["ivory_d"], PAL["stone_m"])
STONE_TOP = (PAL["stone_h"], PAL["stone_l"])
STONE_L = (PAL["stone_l"], PAL["stone_m"])
STONE_R = (PAL["stone_m"], PAL["stone_d"])
LEAF5 = (PAL["leaf_d"], PAL["leaf_m"], PAL["leaf_l"], PAL["leaf_h"], PAL["leaf_p"])
SAKURA5 = (PAL["sakura_d"], PAL["sakura_m"], PAL["sakura_h"], PAL["sakura_p"], PAL["snow"])
WATER4 = (PAL["water_d"], PAL["water_m"], PAL["water_l"], PAL["water_h"])
GLASS4 = (PAL["water_m"], PAL["water_l"], PAL["water_h"], PAL["water_p"])
CORAL4 = (PAL["cloth_d"], PAL["cloth_m"], PAL["cloth_h"], PAL["sakura_h"])


def draw_bamboo_stalk(img: Image.Image, cx: int, by: int, h: int, thick: int = 2) -> None:
    for dy in range(h):
        ox = int(round(math.sin(dy * 0.14 + cx) * 0.8))
        is_node = dy > 2 and dy % 6 == 0
        for dx in range(thick):
            c = PAL["leaf_p"] if is_node else (PAL["leaf_h"] if dx == 0 else PAL["leaf_m"])
            put(img, cx + ox + dx, by - dy, c)
        if dy > h * 0.45 and dy % 5 == 0:
            side = 1 if (dy + cx) % 2 == 0 else -1
            for lx in range(1, 5):
                put(img, cx + ox + side * lx, by - dy - (lx // 2), PAL["leaf_h"] if lx < 3 else PAL["leaf_l"])


def draw_torii(img: Image.Image, cx: int, by: int, span: int = 8, h: int = 16) -> None:
    for sx in (cx - span, cx + span):
        for dy in range(h):
            put(img, sx, by - dy, PAL["cloth_h"])
            put(img, sx + 1, by - dy, PAL["cloth_d"])
    # 双层横梁与上翘飞檐
    for dx in range(-span - 4, span + 5):
        lift = 1 if abs(dx) > span + 1 else 0
        put(img, cx + dx, by - h - lift, PAL["cloth_h"])
        put(img, cx + dx, by - h + 1 - lift, PAL["cloth_m"])
        if abs(dx) <= span + 2:
            put(img, cx + dx, by - h + 4, PAL["cloth_m"])
    put(img, cx, by - h + 2, PAL["gold_h"])


def draw_palm(img: Image.Image, cx: int, by: int, lean: int = -1, height: int = 15) -> None:
    tx, ty = cx, by
    for i in range(height):
        t = i / max(1, height)
        tx = cx + int(round(lean * t * t * 6))
        ty = by - i
        put(img, tx, ty, PAL["wood_m"] if i % 2 == 0 else PAL["wood_d"])
        put(img, tx - 1, ty, PAL["wood_l"])
    for fx, fy in [(-8, -2), (-6, 2), (-4, -5), (0, -6), (4, -5), (8, -2), (6, 2), (4, 4), (-4, 4)]:
        steps = max(abs(fx), abs(fy))
        for s in range(1, steps + 1):
            u = s / steps
            px = tx + int(round(fx * u))
            py = ty + int(round(fy * u + u * u * 2.0))
            put(img, px, py, PAL["leaf_h"] if fy < 0 else (PAL["leaf_l"] if u < 0.72 else PAL["leaf_d"]))


# ============================================================================
# 🌿 陆地（land）4 套旗舰
# ============================================================================
def craft_hexia_bamboo_pavilion(pub: Path) -> dict:
    """陆地 01：禾夏竹林茶亭（《星布谷地》禾夏星系）：破土春笋 → 翠竹小径 → 飞檐竹林茶亭 → 萤火千竹圣阁"""
    W, H = 112, 120
    CX, CY = 56, 94

    # ① 破土春笋（无底座直接长在草地里）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s1, CX, CY, 11, 5, PAL["leaf_d"], PAL["leaf_m"])
    for ox, sh in ((-5, 8), (1, 11), (6, 7)):
        for dy in range(sh):
            w = max(0, 2 - dy // 4)
            for dx in range(-w, w + 1):
                put(s1, CX + ox + dx, CY - dy, PAL["leaf_p"] if dy > sh - 3 else (PAL["wood_l"] if dy % 2 == 0 else PAL["leaf_m"]))

    # ② 翠竹小径（修长翠竹丛 + 石灯笼）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for ox, bh in ((-14, 24), (-7, 30), (2, 27), (10, 32), (17, 22)):
        draw_bamboo_stalk(s2, CX + ox, CY + (ox % 3), bh, 2)
    draw_brazier(s2, CX - 2, CY + 5, lit=True)

    # ③ 飞檐竹林茶亭（双层东方飞檐茶亭隐于竹林间）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for ox, bh in ((-24, 34), (-17, 40), (16, 42), (24, 35), (-8, 38), (8, 36)):
        draw_bamboo_stalk(s3, CX + ox, CY - 4 + (ox % 4), bh, 2)
    draw_iso_box(s3, CX, CY + 2, 13, 6, 12, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 101)
    put(s3, CX - 4, CY - 4, PAL["gold_h"])
    put(s3, CX + 4, CY - 4, PAL["gold_h"])
    draw_gable_roof(s3, CX, CY - 10, 16, 8, 9, PAL["pine_l"], PAL["pine_m"], PAL["leaf_p"], upturn=True)
    draw_brazier(s3, CX - 13, CY + 9, lit=True)

    # ④ 萤火千竹圣阁（拔高双层飞檐竹阁 + 环绕千竹翠林 + 跨竹暖金纸灯笼 + 炊烟与萤火！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for ox, bh in ((-34, 42), (-27, 50), (-19, 54), (19, 56), (27, 48), (34, 40), (-11, 48), (11, 46)):
        draw_bamboo_stalk(s4, CX + ox, CY - 3 + (ox % 5), bh, 2)
    draw_iso_box(s4, CX, CY + 3, 15, 7, 13, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 101)
    draw_gable_roof(s4, CX, CY - 10, 18, 9, 9, PAL["pine_l"], PAL["pine_m"], PAL["leaf_p"], upturn=True)
    # 第二层茶阁与飞檐
    draw_iso_box(s4, CX, CY - 19, 10, 5, 11, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 102)
    put(s4, CX - 3, CY - 24, PAL["gold_h"])
    put(s4, CX + 3, CY - 24, PAL["gold_h"])
    draw_gable_roof(s4, CX, CY - 30, 14, 7, 9, PAL["pine_l"], PAL["pine_d"], PAL["gold_h"], upturn=True)
    put(s4, CX, CY - 40, PAL["gold_h"])
    for lx, ly in ((-20, CY - 22), (-12, CY - 16), (12, CY - 16), (20, CY - 22)):
        put(s4, CX + lx, ly, PAL["gold_h"])
        put(s4, CX + lx, ly + 1, PAL["cloth_h"])
    draw_brazier(s4, CX - 15, CY + 11, lit=True)
    draw_brazier(s4, CX + 15, CY + 11, lit=True)

    base_url = "/assets/landmarks/land/hexia-bamboo-pavilion"
    return save_landmark(
        pub / "land/hexia-bamboo-pavilion",
        [s1, s2, s3, s4],
        {
            "id": "hexia-bamboo-pavilion",
            "name": "禾夏竹林茶亭",
            "subtitle": "破土春笋 → 翠竹小径 → 飞檐茶亭 → 萤火千竹圣阁",
            "theme": "land",
            "medium": "land",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.25,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "破土春笋", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "翠竹小径", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "glows": [{"dx": -2, "dy": 1, "color": "#efc247"}]},
                {"stage": 3, "label": "飞檐茶亭", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -4, "color": "#fff0a0"}]},
                {
                    "stage": 4,
                    "label": "千竹圣阁",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -24, "color": "#fff0a0", "isBeacon": True}, {"dx": -15, "dy": 7, "color": "#efc247"}, {"dx": 15, "dy": 7, "color": "#efc247"}],
                    "animFx": [
                        {"type": "fireflies", "dx": 0, "dy": -20, "rx": 34, "ry": 22, "count": 10, "color": "#d8ff96"},
                        {"type": "chimney_smoke", "dx": 8, "dy": -36, "seed": 3},
                    ],
                },
            ],
        },
    )


def craft_sakura_shrine_hill(pub: Path) -> dict:
    """陆地 02：樱丘古社（v2 广域繁樱重做：中央主樱花神木大幅加高加宽，周边 7 棵大小错落樱花树随机散布到整块地皮各个点位！）"""
    W, H = 184, 146
    CX, CY = 92, 108

    def draw_sakura_tree(img: Image.Image, tx: int, ty: int, th: int, rx: int, ry: int, willow: int = 0) -> None:
        for dy in range(th):
            hw = 3 if (th > 22 and dy < th // 2) else (2 if dy < th // 2 else 1)
            for dx in range(-hw, hw + 1):
                put(img, tx + dx, ty - dy, PAL["wood_m"] if dx <= 0 else PAL["wood_d"])
        cy = ty - th - ry // 2
        draw_canopy(img, tx, cy, rx, ry, SAKURA5, tx + ty)
        if willow > 0:
            draw_willow(img, tx, cy + ry // 2, rx, max(6, rx // 2), willow, PAL["sakura_m"], PAL["sakura_h"], PAL["sakura_p"], tx)

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s1, CX, CY, 14, 6, PAL["leaf_d"], PAL["leaf_m"])
    draw_torii(s1, CX, CY, 8, 16)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sakura_tree(s2, CX - 18, CY - 6, 17, 16, 9, willow=5)
    draw_sakura_tree(s2, CX + 28, CY + 4, 12, 11, 6, willow=4)
    draw_torii(s2, CX + 4, CY + 6, 8, 16)
    draw_brazier(s2, CX - 10, CY + 8, lit=True)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sakura_tree(s3, CX - 34, CY - 10, 22, 20, 11, willow=9)
    draw_sakura_tree(s3, CX + 32, CY - 8, 18, 17, 10, willow=8)
    draw_sakura_tree(s3, CX - 48, CY + 12, 13, 12, 7, willow=5)
    draw_iso_box(s3, CX, CY - 2, 13, 6, 11, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 111)
    draw_gable_roof(s3, CX, CY - 12, 16, 8, 9, PAL["cloth_h"], PAL["cloth_m"], PAL["gold_h"], upturn=True)
    draw_torii(s3, CX, CY + 13, 9, 16)

    # ④ 漫山遍野随机散落的樱花林 + 中央极其宏伟的巨型垂枝樱花神木！
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_sakura_tree(s4, CX - 52, CY - 12, 16, 15, 8, willow=6)
    draw_sakura_tree(s4, CX + 48, CY - 16, 15, 14, 8, willow=6)
    draw_sakura_tree(s4, CX - 24, CY - 24, 14, 13, 7, willow=5)
    # 中央极其庞大的主樱花神木（高 36px，冠幅宽 80px！）
    draw_sakura_tree(s4, CX, CY - 10, 34, 40, 18, willow=18)
    draw_sakura_tree(s4, CX - 60, CY + 12, 13, 12, 7, willow=5)
    draw_sakura_tree(s4, CX + 56, CY + 10, 14, 13, 7, willow=5)
    draw_iso_box(s4, CX, CY + 2, 14, 7, 11, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 111)
    put(s4, CX - 3, CY - 3, PAL["gold_h"])
    put(s4, CX + 3, CY - 3, PAL["gold_h"])
    draw_gable_roof(s4, CX, CY - 8, 17, 8, 9, PAL["cloth_h"], PAL["cloth_m"], PAL["gold_h"], upturn=True)
    draw_torii(s4, CX, CY + 16, 10, 17)
    draw_brazier(s4, CX - 15, CY + 15, lit=True)
    draw_brazier(s4, CX + 15, CY + 15, lit=True)
    draw_sakura_tree(s4, CX - 36, CY + 22, 11, 10, 6, willow=4)
    draw_sakura_tree(s4, CX + 34, CY + 24, 12, 11, 6, willow=4)

    base_url = "/assets/landmarks/land/sakura-shrine-hill"
    return save_landmark(
        pub / "land/sakura-shrine-hill",
        [s1, s2, s3, s4],
        {
            "id": "sakura-shrine-hill",
            "name": "樱丘古社",
            "subtitle": "孤立鸟居 → 石阶小樱 → 繁樱古社 → 漫山垂樱神木林",
            "theme": "land",
            "medium": "land",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.42,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "孤立鸟居", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "石阶小樱", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "繁樱古社", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -4, "color": "#fff0a0"}]},
                {
                    "stage": 4,
                    "label": "漫山垂樱林",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -3, "color": "#fff0a0"}, {"dx": -15, "dy": 11, "color": "#efc247"}, {"dx": 15, "dy": 11, "color": "#efc247"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -28, "rx": 52, "ry": 26, "count": 16, "color": "#ffd2e0"}],
                },
            ],
        },
    )


def craft_vending_caravan(pub: Path) -> dict:
    """陆地 03：复古星海贩卖车（《星布谷地》圆润侧面露营贩卖车）：木箱杂货摊 → 复古露营贩卖车 → 遮阳棚咖啡车 → 星牌灯串流动市集"""
    W, H = 112, 112
    CX, CY = 56, 86

    def draw_wheel(img: Image.Image, wx: int, wy: int, r: int = 4) -> None:
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                d = math.hypot(dx, dy)
                if d <= r:
                    c = PAL["ivory_h"] if d <= 1.5 else (PAL["stone_m"] if d <= 2.4 else PAL["obs_d"])
                    put(img, wx + dx, wy + dy, c)

    def draw_camper_van(img: Image.Image, vx: int, vy: int, awning: bool = False, roof_star: bool = False) -> None:
        # 复古露营贩卖车（清晰的圆润3/4侧面造型：白顶+薄荷青车身+大挡风玻璃+双圆黑轮胎）
        # 车身范围: x in [-20..20], y in [vy-22 .. vy-2]
        for dy in range(20):
            y = vy - 2 - dy
            # 顶部与车头做圆角收口
            x_l = -20 + (2 if dy >= 17 else (1 if dy >= 15 else 0))
            x_r = 20 - (4 if dy >= 17 else (2 if dy >= 14 else (1 if dy >= 11 else 0)))
            for dx in range(x_l, x_r + 1):
                if dy >= 12:
                    c = PAL["snow"] if dy >= 18 else (PAL["ivory_h"] if dx < 12 else PAL["ivory_m"])
                elif dy == 11:
                    c = PAL["gold_h"]  # 车身精致腰线
                elif dy <= 1:
                    c = PAL["stone_m"]  # 底部银色保险杠
                else:
                    c = PAL["water_h"] if dx < -14 else (PAL["water_l"] if dx < 14 else PAL["water_m"])
                put(img, vx + dx, y, c)

        # 右侧大块驾驶室挡风玻璃（蓝青高光）
        for dy in range(12, 18):
            x_end = 18 - (2 if dy >= 16 else 0)
            for dx in range(10, x_end):
                c = PAL["tech_h"] if (dx - dy) % 5 == 0 else PAL["water_p"]
                put(img, vx + dx, vy - 2 - dy, c)

        # 车头暖黄大灯
        for dy in (4, 5, 6):
            put(img, vx + 20, vy - 2 - dy, PAL["gold_h"])
            put(img, vx + 19, vy - 2 - dy, PAL["gold_l"])

        # 侧边售卖大窗口 + 柜台木板
        for dy in range(11, 18):
            for dx in range(-14, 6):
                c = PAL["wood_d"] if dy == 11 else (PAL["gold_h"] if (dy == 16 and dx % 4 == 0) else PAL["wood_m"])
                put(img, vx + dx, vy - 2 - dy, c)
        # 柜台外翻木板 + 饮料瓶
        for dx in range(-15, 7):
            put(img, vx + dx, vy - 12, PAL["wood_h"])
            put(img, vx + dx, vy - 11, PAL["wood_l"])
        for bx, bc in ((-11, PAL["cloth_h"]), (-7, PAL["leaf_h"]), (-2, PAL["sakura_h"]), (3, PAL["gold_h"])):
            put(img, vx + bx, vy - 13, bc)
            put(img, vx + bx, vy - 14, bc)

        # 清晰的双圆车轮（带轮毂与轮拱阴影）
        draw_wheel(img, vx - 11, vy - 1, r=4)
        draw_wheel(img, vx + 11, vy - 1, r=4)

        if awning:
            # 侧开红白条纹遮阳棚（紧紧贴合窗口上沿，向外斜伸）
            for row in range(5):
                for dx in range(-16, 8):
                    stripe = ((dx + 20) // 3) % 2 == 0
                    c = PAL["cloth_h"] if stripe else PAL["snow"]
                    if row == 4:
                        c = PAL["cloth_m"] if stripe else PAL["ivory_d"]
                    put(img, vx + dx, vy - 20 + row, c)

        if roof_star:
            # 车顶居中支架 + 发光金色大五角星招牌（严丝合缝居中于车顶！）
            for dy in range(4):
                put(img, vx - 2, vy - 22 - dy, PAL["wood_d"])
                put(img, vx + 2, vy - 22 - dy, PAL["wood_d"])
            for dx in range(-8, 9):
                put(img, vx + dx, vy - 25, PAL["wood_m"])
            # 发光大五角星
            draw_sparkle(img, vx, vy - 31, PAL["gold_h"], PAL["gold_l"])
            for dy in range(-2, 3):
                for dx in range(-2, 3):
                    if abs(dx) + abs(dy) <= 2:
                        put(img, vx + dx, vy - 31 + dy, PAL["gold_h"])

    # ① 木箱杂货小摊（草地上的迷你木柜台+红白小棚）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s1, CX, CY + 1, 14, 5, PAL["leaf_d"], PAL["leaf_m"])
    draw_iso_box(s1, CX, CY, 10, 5, 7, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 121)
    for sx in (-8, 8):
        for dy in range(10):
            put(s1, CX + sx, CY - 7 - dy, PAL["wood_m"])
    for dx in range(-10, 11):
        c = PAL["cloth_h"] if ((dx + 12) // 3) % 2 == 0 else PAL["snow"]
        put(s1, CX + dx, CY - 17, c)
        put(s1, CX + dx, CY - 16, c)
    put(s1, CX - 3, CY - 8, PAL["cloth_h"])
    put(s1, CX + 2, CY - 8, PAL["gold_h"])

    # ② 复古露营贩卖车（干净完整的薄荷白顶小巴，一眼认出是车！）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s2, CX, CY + 2, 23, 6, PAL["leaf_d"], PAL["leaf_m"])
    draw_camper_van(s2, CX, CY + 1, awning=False, roof_star=False)

    # ③ 条纹遮阳咖啡车（展开红白遮阳棚 + 地面旁摆设露天遮阳伞桌椅）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_soft_root(s3, CX, CY + 3, 30, 8, PAL["leaf_d"], PAL["leaf_m"])
    draw_camper_van(s3, CX - 6, CY + 1, awning=True, roof_star=False)
    # 右侧地面露天圆桌与花伞（牢牢立在地面上，绝不悬空！）
    for dy in range(12):
        put(s3, CX + 23, CY + 3 - dy, PAL["wood_d"])
    for dx in range(-4, 5):
        put(s3, CX + 23 + dx, CY - 2, PAL["wood_h"])
    for dx in range(-8, 9):
        lift = abs(dx) // 3
        c = PAL["sakura_h"] if ((dx + 10) // 3) % 2 == 0 else PAL["snow"]
        put(s3, CX + 23 + dx, CY - 11 + lift, c)
        put(s3, CX + 23 + dx, CY - 10 + lift, c)

    # ④ 星海流动百货市集（车顶居中大星招牌 + 串灯立柱 + 左侧花篮与黑板菜单）
    s4 = s3.copy()
    draw_camper_van(s4, CX - 6, CY + 1, awning=True, roof_star=True)
    # 左侧木质菜单牌与花盆
    draw_iso_box(s4, CX - 32, CY + 3, 4, 2, 5, (PAL["leaf_h"], PAL["leaf_l"]), WOOD_L, WOOD_R, PAL["wood_d"], 129)
    put(s4, CX - 33, CY - 3, PAL["sakura_h"])
    put(s4, CX - 31, CY - 3, PAL["gold_h"])
    # 右侧灯柱与从车顶连到灯柱的暖金彩灯串
    for dy in range(24):
        put(s4, CX + 33, CY + 3 - dy, PAL["wood_d"])
    put(s4, CX + 33, CY - 22, PAL["gold_h"])
    for i in range(1, 9):
        u = i / 9.0
        lx = int(round((CX + 12) + (21) * u))
        ly = int(round((CY - 19) + math.sin(u * math.pi) * 4))
        put(s4, lx, ly, PAL["gold_h"] if i % 2 == 0 else PAL["sakura_h"])

    base_url = "/assets/landmarks/land/vending-caravan"
    return save_landmark(
        pub / "land/vending-caravan",
        [s1, s2, s3, s4],
        {
            "id": "vending-caravan",
            "name": "复古星海贩卖车",
            "subtitle": "木箱杂货摊 → 复古露营车 → 遮阳咖啡车 → 星牌流动市集",
            "theme": "land",
            "medium": "land",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.25,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "木箱杂货摊", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "复古露营车", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "遮阳咖啡车", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": -6, "dy": -12, "color": "#fff0a0"}]},
                {
                    "stage": 4,
                    "label": "星海流动市集",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": -6, "dy": -31, "color": "#fff0a0", "isBeacon": True}, {"dx": 33, "dy": -22, "color": "#efc247"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -12, "rx": 32, "ry": 14, "count": 9, "color": "#fff0a0"}],
                },
            ],
        },
    )


def craft_terraced_rice_mill(pub: Path) -> dict:
    """陆地 04：元阳水化梯田（v3 深化：顺应真实地形等高线的元阳水田+土地描边+绿麦交错，配合实机 terrainOverlay 整块地皮联动水化梯田！）"""
    W, H = 116, 118
    CX, CY = 58, 92

    def draw_waterwheel(img: Image.Image, wx: int, wy: int, r: int = 8) -> None:
        for deg in range(0, 360, 12):
            rad = math.radians(deg)
            x = wx + int(round(math.cos(rad) * r * 0.68))
            y = wy + int(round(math.sin(rad) * r))
            put(img, x, y, PAL["wood_h"] if deg < 180 else PAL["wood_d"])
            put(img, x + 1, y, PAL["wood_m"])
        for deg in (0, 60, 120, 180, 240, 300):
            rad = math.radians(deg)
            draw_line(img, wx, wy, wx + int(round(math.cos(rad) * r * 0.68)), wy + int(round(math.sin(rad) * r)), PAL["wood_l"])
        put(img, wx, wy, PAL["gold_h"])
        for sx in (-3, 0, 3):
            put(img, wx + sx, wy + r, PAL["water_p"])

    def draw_yuanyang_contour_hill(img: Image.Image, cx: int, cy: int, rad_x: int, rad_y: int, num_bands: int, show_wheat: bool = True) -> None:
        # 用真实连续 2D 有机山坡高度场生成等高线梯田：
        # 每一层自动水化或种绿麦，外围自动生成土地+草埂描边（完全复刻元阳梯田例片逻辑！）
        def hill_h(dx: int, dy: int) -> float:
            nx = dx / max(1, rad_x)
            ny = dy / max(1, rad_y)
            # 双山脊有机起伏地形（左后高、右前低，带自然 S 弯山谷）
            ridge1 = math.exp(-((nx + 0.25) ** 2 * 1.4 + (ny + 0.35) ** 2 * 1.8))
            ridge2 = 0.68 * math.exp(-((nx - 0.38) ** 2 * 1.9 + (ny - 0.05) ** 2 * 2.1))
            swirl = math.sin(nx * 3.8 + ny * 2.2) * 0.12 + math.cos(nx * 2.4 - ny * 3.1) * 0.08
            return max(0.0, (ridge1 + ridge2 + swirl) * num_bands)

        # 从后往前扫描，每层等高线抬高 2px，呈现清晰立体的等高线层叠！
        for dy in range(-rad_y, rad_y + 1):
            for dx in range(-rad_x, rad_x + 1):
                # 有机不规则外轮廓（绝非死板椭圆！）
                ang = math.atan2(dy / max(1, rad_y), dx / max(1, rad_x))
                edge_r = 1.0 + 0.14 * math.sin(ang * 3 + 0.7) + 0.09 * math.cos(ang * 5 - 0.4)
                d_norm = math.hypot(dx / max(1, rad_x), dy / max(1, rad_y)) / edge_r
                if d_norm > 1.0:
                    continue
                hv = hill_h(dx, dy)
                band = int(math.floor(hv))
                if band <= 0 and d_norm > 0.85:
                    continue
                b_r = int(math.floor(hill_h(dx + 1, dy)))
                b_d = int(math.floor(hill_h(dx, dy + 1)))
                b_l = int(math.floor(hill_h(dx - 1, dy)))
                b_u = int(math.floor(hill_h(dx, dy - 1)))
                is_dike = (band != b_r) or (band != b_d) or (band != b_l) or (band != b_u) or (d_norm > 0.94)
                elev = band * 2
                py = cy + dy - elev
                px = cx + dx
                if is_dike:
                    # 精致 1px 土地+草埂描边，把 75% 视觉面积留给清澈水田与翠绿麦浪（精准复刻元阳例片！）
                    c = PAL["wood_m"] if (band > b_d or band > b_r) else PAL["leaf_m"]
                    put(img, px, py, c)
                    if band > b_d:
                        put(img, px, py + 1, PAL["wood_d"])
                else:
                    # 按等高线层自然交替：清澈水化镜面梯田 vs 翠绿麦苗/稻田
                    is_water = (band % 3) != 1 or not show_wheat
                    if is_water:
                        shimmer = ((dx + dy * 2) % 7) == 0
                        c = PAL["water_p"] if shimmer else (PAL["water_h"] if (dx + band * 3) < 6 else PAL["water_l"])
                    else:
                        stalk = ((dx + dy) % 3) == 0
                        c = PAL["leaf_p"] if stalk else (PAL["leaf_h"] if dx < 6 else PAL["leaf_l"])
                    put(img, px, py, c)

    def draw_hillside_hut(img: Image.Image, mx: int, my: int, with_wheel: bool = True) -> None:
        draw_iso_box(img, mx, my, 7, 4, 7, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 138)
        put(img, mx - 2, my - 3, PAL["gold_h"])
        put(img, mx + 2, my - 3, PAL["gold_h"])
        draw_gable_roof(img, mx, my - 7, 9, 5, 6, PAL["pine_l"], PAL["pine_d"], PAL["ivory_h"], upturn=True)
        if with_wheel:
            draw_waterwheel(img, mx - 10, my - 2, r=7)

    def draw_peak_terraces(img: Image.Image, cx: int, cy: int, layers: int, max_rx: int, max_ry: int, step_h: int = 3) -> int:
        """在上一版轻盈草水梯田基础上，把中心几圈草水田逐层抬高（薄草埂+清澈水镜面+翠绿稻田，无厚棕土堆！），自然隆起成中心山顶！"""
        for k in range(layers):
            t = k / max(1, layers)
            rx = max(9, int(round(max_rx * (1.0 - t * 0.72))))
            ry = max(5, int(round(max_ry * (1.0 - t * 0.72))))
            ly = cy + 6 - k * step_h
            # 极薄 2px 翠绿草埂台壁（绝不堆棕色大土山！）
            for dz in range(1, step_h):
                for dy in range(-ry, ry + 1):
                    for dx in range(-rx, rx + 1):
                        d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                        if d <= 1.0 and dy >= 0:
                            c = PAL["leaf_d"] if dx > 0 else PAL["leaf_m"]
                            put(img, cx + dx, ly + dy + dz, c)
            # 顶面：清澈天空蓝水镜梯田与翠绿稻浪交替，仅 1px 细草埂描边！
            is_water = (k % 2 == 0)
            for dy in range(-ry, ry + 1):
                for dx in range(-rx, rx + 1):
                    d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                    if d <= 1.0:
                        if d > 0.90:
                            c = PAL["leaf_h"] if dy < 0 else PAL["leaf_m"]
                        elif is_water:
                            shimmer = ((dx + dy * 2 + k) % 7 == 0)
                            c = PAL["water_p"] if shimmer else (PAL["water_h"] if dx < 4 else PAL["water_l"])
                        else:
                            stalk = ((dx + dy) % 3 == 0)
                            c = PAL["leaf_p"] if stalk else (PAL["leaf_h"] if dx < 4 else PAL["leaf_l"])
                        put(img, cx + dx, ly + dy, c)
        return cy + 6 - (layers - 1) * step_h

    # ① 初阶：中心微微抬高 2 层草水梯田 + 引水竹闸
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top1 = draw_peak_terraces(s1, CX, CY, layers=2, max_rx=22, max_ry=10, step_h=3)
    for sx in (-4, 4):
        for dy in range(7):
            put(s1, CX + sx, top1 - dy, PAL["wood_m"])
    draw_line(s1, CX - 5, top1 - 7, CX + 5, top1 - 7, PAL["wood_h"])

    # ② 二阶：3 层轻盈抬高的中心草水田 + 木水车
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top2 = draw_peak_terraces(s2, CX, CY, layers=3, max_rx=30, max_ry=13, step_h=3)
    draw_waterwheel(s2, CX - 4, top2 - 4, r=8)
    draw_bamboo_stalk(s2, CX + 9, top2, 14, 1)

    # ③ 三阶：4 层逐级抬高的草水梯田山顶 + 青瓦水房与水车
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top3 = draw_peak_terraces(s3, CX, CY + 2, layers=4, max_rx=38, max_ry=16, step_h=3)
    draw_bamboo_stalk(s3, CX + 13, top3 + 2, 18, 1)
    draw_iso_box(s3, CX + 1, top3, 9, 4, 8, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 133)
    put(s3, CX - 2, top3 - 4, PAL["gold_h"])
    put(s3, CX + 4, top3 - 4, PAL["gold_h"])
    draw_gable_roof(s3, CX + 1, top3 - 8, 12, 5, 6, PAL["pine_l"], PAL["pine_d"], PAL["ivory_h"], upturn=True)
    draw_waterwheel(s3, CX - 10, top3 - 1, r=9)

    # ④ 四阶：5 层逐层抬高的中心草水山顶梯田 + 峰顶重檐青瓦水房与翠竹大水车（自然融入整块元阳水化梯田！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top4 = draw_peak_terraces(s4, CX, CY + 2, layers=5, max_rx=46, max_ry=19, step_h=3)
    draw_bamboo_stalk(s4, CX + 15, top4 + 2, 22, 2)
    draw_bamboo_stalk(s4, CX - 16, top4 + 3, 18, 1)
    draw_iso_box(s4, CX + 2, top4, 10, 5, 9, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 134)
    put(s4, CX - 2, top4 - 4, PAL["gold_h"])
    put(s4, CX + 5, top4 - 4, PAL["gold_h"])
    draw_gable_roof(s4, CX + 2, top4 - 9, 13, 6, 6, PAL["pine_l"], PAL["pine_d"], PAL["gold_h"], upturn=True)
    draw_iso_box(s4, CX + 2, top4 - 15, 7, 3, 6, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 135)
    put(s4, CX + 2, top4 - 18, PAL["gold_h"])
    draw_gable_roof(s4, CX + 2, top4 - 21, 9, 4, 5, PAL["pine_l"], PAL["pine_d"], PAL["gold_h"], upturn=True)
    draw_waterwheel(s4, CX - 12, top4 + 2, r=10)
    for lx, ly in ((-24, CY + 10), (24, CY + 10)):
        for dy in range(6):
            put(s4, CX + lx, ly - dy, PAL["wood_d"])
        put(s4, CX + lx, ly - 6, PAL["gold_h"])
        put(s4, CX + lx, ly - 5, PAL["cloth_h"])

    base_url = "/assets/landmarks/land/terraced-rice-mill"
    return save_landmark(
        pub / "land/terraced-rice-mill",
        [s1, s2, s3, s4],
        {
            "id": "terraced-rice-mill",
            "name": "元阳水化梯田",
            "subtitle": "蜿蜒秧田 → 等高线水车 → 山脊水房梯田 → 九层云雾元阳梯田",
            "theme": "land",
            "medium": "land",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.27,
            "groundShadow": "none",
            "terrainOverlay": "rice_terraces",
            "stages": [
                {"stage": 1, "label": "蜿蜒秧田", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "等高水车田", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "山脊水房田", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "animFx": [{"type": "chimney_smoke", "dx": 14, "dy": -22, "seed": 2}]},
                {
                    "stage": 4,
                    "label": "元阳云雾梯田",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 17, "dy": -10, "color": "#fff0a0"}, {"dx": -12, "dy": -22, "color": "#fff0a0"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 17, "dy": -18, "seed": 2},
                        {"type": "chimney_smoke", "dx": -12, "dy": -30, "seed": 7},
                        {"type": "fireflies", "dx": 0, "dy": -10, "rx": 38, "ry": 18, "count": 12, "color": "#fff0a0"},
                    ],
                },
            ],
        },
    )


# ============================================================================
# 🏖️ 滨海（coast）4 套旗舰
# ============================================================================
def craft_coral_lighthouse(pub: Path) -> dict:
    """滨海 01：珊瑚白崖灯塔（v2 丰富精修：海崖叠石与礁石白浪 + 粗壮红白螺旋灯塔 + 金色观测露台 + 红顶守塔人小屋 + 暖灯与海鸥，告别太素！）"""
    W, H = 136, 134
    CX, CY = 68, 106

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_dome(s1, CX, CY + 2, 16, 8, (PAL["stone_d"], PAL["stone_m"], PAL["stone_l"], PAL["ivory_h"]))
    draw_iso_box(s1, CX, CY - 4, 8, 4, 7, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 201)
    draw_brazier(s1, CX, CY - 12, lit=True)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_dome(s2, CX, CY + 2, 18, 9, (PAL["stone_d"], PAL["stone_m"], PAL["stone_l"], PAL["ivory_h"]))
    draw_iso_box(s2, CX, CY - 5, 10, 5, 16, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 202)
    draw_gable_roof(s2, CX, CY - 21, 12, 6, 7, PAL["cloth_h"], PAL["cloth_m"], PAL["ivory_h"])
    put(s2, CX, CY - 12, PAL["gold_h"])

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 层次丰富的白崖礁石基座 + 浪花
    draw_dome(s3, CX, CY + 3, 24, 10, (PAL["stone_d"], PAL["stone_m"], PAL["ivory_d"], PAL["ivory_h"]))
    draw_dome(s3, CX - 18, CY + 6, 10, 5, (PAL["stone_d"], PAL["stone_m"], PAL["stone_l"], PAL["ivory_h"]))
    draw_iso_box(s3, CX + 4, CY - 4, 14, 7, 8, STONE_TOP, STONE_L, STONE_R, PAL["stone_d"], 201)
    for idx, y_off in enumerate((12, 22, 32, 42)):
        is_red = idx % 2 == 1
        top_p = (PAL["cloth_h"], PAL["cloth_m"]) if is_red else IVORY_TOP
        l_p = (PAL["cloth_h"], PAL["cloth_m"]) if is_red else IVORY_L
        r_p = (PAL["cloth_m"], PAL["cloth_d"]) if is_red else IVORY_R
        draw_iso_box(s3, CX + 4, CY - y_off, max(6, 11 - idx), max(3, 5 - idx // 2), 10, top_p, l_p, r_p, PAL["stone_d"], 203 + idx)
        put(s3, CX + 4, CY - y_off - 4, PAL["gold_h"] if idx % 2 == 0 else PAL["water_d"])
    # 金色环廊观测台 + 晶莹灯室 + 红圆顶（严密向下扣合进灯室，彻底零缝隙！）
    draw_iso_box(s3, CX + 4, CY - 50, 9, 4, 3, (PAL["gold_h"], PAL["gold_l"]), (PAL["gold_l"], PAL["gold_m"]), (PAL["gold_m"], PAL["gold_d"]), PAL["gold_d"], 208)
    draw_iso_box(s3, CX + 4, CY - 53, 6, 3, 8, (PAL["gold_h"], PAL["snow"]), (PAL["gold_h"], PAL["gold_l"]), (PAL["gold_l"], PAL["gold_m"]), PAL["gold_d"], 209)
    draw_dome(s3, CX + 4, CY - 60, 7, 6, (PAL["cloth_d"], PAL["cloth_m"], PAL["cloth_h"], PAL["ivory_h"]), rim=PAL["gold_h"], finial=PAL["gold_h"])

    s4 = s3.copy()
    # 丰富的守塔人红顶白墙小屋 + 温暖门灯 + 石阶 + 椰树 + 漂浮彩旗与白海鸥
    draw_iso_box(s4, CX - 19, CY + 2, 11, 6, 11, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 210)
    draw_gable_roof(s4, CX - 19, CY - 9, 13, 7, 8, PAL["cloth_h"], PAL["cloth_d"], PAL["ivory_h"])
    for wx in (-23, -19, -15):
        put(s4, CX + wx, CY - 3, PAL["gold_h"])
        put(s4, CX + wx, CY - 4, PAL["snow"])
    # 另一侧小库房+灯杆+棕榈
    draw_iso_box(s4, CX + 24, CY + 5, 7, 4, 7, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 211)
    draw_gable_roof(s4, CX + 24, CY - 2, 8, 5, 5, PAL["water_m"], PAL["water_d"], PAL["water_h"])
    draw_brazier(s4, CX - 6, CY + 10, lit=True)
    draw_palm(s4, CX - 34, CY + 4, -1, 16)
    draw_palm(s4, CX + 34, CY + 4, 1, 15)
    # 盘旋白海鸥
    for gx, gy in ((-24, -44), (26, -50), (18, -36)):
        put(s4, CX + gx - 1, CY + gy, PAL["snow"])
        put(s4, CX + gx, CY + gy + 1, PAL["ivory_h"])
        put(s4, CX + gx + 1, CY + gy, PAL["snow"])

    base_url = "/assets/landmarks/coast/coral-lighthouse"
    return save_landmark(
        pub / "coast/coral-lighthouse",
        [s1, s2, s3, s4],
        {
            "id": "coral-lighthouse",
            "name": "珊瑚白崖灯塔",
            "subtitle": "海蚀礁石标 → 石砌小灯屋 → 红白海角灯塔 → 星海双环领航塔",
            "theme": "coast",
            "medium": "coast",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.23,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "礁石灯标", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "海角灯屋", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "红白灯塔", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -52, "color": "#fff0a0", "isBeacon": True}]},
                {
                    "stage": 4,
                    "label": "星海领航塔",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -52, "color": "#fff0a0", "isBeacon": True}, {"dx": -19, "dy": -2, "color": "#fff0a0"}],
                    "animFx": [
                        {"type": "drifting_clouds", "dx": 0, "dy": -52, "span": 44, "count": 3},
                    ],
                },
            ],
        },
    )


def craft_stilt_fishing_village(pub: Path) -> dict:
    """滨海 02：水上高脚渔村（散落木屋无大底座）：孤立木栈道 → 双间高脚屋 → 连廊渔村 → 不夜灯笼海港"""
    W, H = 112, 108
    CX, CY = 56, 80

    def draw_stilt_hut(img: Image.Image, hx: int, hy: int, rx: int, h: int, blue_roof: bool = False) -> None:
        # 木桩高脚支撑
        for sx in (hx - rx + 2, hx + rx - 2):
            for dy in range(6):
                put(img, sx, hy - dy, PAL["wood_d"])
        draw_iso_box(img, hx, hy - 5, rx, max(3, rx // 2), h, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], hx)
        if blue_roof:
            draw_gable_roof(img, hx, hy - 5 - h, rx + 2, max(4, rx // 2 + 1), 6, PAL["water_l"], PAL["water_d"], PAL["water_p"])
        else:
            draw_gable_roof(img, hx, hy - 5 - h, rx + 2, max(4, rx // 2 + 1), 6, PAL["cloth_h"], PAL["cloth_m"], PAL["ivory_h"])
        put(img, hx, hy - 5 - h // 2, PAL["gold_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s1, CX, CY, 13, 6, 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 221)
    draw_brazier(s1, CX - 6, CY - 2, lit=True)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_stilt_hut(s2, CX - 10, CY, 7, 8, blue_roof=True)
    draw_stilt_hut(s2, CX + 11, CY + 3, 6, 7, blue_roof=False)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_stilt_hut(s3, CX - 16, CY - 6, 8, 9, blue_roof=True)
    draw_stilt_hut(s3, CX + 12, CY - 5, 8, 10, blue_roof=False)
    draw_stilt_hut(s3, CX - 2, CY + 6, 7, 8, blue_roof=True)
    draw_stilt_hut(s3, CX + 22, CY + 6, 6, 7, blue_roof=False)
    draw_palm(s3, CX - 29, CY + 2, -1, 15)

    s4 = s3.copy()
    draw_stilt_hut(s4, CX - 25, CY + 8, 6, 8, blue_roof=False)
    draw_stilt_hut(s4, CX + 2, CY - 14, 9, 13, blue_roof=True)
    draw_palm(s4, CX + 31, CY - 4, 1, 15)
    for lx in (-18, -8, 2, 12, 22):
        put(s4, CX + lx, CY + 2, PAL["gold_h"])
        put(s4, CX + lx, CY + 3, PAL["cloth_h"])

    base_url = "/assets/landmarks/coast/stilt-fishing-village"
    return save_landmark(
        pub / "coast/stilt-fishing-village",
        [s1, s2, s3, s4],
        {
            "id": "stilt-fishing-village",
            "name": "水上高脚渔村",
            "subtitle": "孤立木栈道 → 双间高脚屋 → 连廊渔村 → 不夜灯笼海港",
            "theme": "coast",
            "medium": "coast",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.26,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "海畔栈道", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "双间高脚屋", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "连廊渔村", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "animFx": [{"type": "chimney_smoke", "dx": 12, "dy": -22, "seed": 2}]},
                {
                    "stage": 4,
                    "label": "灯笼海港",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 2, "dy": -24, "color": "#fff0a0"}, {"dx": -10, "dy": 2, "color": "#efc247"}, {"dx": 12, "dy": 2, "color": "#efc247"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 12, "dy": -22, "seed": 2},
                        {"type": "chimney_smoke", "dx": -16, "dy": -21, "seed": 7},
                        {"type": "fireflies", "dx": 0, "dy": -4, "rx": 32, "ry": 12, "count": 8, "color": "#ffdf80"},
                    ],
                },
            ],
        },
    )


def craft_shell_amphitheater(pub: Path) -> dict:
    """滨海 03：珍珠贝壳剧场：沙滩巨贝壳 → 珊瑚石阶池 → 珍珠贝壳剧场 → 星潮荧光音乐殿"""
    W, H = 108, 108
    CX, CY = 54, 80
    PEARL4 = (PAL["ivory_d"], PAL["sakura_h"], PAL["ivory_h"], PAL["snow"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_dome(s1, CX, CY, 11, 9, PEARL4, rim=PAL["sakura_m"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s2, CX, CY + 2, 18, 9, WATER4, PAL["ivory_h"], PAL["sand_l"])
    draw_dome(s2, CX, CY - 6, 14, 12, PEARL4, rim=PAL["sakura_m"], finial=PAL["gold_h"])

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s3, CX, CY + 3, 24, 12, WATER4, PAL["ivory_h"], PAL["sand_l"])
    draw_dome(s3, CX - 16, CY - 4, 10, 9, PEARL4, rim=PAL["sakura_m"])
    draw_dome(s3, CX + 16, CY - 4, 10, 9, PEARL4, rim=PAL["sakura_m"])
    draw_dome(s3, CX, CY - 8, 20, 18, PEARL4, rim=PAL["gold_l"], finial=PAL["gold_h"])

    s4 = s3.copy()
    draw_crystal(s4, CX - 26, CY + 5, 10, 3, CORAL4)
    draw_crystal(s4, CX + 26, CY + 5, 10, 3, CORAL4)
    draw_sparkle(s4, CX, CY - 30, PAL["tech_h"], PAL["sakura_p"])

    base_url = "/assets/landmarks/coast/shell-amphitheater"
    return save_landmark(
        pub / "coast/shell-amphitheater",
        [s1, s2, s3, s4],
        {
            "id": "shell-amphitheater",
            "name": "珍珠贝壳剧场",
            "subtitle": "沙滩巨贝壳 → 珊瑚石阶池 → 珍珠贝壳剧场 → 星潮荧光音乐殿",
            "theme": "coast",
            "medium": "coast",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.25,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "沙滩巨贝", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "珊瑚水阶", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "贝壳剧场", "minRichness": 0.58, "src": f"{base_url}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "星潮音乐殿",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -18, "color": "#dcfdff", "isBeacon": True}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 4, "rx": 24, "ry": 10, "count": 5, "color": "#ff9e52"},
                    ],
                },
            ],
        },
    )


def craft_pirate_shipwreck_cove(pub: Path) -> dict:
    """滨海 04：搁浅巨型涡轮蒸汽轮船（v2 大尺度重做：告别小帆船！改为红黑钢壳巨型蒸汽轮船/涡轮船，带多层白舱、暖光舷窗、双红黑烟囱与黄铜涡轮螺旋桨！）"""
    W, H = 164, 134
    CX, CY = 82, 100

    def draw_steamer_hull(img: Image.Image, sx: int, sy: int, half_len: int, h: int) -> None:
        for dy in range(h):
            t = dy / max(1, h - 1)
            span = int(round(half_len * (0.76 + 0.24 * t)))
            for dx in range(-span, span + 1):
                lift = int(round((dx / max(1, span)) * 6)) + (3 if dx > span - 6 else 0)
                if dy < h // 3:
                    c = PAL["cloth_m"] if dx < 0 else PAL["cloth_d"]  # 船底防锈深红
                elif dy < h - 2:
                    c = PAL["obs_l"] if dx < 0 else PAL["obs_d"]      # 钢铁黑船身
                else:
                    c = PAL["ivory_h"] if dx < 0 else PAL["ivory_d"]  # 白色甲板舷边
                put(img, sx + dx, sy - dy - lift, c)
                # 船身圆舷窗
                if dy == h // 2 and abs(dx) < span - 5 and dx % 6 == 0:
                    put(img, sx + dx, sy - dy - lift, PAL["gold_h"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # 沙滩锈铁大船锚与涡轮残片
    for dy in range(16):
        put(s1, CX, CY - dy, PAL["stone_d"])
        put(s1, CX + 1, CY - dy, PAL["stone_m"])
    draw_line(s1, CX - 7, CY - 12, CX + 8, CY - 12, PAL["stone_l"])
    draw_line(s1, CX - 8, CY - 3, CX, CY + 2, PAL["stone_d"])
    draw_line(s1, CX + 9, CY - 3, CX + 1, CY + 2, PAL["stone_d"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_steamer_hull(s2, CX, CY + 2, half_len=24, h=12)
    draw_iso_box(s2, CX - 2, CY - 10, 12, 5, 8, IVORY_TOP, IVORY_L, IVORY_R, PAL["stone_m"], 241)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_steamer_hull(s3, CX, CY + 4, half_len=40, h=15)
    # 修长干净的白色多层远洋客舱（与船身无缝贴合，绝无违和石墩！）
    for dy in range(7):
        for dx in range(-22, 18):
            lift = int(round((dx / 40.0) * 6))
            c = PAL["snow"] if dy >= 5 else (PAL["ivory_h"] if dx < 0 else PAL["ivory_d"])
            put(s3, CX + dx, CY - 10 - dy - lift, c)
            if dy == 3 and dx % 5 == 0 and abs(dx) < 18:
                put(s3, CX + dx, CY - 10 - dy - lift, PAL["gold_h"])
    # 第二层白色舰桥甲板
    for dy in range(6):
        for dx in range(-12, 10):
            lift = int(round((dx / 40.0) * 6))
            c = PAL["snow"] if dy >= 4 else (PAL["ivory_h"] if dx < 0 else PAL["ivory_d"])
            put(s3, CX + dx, CY - 17 - dy - lift, c)
    # 两根斜向经典红黑远洋巨型烟囱
    for fx in (-8, 5):
        for dy in range(15):
            lean = -dy // 5
            for dx in range(-3, 4):
                c = PAL["obs_d"] if dy >= 12 else (PAL["cloth_h"] if dx <= 0 else PAL["cloth_d"])
                put(s3, CX + fx + dx + lean, CY - 22 - dy, c)

    s4 = s3.copy()
    # 船舷救生艇 + 前后细长信号桅杆 + 飘动船旗 + 岸边篝火与棕榈（去掉怪异方向盘！）
    for lx in (-18, 12):
        for dx in range(-4, 5):
            put(s4, CX + lx + dx, CY - 13 - int(round((lx / 40.0) * 6)), PAL["snow"])
            put(s4, CX + lx + dx, CY - 12 - int(round((lx / 40.0) * 6)), PAL["cloth_h"])
    for mx, mh in ((-28, 22), (24, 24)):
        for dy in range(mh):
            put(s4, CX + mx, CY - 12 - dy, PAL["ivory_d"])
    draw_banner(s4, CX + 25, CY - 34, 9, 4, (PAL["cloth_h"], PAL["cloth_m"], PAL["cloth_d"]))
    draw_brazier(s4, CX + 28, CY + 12, lit=True)
    draw_palm(s4, CX + 44, CY + 3, 1, 16)

    base_url = "/assets/landmarks/coast/pirate-shipwreck-cove"
    return save_landmark(
        pub / "coast/pirate-shipwreck-cove",
        [s1, s2, s3, s4],
        {
            "id": "pirate-shipwreck-cove",
            "name": "搁浅巨型涡轮轮船",
            "subtitle": "礁石铁锚 → 钢铁船身 → 双囱蒸汽轮 → 巨型明轮涡轮母舰",
            "theme": "coast",
            "medium": "coast",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.34,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "礁石铁锚", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "钢铁船身", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "双囱蒸汽轮", "minRichness": 0.58, "src": f"{base_url}/stage_3.png"},
                {
                    "stage": 4,
                    "label": "巨型涡轮舰",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": -2, "dy": -15, "color": "#fff0a0"}, {"dx": 26, "dy": 8, "color": "#efc247"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -8, "dy": -43, "seed": 2},
                        {"type": "chimney_smoke", "dx": 6, "dy": -43, "seed": 5},
                    ],
                },
            ],
        },
    )


# ============================================================================
# 🌊 纯水域（water）4 套旗舰（无底座浮水设计！）
# ============================================================================
def craft_floating_torii_sanctuary(pub: Path) -> dict:
    """水域 01：沧海浮殿：海上漂浮木筏 → 浅水朱红鸟居 → 沧海浮空神殿 → 星轨水镜圣域"""
    W, H = 108, 114
    CX, CY = 54, 86

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s1, CX, CY, 11, 5, 2, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 301)
    draw_brazier(s1, CX, CY - 3, lit=True)

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_torii(s2, CX, CY + 2, 10, 20)
    draw_brazier(s2, CX - 14, CY + 4, lit=True)
    draw_brazier(s2, CX + 14, CY + 4, lit=True)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_iso_box(s3, CX, CY - 2, 16, 8, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 302)
    draw_iso_box(s3, CX, CY - 5, 11, 5, 11, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 303)
    draw_gable_roof(s3, CX, CY - 16, 15, 7, 9, PAL["cloth_h"], PAL["cloth_m"], PAL["gold_h"], upturn=True)
    draw_torii(s3, CX, CY + 13, 11, 18)

    s4 = s3.copy()
    draw_iso_box(s4, CX, CY - 25, 8, 4, 9, IVORY_TOP, IVORY_L, IVORY_R, PAL["wood_m"], 304)
    draw_gable_roof(s4, CX, CY - 34, 12, 6, 8, PAL["cloth_h"], PAL["cloth_d"], PAL["gold_h"], upturn=True)
    draw_brazier(s4, CX - 18, CY + 10, lit=True)
    draw_brazier(s4, CX + 18, CY + 10, lit=True)

    base_url = "/assets/landmarks/water/floating-torii-sanctuary"
    return save_landmark(
        pub / "water/floating-torii-sanctuary",
        [s1, s2, s3, s4],
        {
            "id": "floating-torii-sanctuary",
            "name": "沧海浮殿",
            "subtitle": "漂浮木筏 → 沧海鸟居 → 浮空神殿 → 星轨水镜圣域",
            "theme": "water",
            "medium": "water",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.24,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "漂浮木筏", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "沧海鸟居", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "浮空神殿", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -10, "color": "#fff0a0"}]},
                {
                    "stage": 4,
                    "label": "星轨圣域",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -42, "color": "#dcfdff", "isBeacon": True}, {"dx": -18, "dy": 6, "color": "#efc247"}, {"dx": 18, "dy": 6, "color": "#efc247"}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 6, "rx": 26, "ry": 11, "count": 5, "color": "#ff8e52"},
                    ],
                },
            ],
        },
    )


def craft_giant_lotus_island(pub: Path) -> dict:
    """水域 02：千瓣睡莲浮岛（直接浮水无底座）：浮萍嫩芽 → 舒展大荷叶 → 粉金巨睡莲 → 萤火莲灯仙境"""
    W, H = 108, 108
    CX, CY = 54, 80

    def draw_lily_pad(img: Image.Image, px: int, py: int, rx: int, ry: int) -> None:
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                if dx > 2 and abs(dy) < 2:
                    continue
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                if d <= 1.0:
                    put(img, px + dx, py + dy, PAL["leaf_h"] if dx < 0 else (PAL["leaf_l"] if d < 0.8 else PAL["leaf_d"]))

    def draw_lotus(img: Image.Image, lx: int, ly: int, rx: int, h: int) -> None:
        # 盛开舒展的多层弧形荷花瓣（外层斜展粉红大花瓣 + 内层浅粉立瓣 + 中央发光金莲蓬！）
        # 1. 外层左右斜展花瓣
        for side in (-1, 1):
            for i in range(rx + 2):
                u = i / max(1, rx + 1)
                px = lx + side * int(round(u * rx))
                py = ly - int(round(math.sin(u * math.pi * 0.78) * (h * 0.52)))
                thick = max(1, int(round((1 - u * 0.65) * 4)))
                for dt in range(thick):
                    c = PAL["sakura_p"] if dt == 0 else (PAL["sakura_h"] if dt < thick - 1 else PAL["sakura_m"])
                    put(img, px, py - dt, c)
        # 2. 中层交错盛开瓣
        for ox, ph in ((-rx // 2, int(h * 0.78)), (rx // 2, int(h * 0.78)), (0, h)):
            w_max = max(2, rx // 3)
            for dy in range(ph):
                t = dy / max(1, ph - 1)
                hw = max(1, int(round(math.sin(t * math.pi * 0.88) * w_max)))
                for dx in range(-hw, hw + 1):
                    c = PAL["snow"] if t > 0.76 else (PAL["sakura_p"] if dx < 0 else (PAL["sakura_h"] if dx == 0 else PAL["sakura_m"]))
                    put(img, lx + ox + dx, ly - dy, c)
        # 3. 中央暖金发光莲蓬花蕊
        for dy in range(-2, 2):
            for dx in range(-2, 3):
                if abs(dx) + abs(dy) <= 2:
                    put(img, lx + dx, ly - int(h * 0.52) + dy, PAL["gold_h"] if dy <= 0 else PAL["gold_l"])

    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_lily_pad(s1, CX, CY, 11, 5)
    put(s1, CX, CY - 2, PAL["sakura_h"])

    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_lily_pad(s2, CX, CY, 20, 10)
    draw_lotus(s2, CX, CY - 1, 8, 8)

    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_lily_pad(s3, CX - 18, CY + 4, 12, 6)
    draw_lily_pad(s3, CX + 18, CY + 3, 12, 6)
    draw_lily_pad(s3, CX, CY, 26, 13)
    draw_lotus(s3, CX, CY - 2, 16, 16)

    s4 = s3.copy()
    draw_lotus(s4, CX - 18, CY + 3, 7, 7)
    draw_lotus(s4, CX + 18, CY + 2, 7, 7)
    draw_lotus(s4, CX, CY - 12, 11, 13)
    draw_sparkle(s4, CX, CY - 28, PAL["gold_h"], PAL["sakura_p"])

    base_url = "/assets/landmarks/water/giant-lotus-island"
    return save_landmark(
        pub / "water/giant-lotus-island",
        [s1, s2, s3, s4],
        {
            "id": "giant-lotus-island",
            "name": "千瓣睡莲浮岛",
            "subtitle": "浮萍嫩芽 → 舒展荷叶 → 粉金巨睡莲 → 萤火莲灯仙境",
            "theme": "water",
            "medium": "water",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.25,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "浮萍嫩芽", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "舒展荷叶", "minRichness": 0.28, "src": f"{base_url}/stage_2.png"},
                {"stage": 3, "label": "粉金巨莲", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -16, "color": "#ffd2e0"}]},
                {
                    "stage": 4,
                    "label": "莲灯仙境",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -26, "color": "#fff0a0", "isBeacon": True}, {"dx": -18, "dy": -2, "color": "#ffd2e0"}, {"dx": 18, "dy": -3, "color": "#ffd2e0"}],
                    "animFx": [{"type": "fireflies", "dx": 0, "dy": -16, "rx": 32, "ry": 16, "count": 12, "color": "#ffe2ec"}],
                },
            ],
        },
    )


def craft_leviathan_coral_reef(pub: Path) -> dict:
    """水域 03：巨型蔓延珊瑚大礁群（v4 大尺度重构：176×128 跨区域铺满海面！多群落实心片状桌珊瑚+脑珊瑚礁石+海藻+实时游动热带鱼群！）"""
    W, H = 176, 128
    CX, CY = 88, 96

    def draw_reef_mound(img: Image.Image, mx: int, my: int, rx: int, ry: int) -> None:
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                ang = math.atan2(dy / max(1, ry), dx / max(1, rx))
                wob = 1.0 + 0.14 * math.sin(ang * 4 + mx)
                d = math.hypot(dx / max(1, rx), dy / max(1, ry)) / wob
                if d <= 1.0:
                    c = PAL["stone_l"] if (dy < 0 and dx < 0) else (PAL["stone_m"] if d < 0.78 else PAL["stone_d"])
                    put(img, mx + dx, my + dy, c)

    def draw_plate_coral(img: Image.Image, px: int, py: int, rx: int, ry: int, stalk_h: int, pal4) -> None:
        for dy in range(stalk_h):
            hw = max(2, rx // 4)
            for dx in range(-hw, hw + 1):
                put(img, px + dx, py - dy, pal4[1] if dx <= 0 else pal4[0])
        top_y = py - stalk_h
        for thick in (3, 2, 1):
            for dy in range(-ry, ry + 1):
                for dx in range(-rx, rx + 1):
                    ang = math.atan2(dy / max(1, ry), dx / max(1, rx))
                    wobble = 1.0 + 0.14 * math.sin(ang * 5 + px)
                    d = math.hypot(dx / max(1, rx), dy / max(1, ry)) / wobble
                    if d <= 1.0:
                        put(img, px + dx, top_y + dy + thick, pal4[0] if thick == 3 else pal4[1])
        for dy in range(-ry, ry + 1):
            for dx in range(-rx, rx + 1):
                ang = math.atan2(dy / max(1, ry), dx / max(1, rx))
                wobble = 1.0 + 0.14 * math.sin(ang * 5 + px)
                d = math.hypot(dx / max(1, rx), dy / max(1, ry)) / wobble
                if d <= 1.0:
                    c = pal4[3] if (d > 0.76 or (dx < -rx // 4 and dy < 0)) else (pal4[2] if d > 0.35 else pal4[1])
                    put(img, px + dx, top_y + dy, c)

    def draw_brain_coral(img: Image.Image, bx: int, by: int, rx: int, ry: int, pal4) -> None:
        for dy in range(-ry, 2):
            for dx in range(-rx, rx + 1):
                d = math.hypot(dx / max(1, rx), dy / max(1, ry))
                if d <= 1.0:
                    groove = ((dx + int(math.sin(dy * 0.9) * 2)) % 3 == 0)
                    c = pal4[0] if groove else (pal4[3] if (dx < 0 and dy < -ry // 3) else (pal4[2] if dx < rx // 3 else pal4[1]))
                    put(img, bx + dx, by + dy, c)

    def draw_staghorn(img: Image.Image, bx: int, by: int, h: int, pal4, seed: int) -> None:
        for dy in range(h):
            ox = int(round(math.sin(dy * 0.25 + seed) * 1.2))
            for dx in (-1, 0, 1):
                put(img, bx + ox + dx, by - dy, pal4[3] if dy > h - 3 else (pal4[2] if dx <= 0 else pal4[0]))
            if dy > h * 0.35 and dy % 5 == 0:
                side = 1 if (dy // 5 + seed) % 2 == 0 else -1
                for s in range(1, 6):
                    put(img, bx + ox + side * s, by - dy - s // 2, pal4[2] if s < 4 else pal4[3])

    PURPLE4 = (PAL["shroom_d"], PAL["shroom_m"], PAL["shroom_h"], PAL["shroom_p"])
    GOLD_CORAL4 = (PAL["gold_d"], PAL["gold_m"], PAL["gold_l"], PAL["gold_h"])
    ORANGE_CORAL4 = (PAL["lava_d"], PAL["lava_m"], PAL["lava_l"], PAL["lava_h"])

    # ① 浅海珊瑚礁芽
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_reef_mound(s1, CX - 6, CY + 2, 16, 7)
    draw_plate_coral(s1, CX - 10, CY + 1, 10, 4, 5, CORAL4)
    draw_plate_coral(s1, CX + 3, CY, 8, 3, 9, ORANGE_CORAL4)

    # ② 双礁盘桌形珊瑚群
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_reef_mound(s2, CX - 18, CY + 2, 20, 8)
    draw_reef_mound(s2, CX + 20, CY - 2, 18, 7)
    draw_plate_coral(s2, CX - 24, CY + 1, 12, 5, 6, PURPLE4)
    draw_plate_coral(s2, CX - 12, CY - 1, 11, 5, 12, CORAL4)
    draw_plate_coral(s2, CX + 18, CY - 2, 13, 5, 8, ORANGE_CORAL4)
    draw_brain_coral(s2, CX + 6, CY + 6, 8, 5, GOLD_CORAL4)

    # ③ 广域连片珊瑚礁带（左、中、右三大礁丘跨海域蔓延！）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_reef_mound(s3, CX - 38, CY + 4, 24, 10)
    draw_reef_mound(s3, CX + 38, CY - 3, 24, 10)
    draw_reef_mound(s3, CX, CY + 1, 30, 12)
    draw_staghorn(s3, CX - 52, CY + 3, 18, GLASS4, 1)
    draw_staghorn(s3, CX + 50, CY - 4, 19, PURPLE4, 2)
    draw_plate_coral(s3, CX - 42, CY + 4, 15, 6, 7, PURPLE4)
    draw_plate_coral(s3, CX - 28, CY + 1, 13, 5, 13, ORANGE_CORAL4)
    draw_plate_coral(s3, CX - 8, CY, 16, 6, 10, CORAL4)
    draw_plate_coral(s3, CX + 8, CY - 2, 14, 6, 17, ORANGE_CORAL4)
    draw_plate_coral(s3, CX + 34, CY - 2, 15, 6, 9, PURPLE4)
    draw_plate_coral(s3, CX + 44, CY + 2, 12, 5, 14, GOLD_CORAL4)
    draw_brain_coral(s3, CX - 16, CY + 9, 9, 5, GOLD_CORAL4)
    draw_brain_coral(s3, CX + 16, CY + 8, 8, 5, ORANGE_CORAL4)

    # ④ 大堡礁级海底珊瑚花园（5 群落跨大半个海域蔓延 + 多层巨型桌珊瑚 + 巨型珍珠砗磲 + 实时游动热带鱼群！）
    s4 = s3.copy()
    draw_reef_mound(s4, CX - 18, CY - 14, 18, 7)
    draw_reef_mound(s4, CX + 22, CY + 14, 20, 8)
    draw_plate_coral(s4, CX - 20, CY - 14, 13, 5, 12, GLASS4)
    draw_plate_coral(s4, CX, CY - 6, 15, 6, 24, PURPLE4)
    draw_plate_coral(s4, CX + 24, CY + 14, 13, 5, 7, CORAL4)
    draw_plate_coral(s4, CX - 48, CY + 12, 11, 5, 6, GOLD_CORAL4)
    draw_brain_coral(s4, CX - 2, CY + 13, 9, 5, PURPLE4)
    # 中心大砗磲珍珠贝
    draw_dome(s4, CX + 6, CY + 5, 9, 6, (PAL["sakura_m"], PAL["sakura_h"], PAL["ivory_h"], PAL["snow"]), rim=PAL["gold_h"])
    put(s4, CX + 6, CY + 2, PAL["snow"])
    put(s4, CX + 5, CY + 2, PAL["tech_h"])

    base_url = "/assets/landmarks/water/leviathan-coral-reef"
    return save_landmark(
        pub / "water/leviathan-coral-reef",
        [s1, s2, s3, s4],
        {
            "id": "leviathan-coral-reef",
            "name": "广域层叠珊瑚大礁",
            "subtitle": "浅海珊瑚芽 → 双礁桌珊瑚 → 广域珊瑚带 → 大堡礁珊瑚花园",
            "theme": "water",
            "medium": "water",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.4,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "浅海珊瑚芽", "minRichness": 0.0, "src": f"{base_url}/stage_1.png", "animFx": [{"type": "swimming_fish", "dx": 0, "dy": -6, "rx": 18, "ry": 8, "count": 2}]},
                {"stage": 2, "label": "双礁桌珊瑚", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "animFx": [{"type": "swimming_fish", "dx": 0, "dy": -8, "rx": 32, "ry": 12, "count": 4}]},
                {"stage": 3, "label": "广域珊瑚带", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "animFx": [{"type": "swimming_fish", "dx": 0, "dy": -10, "rx": 48, "ry": 18, "count": 7}]},
                {
                    "stage": 4,
                    "label": "大堡礁花园",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 6, "dy": 2, "color": "#dcfdff"}],
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": -12, "rx": 62, "ry": 22, "count": 11, "color": "#ff9642"},
                    ],
                },
            ],
        },
    )


def craft_salt_stack_whirlpool(pub: Path) -> dict:
    """水域 04：亚特兰蒂斯海神废墟（彻底移除水里像冰晶的盐柱，改做长满青苔的海底废墟城堡+魔法水祭坛）：沉没断柱 → 海蚀石拱坛 → 亚特兰蒂斯废墟堡 → 海神星环魔法殿"""
    W, H = 114, 120
    CX, CY = 57, 92

    RUIN_TOP = (PAL["stone_h"], PAL["leaf_m"])
    RUIN_L = (PAL["stone_l"], PAL["stone_m"])
    RUIN_R = (PAL["stone_m"], PAL["pine_d"])

    def draw_water_ripples(img: Image.Image, wx: int, wy: int, rx: int, ry: int) -> None:
        for deg in range(0, 360, 4):
            rad = math.radians(deg)
            for scale in (1.0, 0.72):
                x = wx + int(round(math.cos(rad) * rx * scale))
                y = wy + int(round(math.sin(rad) * ry * scale))
                put(img, x, y, PAL["water_p"] if scale > 0.85 else PAL["water_h"])

    def draw_ruin_tower(img: Image.Image, tx: int, ty: int, rx: int, h: int, broken: bool = True) -> None:
        draw_iso_box(img, tx, ty, rx, max(3, rx // 2), h, RUIN_TOP, RUIN_L, RUIN_R, PAL["pine_d"], tx + h)
        # 城堡垛口（废墟残缺感）与青苔挂藤
        for bx in range(-rx + 1, rx, 3):
            if broken and (bx + tx) % 5 == 0:
                continue
            put(img, tx + bx, ty - h - 1, PAL["stone_h"])
            put(img, tx + bx, ty - h - 2, PAL["stone_l"])
        # 发光海神蓝符文窗
        put(img, tx, ty - h // 2, PAL["tech_h"])
        put(img, tx, ty - h // 2 + 1, PAL["water_h"])
        # 瀑布白水花从塔脚流下
        for dy in range(4):
            put(img, tx + rx // 2, ty - dy, PAL["water_p"] if dy % 2 == 0 else PAL["water_h"])

    # ① 沉没断柱（海面涟漪 + 两根长满青苔的古代石断柱 + 微光符文石）
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_ripples(s1, CX, CY + 2, 17, 7)
    draw_ruin_tower(s1, CX - 7, CY + 1, 4, 11, broken=True)
    draw_ruin_tower(s1, CX + 7, CY + 2, 4, 7, broken=True)
    put(s1, CX, CY, PAL["tech_h"])

    # ② 海蚀石拱祭坛（阶梯石基 + 魔法发光蓝祭坛 + 双残塔）
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_ripples(s2, CX, CY + 4, 24, 10)
    draw_iso_box(s2, CX, CY + 2, 16, 8, 6, RUIN_TOP, RUIN_L, RUIN_R, PAL["pine_d"], 341)
    draw_ruin_tower(s2, CX - 11, CY - 4, 5, 16, broken=True)
    draw_ruin_tower(s2, CX + 11, CY - 4, 5, 14, broken=True)
    # 中央魔法水祭坛
    draw_iso_box(s2, CX, CY - 4, 5, 3, 5, (PAL["tech_h"], PAL["water_h"]), RUIN_L, RUIN_R, PAL["pine_d"], 342)
    draw_sparkle(s2, CX, CY - 13, PAL["tech_h"], PAL["water_p"])

    # ③ 亚特兰蒂斯废墟城堡（三塔连城 + 拱形海门 + 白瀑泻海 + 发光魔法圆坛）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_water_ripples(s3, CX, CY + 6, 33, 13)
    draw_iso_box(s3, CX, CY + 3, 24, 12, 8, RUIN_TOP, RUIN_L, RUIN_R, PAL["pine_d"], 343)
    # 城堡城墙与中央圆拱海门
    draw_iso_box(s3, CX, CY - 5, 18, 9, 12, RUIN_TOP, RUIN_L, RUIN_R, PAL["pine_d"], 344)
    for dy in range(7):
        hw = 4 if dy < 4 else max(1, 7 - dy)
        for dx in range(-hw, hw + 1):
            put(s3, CX + dx, CY - 1 - dy, PAL["tech_h"] if abs(dx) <= 1 and dy >= 2 else PAL["water_d"])
    # 左右双城堡高塔 + 后方主塔
    draw_ruin_tower(s3, CX - 19, CY - 2, 6, 22, broken=True)
    draw_ruin_tower(s3, CX + 19, CY - 2, 6, 20, broken=True)
    draw_ruin_tower(s3, CX, CY - 17, 7, 16, broken=False)
    # 城墙泻入大海的白浪瀑布
    for wx in (-9, 9):
        for dy in range(9):
            put(s3, CX + wx, CY - 2 + dy, PAL["water_p"] if dy % 2 == 0 else PAL["water_h"])

    # ④ 海神星环魔法城堡（黄金符文冠顶 + 四角塔楼 + 悬浮海神魔力宝珠 + 旋转3D星环！）
    s4 = s3.copy()
    draw_ruin_tower(s4, CX - 26, CY + 5, 5, 14, broken=True)
    draw_ruin_tower(s4, CX + 26, CY + 5, 5, 14, broken=True)
    # 主塔黄金圆顶与悬浮魔力水球
    draw_dome(s4, CX, CY - 34, 7, 6, (PAL["water_m"], PAL["water_h"], PAL["tech_h"], PAL["snow"]), rim=PAL["gold_h"], finial=PAL["gold_h"])
    draw_sparkle(s4, CX, CY - 45, PAL["tech_h"], PAL["gold_h"])
    draw_brazier(s4, CX - 14, CY + 7, lit=True, flame_c=PAL["tech_h"])
    draw_brazier(s4, CX + 14, CY + 7, lit=True, flame_c=PAL["tech_h"])

    base_url = "/assets/landmarks/water/salt-stack-whirlpool"
    return save_landmark(
        pub / "water/salt-stack-whirlpool",
        [s1, s2, s3, s4],
        {
            "id": "salt-stack-whirlpool",
            "name": "亚特兰蒂斯海神废墟",
            "subtitle": "沉没断柱 → 海蚀魔法坛 → 亚特兰蒂斯堡 → 海神星环魔法殿",
            "theme": "water",
            "medium": "water",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.26,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "沉没断柱", "minRichness": 0.0, "src": f"{base_url}/stage_1.png"},
                {"stage": 2, "label": "海蚀魔法坛", "minRichness": 0.28, "src": f"{base_url}/stage_2.png", "glows": [{"dx": 0, "dy": -13, "color": "#76ecff"}]},
                {"stage": 3, "label": "亚特兰蒂斯堡", "minRichness": 0.58, "src": f"{base_url}/stage_3.png", "glows": [{"dx": 0, "dy": -4, "color": "#76ecff"}]},
                {
                    "stage": 4,
                    "label": "海神魔法殿",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": 0, "dy": -42, "color": "#dcfdff"}],
                    "animFx": [
                        {"type": "waterfall_spray", "dx": -9, "dy": -2, "height": 10, "width": 3},
                        {"type": "waterfall_spray", "dx": 9, "dy": -2, "height": 10, "width": 3},
                    ],
                },
            ],
        },
    )


def craft_seaside_crystal_snowglobe(pub: Path) -> dict:
    """滨海 05：潮汐秘境水晶球（经典微缩玩具水晶球：珍珠贝球 → 珊瑚帆船球 → 潮汐灯塔球 → 蔚蓝鲸跃八音盒水晶球！）"""
    W, H = 128, 134
    CX, CY = 64, 108

    # 漆蓝木质+黄铜镶边八音盒底座色板
    BASE_D = (28, 44, 72, 255)
    BASE_M = (44, 68, 106, 255)
    BASE_L = (66, 98, 144, 255)
    BASE_H = (96, 134, 182, 255)
    GOLD_D = PAL["gold_d"]
    GOLD_M = PAL["gold_m"]
    GOLD_L = PAL["gold_l"]
    GOLD_H = PAL["gold_h"]
    # 引擎识别的半透明淡青水晶玻璃层（r∈[150..205], g>=205, b>=220 会被 dioramaRenderer 自动半透明折射渲染！）
    GLASS_TINT = (178, 224, 240, 255)
    GLASS_RIM = (132, 194, 222, 255)
    GLASS_EDGE_H = (218, 248, 255, 255)
    GLASS_SPEC = (255, 255, 255, 255)
    SEA_D = (38, 128, 168, 255)
    SEA_M = (66, 166, 202, 255)
    SEA_L = (122, 212, 234, 255)
    SAND_L = PAL["sand_h"]
    SAND_M = PAL["sand_m"]
    CORAL = (242, 118, 118, 255)
    CORAL_L = (255, 168, 152, 255)
    WHALE_D = (56, 106, 158, 255)
    WHALE_L = (92, 154, 208, 255)

    def draw_pedestal(img: Image.Image, rx_top: int, rx_bot: int, h: int, has_key: bool = False, has_medallion: bool = False) -> int:
        """绘制带弧形喇叭裙边与黄铜镶边圆环的精致八音盒底座，返回顶面中心 y 坐标"""
        top_y = CY - h
        for dy in range(h + 1):
            t = dy / max(1, h)
            # 略带外扩弧度的八音盒木座轮廓
            cur_rx = int(round(rx_top + (rx_bot - rx_top) * (t ** 1.25)))
            cur_ry = max(3, int(round(cur_rx * 0.38)))
            y_row = top_y + dy
            for dx in range(-cur_rx, cur_rx + 1):
                # 椭圆前弧下弯量，让圆柱底座呈真实 2.5D 弧面
                arc_drop = int(round(math.sqrt(max(0.0, 1.0 - (dx / max(1, cur_rx)) ** 2)) * cur_ry))
                py = y_row + arc_drop
                nx = dx / max(1, cur_rx)
                # 顶部与底部各嵌一条闪亮黄铜金环
                if dy in (0, 1) or dy in (h - 2, h - 1):
                    c = GOLD_H if -0.55 < nx < -0.1 else (GOLD_L if nx < 0.35 else (GOLD_M if nx < 0.72 else GOLD_D))
                else:
                    c = BASE_H if -0.55 < nx < -0.15 else (BASE_L if nx < 0.25 else (BASE_M if nx < 0.68 else BASE_D))
                put(img, CX + dx, py, c)
        # 底座顶面深蓝托盘（无缝承接水晶球底）
        top_ry = max(3, int(round(rx_top * 0.38)))
        for dy in range(-top_ry, top_ry + 1):
            for dx in range(-rx_top, rx_top + 1):
                if (dx / max(1, rx_top)) ** 2 + (dy / max(1, top_ry)) ** 2 <= 1.0:
                    put(img, CX + dx, top_y + dy, BASE_D if dy < 0 else BASE_M)
        # 正面贝壳/星星金色浮雕徽章
        if has_medallion:
            my = top_y + h // 2 + top_ry - 1
            for dy in range(-2, 3):
                for dx in range(-3, 4):
                    if abs(dx) + abs(dy) <= 3:
                        put(img, CX + dx, my + dy, GOLD_H if dy <= 0 else GOLD_M)
        # 右侧经典黄铜八音盒发条钥匙！
        if has_key:
            kx = CX + rx_bot - 1
            ky = top_y + h // 2 + 2
            for dx in range(0, 6):
                put(img, kx + dx, ky, GOLD_L)
                put(img, kx + dx, ky + 1, GOLD_D)
            # 钥匙双耳蝴蝶环
            for dy in (-3, -2, 2, 3):
                for dx in (5, 6, 7):
                    put(img, kx + dx, ky + dy, GOLD_H if dy < 0 else GOLD_M)
            put(img, kx + 6, ky - 1, GOLD_L)
            put(img, kx + 6, ky + 1, GOLD_L)
        return top_y

    def draw_crystal_dome(img: Image.Image, gcx: int, gcy: int, r: int, draw_inside_fn) -> None:
        """
        先铺半透明玻璃底球 → 再画球内清晰实色微缩海景（严格裁切在球内！）→ 最后叠加玻璃外圈与弧形高光反射！
        """
        # 1) 球体半透明玻璃底（会被引擎 dioramaRenderer 自动半透明折射）
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                d = math.hypot(dx, dy)
                if d <= r:
                    if d >= r - 1.3:
                        put(img, gcx + dx, gcy + dy, GLASS_EDGE_H if (dx < 0 and dy < 0) else GLASS_RIM)
                    else:
                        put(img, gcx + dx, gcy + dy, GLASS_TINT)

        # 2) 在临时画布上绘制球内微缩海景并严格裁切到 r - 1.5 内（绝不穿出玻璃壁！）
        inner = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_inside_fn(inner, gcx, gcy, r)
        px_in = inner.load()
        for dy in range(-r + 1, r):
            for dx in range(-r + 1, r):
                if dx * dx + dy * dy <= (r - 1.4) ** 2:
                    col = px_in[gcx + dx, gcy + dy]
                    if col[3] > 0:
                        put(img, gcx + dx, gcy + dy, col)

        # 3) 玻璃球前景高光弧（左上标志性弯月高光 + 右下柔光反光，瞬间确立玩具水晶球质感！）
        for deg in range(202, 256, 3):
            rad = math.radians(deg)
            for dr in (r - 4.2, r - 3.2):
                hx = int(round(gcx + math.cos(rad) * dr))
                hy = int(round(gcy + math.sin(rad) * dr))
                put(img, hx, hy, GLASS_SPEC if 214 <= deg <= 242 else GLASS_EDGE_H)
        # 额外一颗灵动小高光点
        put(img, gcx - int(r * 0.56), gcy - int(r * 0.24), GLASS_SPEC)
        put(img, gcx - int(r * 0.56) + 1, gcy - int(r * 0.24), GLASS_EDGE_H)
        # 右下玻璃边缘微弱折射亮弧
        for deg in range(24, 64, 5):
            rad = math.radians(deg)
            hx = int(round(gcx + math.cos(rad) * (r - 2.4)))
            hy = int(round(gcy + math.sin(rad) * (r - 2.4)))
            put(img, hx, hy, GLASS_EDGE_H)

    def draw_mini_sea_and_island(inner: Image.Image, gcx: int, gcy: int, r: int, sea_top_off: int, island_rx: int) -> int:
        """球内碧蓝海水基底 + 金色迷你沙滩小岛，返回小岛顶面 y"""
        sea_y = gcy + sea_top_off
        for y in range(sea_y, gcy + r):
            for x in range(gcx - r, gcx + r + 1):
                if (x - gcx) ** 2 + (y - gcy) ** 2 <= (r - 1.5) ** 2:
                    c = SEA_L if y <= sea_y + 1 else (SEA_M if y <= sea_y + 5 else SEA_D)
                    if y == sea_y + 2 and (x % 5 == 0):
                        c = GLASS_SPEC  # 微缩海面浪花高光
                    put(inner, x, y, c)
        # 中央微缩金色沙滩岛
        for dy in range(-4, 4):
            for dx in range(-island_rx, island_rx + 1):
                if (dx / max(1, island_rx)) ** 2 + (dy / 4.2) ** 2 <= 1.0:
                    put(inner, gcx + dx, sea_y + dy, SAND_L if dy <= 0 else SAND_M)
        return sea_y - 2

    def draw_mini_boat(inner: Image.Image, bx: int, by: int) -> None:
        for dx in range(-4, 5):
            put(inner, bx + dx, by, PAL["wood_m"])
        for dx in range(-3, 4):
            put(inner, bx + dx, by + 1, PAL["wood_d"])
        for dy in range(1, 7):
            put(inner, bx, by - dy, PAL["wood_h"])
            for sx in range(1, max(2, 6 - dy)):
                put(inner, bx + sx, by - dy, GLASS_SPEC if dy >= 3 else PAL["ivory_m"])

    def draw_mini_lighthouse(inner: Image.Image, lx: int, ly: int, h: int) -> None:
        for dy in range(h):
            hw = 3 if dy < h // 2 else 2
            stripe = (dy // 3) % 2 == 0
            for dx in range(-hw, hw + 1):
                c = (232, 76, 68, 255) if stripe else (246, 246, 242, 255)
                if dx == hw:
                    c = (178, 52, 48, 255) if stripe else (200, 206, 214, 255)
                put(inner, lx + dx, ly - dy, c)
        # 灯室暖黄灯光 + 小红顶
        for dx in range(-2, 3):
            put(inner, lx + dx, ly - h, PAL["gold_h"])
            put(inner, lx + dx, ly - h - 1, PAL["gold_l"])
        for dx in range(-2, 3):
            put(inner, lx + dx, ly - h - 2, (214, 62, 56, 255))
        put(inner, lx, ly - h - 3, (238, 86, 76, 255))

    def draw_mini_whale(inner: Image.Image, wx: int, wy: int) -> None:
        """球内跃出水面的可爱微缩蓝鲸 + 白色喷水柱！"""
        for dy in range(-3, 3):
            for dx in range(-6, 6):
                if (dx / 6.0) ** 2 + (dy / 3.2) ** 2 <= 1.0:
                    c = WHALE_L if dy <= 0 else (GLASS_SPEC if dy >= 2 and dx < 2 else WHALE_D)
                    put(inner, wx + dx, wy + dy, c)
        # 上翘鲸尾
        put(inner, wx + 6, wy - 1, WHALE_L)
        put(inner, wx + 7, wy - 2, WHALE_L)
        put(inner, wx + 7, wy, WHALE_D)
        # 头顶喷水小水花
        put(inner, wx - 2, wy - 4, GLASS_SPEC)
        put(inner, wx - 3, wy - 5, GLASS_EDGE_H)
        put(inner, wx - 1, wy - 5, GLASS_EDGE_H)

    # =========================================================================
    # ① S1 · 珍珠贝水晶球（紧凑八音盒座 + R=16 小水晶球 + 球内珍珠贝）
    # =========================================================================
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top1 = draw_pedestal(s1, rx_top=14, rx_bot=18, h=10)
    def inside_s1(inner, gcx, gcy, r):
        iy = draw_mini_sea_and_island(inner, gcx, gcy, r, sea_top_off=5, island_rx=9)
        for dx in range(-4, 5):
            put(inner, gcx + dx, iy - 1, CORAL)
            put(inner, gcx + dx, iy - 2, CORAL_L if abs(dx) <= 2 else CORAL)
        put(inner, gcx, iy - 2, GLASS_SPEC)  # 闪亮珍珠
    draw_crystal_dome(s1, CX, top1 - 12, 16, inside_s1)

    # =========================================================================
    # ② S2 · 珊瑚帆船水晶球（R=22 水晶球 + 球内珊瑚礁与小白帆船）
    # =========================================================================
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top2 = draw_pedestal(s2, rx_top=19, rx_bot=24, h=12, has_medallion=True)
    def inside_s2(inner, gcx, gcy, r):
        iy = draw_mini_sea_and_island(inner, gcx, gcy, r, sea_top_off=6, island_rx=11)
        # 左珊瑚丛 + 右小白帆船
        for dx, dy in ((-7, -1), (-6, -3), (-5, -2), (-8, -2)):
            put(inner, gcx + dx, iy + dy, CORAL_L)
            put(inner, gcx + dx, iy + dy + 1, CORAL)
        draw_mini_boat(inner, gcx + 6, iy + 2)
    draw_crystal_dome(s2, CX, top2 - 17, 22, inside_s2)

    # =========================================================================
    # ③ S3 · 潮汐灯塔水晶球（带黄铜发条钥匙 + R=28 水晶球 + 球内红白灯塔与帆船）
    # =========================================================================
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top3 = draw_pedestal(s3, rx_top=24, rx_bot=30, h=14, has_key=True, has_medallion=True)
    def inside_s3(inner, gcx, gcy, r):
        iy = draw_mini_sea_and_island(inner, gcx, gcy, r, sea_top_off=8, island_rx=14)
        draw_mini_lighthouse(inner, gcx - 3, iy, h=14)
        draw_mini_boat(inner, gcx + 12, iy + 3)
        for dx, dy in ((-12, 0), (-11, -2), (-10, -1)):
            put(inner, gcx + dx, iy + dy, CORAL_L)
    draw_crystal_dome(s3, CX, top3 - 22, 28, inside_s3)

    # =========================================================================
    # ④ S4 · 蔚蓝鲸跃八音盒水晶球（华丽雕花发条底座 + R=35 巨型水晶球 + 灯塔/帆船/跃水蓝鲸/椰林岛！）
    # =========================================================================
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    top4 = draw_pedestal(s4, rx_top=30, rx_bot=38, h=17, has_key=True, has_medallion=True)
    # 底座四周沙滩散落的小贝壳与红海星
    for sx, sy, col in ((-36, CY + 6, CORAL), (-34, CY + 5, CORAL_L), (34, CY + 7, PAL["gold_h"]), (30, CY + 9, CORAL)):
        put(s4, CX + sx, sy, col)
        put(s4, CX + sx + 1, sy, col)
    def inside_s4(inner, gcx, gcy, r):
        iy = draw_mini_sea_and_island(inner, gcx, gcy, r, sea_top_off=10, island_rx=18)
        # 岛上红白条纹灯塔 + 一株微缩绿椰树
        draw_mini_lighthouse(inner, gcx - 6, iy, h=17)
        for dy in range(7):
            put(inner, gcx + 6 + dy // 3, iy - dy, PAL["wood_m"])
        for dx, dy in ((4, -7), (6, -8), (8, -8), (10, -7), (7, -6), (9, -6)):
            put(inner, gcx + dx, iy + dy, PAL["leaf_h"] if dy <= -8 else PAL["leaf_m"])
        # 左侧微缩白帆船 + 右上方跃出水面的可爱小蓝鲸！
        draw_mini_boat(inner, gcx - 19, iy + 4)
        draw_mini_whale(inner, gcx + 15, iy - 5)
        # 浅滩珊瑚点缀
        for dx, dy in ((-14, 1), (-13, -1), (12, 2), (14, 1)):
            put(inner, gcx + dx, iy + dy, CORAL_L)
    draw_crystal_dome(s4, CX, top4 - 28, 35, inside_s4)

    base_url = "/assets/landmarks/coast/seaside-crystal-snowglobe"
    return save_landmark(
        pub / "coast/seaside-crystal-snowglobe",
        [s1, s2, s3, s4],
        {
            "id": "seaside-crystal-snowglobe",
            "name": "潮汐秘境水晶球",
            "subtitle": "珍珠贝球 → 珊瑚帆船球 → 潮汐灯塔球 → 蔚蓝鲸跃八音盒水晶球",
            "theme": "coast",
            "medium": "coast",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.25,
            "groundShadow": "soft",
            "stages": [
                {
                    "stage": 1,
                    "label": "珍珠贝水晶球",
                    "minRichness": 0.0,
                    "src": f"{base_url}/stage_1.png",
                    "animFx": [{"type": "snowglobe_glitter", "dx": 0, "dy": -22, "r": 15, "count": 8, "color": "#dff8ff"}],
                },
                {
                    "stage": 2,
                    "label": "珊瑚帆船球",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "animFx": [{"type": "snowglobe_glitter", "dx": 0, "dy": -29, "r": 21, "count": 12, "color": "#dff8ff"}],
                },
                {
                    "stage": 3,
                    "label": "潮汐灯塔球",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [{"dx": -3, "dy": -40, "color": "#fff2a8"}],
                    "animFx": [{"type": "snowglobe_glitter", "dx": 0, "dy": -36, "r": 27, "count": 16, "color": "#e6fbff"}],
                },
                {
                    "stage": 4,
                    "label": "蔚蓝鲸跃水晶球",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [{"dx": -6, "dy": -52, "color": "#fff2a8"}, {"dx": 0, "dy": -45, "color": "#ccf4ff"}],
                    "animFx": [
                        {"type": "snowglobe_glitter", "dx": 0, "dy": -45, "r": 34, "count": 24, "color": "#eafcff"},
                    ],
                },
            ],
        },
    )


def craft_floating_raft_village(pub: Path) -> dict:
    """水域 06：水上浮排渔村（参考高精原型四阶演化）：独屋木排 → 折角作业台 → 回湾船埠 → 双翼水巷"""
    W, H = 188, 142
    CX, CY = 94, 86

    # 温暖漂浮木排与海风屋顶专属色板（与纯水域蓝绿海面形成高辨识暖冷对比）
    RAFT_HI = (224, 182, 126, 255)
    RAFT_L = (196, 150, 96, 255)
    RAFT_M = (160, 114, 70, 255)
    RAFT_D = (118, 78, 48, 255)
    RAFT_XD = (78, 50, 32, 255)

    WALL_L = (158, 114, 78, 255)
    WALL_M = (128, 88, 58, 255)
    WALL_D = (96, 64, 42, 255)
    WALL_XD = (66, 42, 28, 255)

    # 5 套标志性海滨木屋坡顶色板：(暗坡, 中暗, 亮坡, 屋脊高光)
    ROOF_ORANGE = ((176, 90, 38, 255), (214, 124, 54, 255), (242, 162, 82, 255), (254, 202, 130, 255))
    ROOF_TEAL = ((46, 88, 82, 255), (72, 120, 110, 255), (102, 154, 140, 255), (140, 188, 174, 255))
    ROOF_CREAM = ((156, 132, 96, 255), (196, 170, 128, 255), (228, 206, 162, 255), (246, 232, 198, 255))
    ROOF_RED = ((118, 46, 42, 255), (156, 66, 58, 255), (192, 94, 84, 255), (220, 130, 116, 255))
    ROOF_SAGE = ((68, 102, 80, 255), (96, 132, 106, 255), (128, 164, 134, 255), (162, 196, 166, 255))

    AWN_D = (176, 98, 38, 255)
    AWN_M = (224, 138, 56, 255)
    AWN_L = (246, 176, 92, 255)
    AWN_H = (255, 212, 140, 255)

    FOAM_H = (226, 248, 255, 255)
    FOAM_M = (160, 216, 238, 255)
    WATER_SHAD = (40, 96, 122, 255)

    SAIL_H = (248, 242, 228, 255)
    SAIL_M = (222, 212, 192, 255)
    SAIL_D = (182, 170, 148, 255)

    WIN_GLOW = (255, 228, 136, 255)
    WIN_WARM = (232, 174, 72, 255)

    def iso(u: float, v: float, z: float = 0.0) -> tuple[int, int]:
        return CX + int(round((u - v) * 2.0)), CY + int(round(u + v - z))

    def draw_raft_decks(
        img: Image.Image,
        rects: list[tuple[int, int, int, int]],
        deck_h: int = 3,
        pilings: bool = True,
        plank_axis: str = "u",
    ) -> None:
        """将若干 (u0, v0, u1, v1) 矩形拼接为无缝木排甲板，自动生成吃水白浪、水下木桩与木板纹理"""
        cells: set[tuple[int, int]] = set()
        for u0, v0, u1, v1 in rects:
            for u in range(u0, u1 + 1):
                for v in range(v0, v1 + 1):
                    # 轻微圆角削角，去掉生硬尖角，呈现手工木排感
                    if (u in (u0, u1)) and (v in (v0, v1)) and (u1 - u0 >= 5 and v1 - v0 >= 5):
                        continue
                    cells.add((u, v))

        # 1. 水面接触暗影与吃水白浪（严格紧贴木排外轮廓，稳稳浮于水面）
        for u, v in sorted(cells, key=lambda p: p[0] + p[1]):
            px, py = iso(u, v, 0)
            is_front_u = (u + 1, v) not in cells
            is_front_v = (u, v + 1) not in cells
            is_back_u = (u - 1, v) not in cells
            is_back_v = (u, v - 1) not in cells
            if is_front_u or is_front_v:
                for ox in (-1, 0, 1):
                    put(img, px + ox, py + 1, WATER_SHAD)
                if (u + v) % 2 == 0:
                    put(img, px + (1 if is_front_u else -1), py + 2, FOAM_H)
                    put(img, px, py + 2, FOAM_H if (u * 3 + v) % 4 == 0 else FOAM_M)
                else:
                    put(img, px, py + 2, FOAM_M)
            if is_back_u or is_back_v:
                if (u * 3 + v * 5) % 3 == 0:
                    put(img, px, py - deck_h - 1, FOAM_M)

        # 2. 前侧插入水中的短木桩（增加立体锚定感）
        if pilings:
            for u, v in sorted(cells, key=lambda p: p[0] + p[1]):
                is_front_u = (u + 1, v) not in cells
                is_front_v = (u, v + 1) not in cells
                if (is_front_u and (v % 4 == 0)) or (is_front_v and (u % 4 == 0)):
                    px, py = iso(u, v, 0)
                    for dy in range(0, 4):
                        put(img, px, py + dy, RAFT_XD if dy >= 2 else RAFT_D)
                        put(img, px - 1, py + dy, RAFT_D if dy < 2 else WATER_SHAD)

        # 3. 甲板侧壁厚度与顶面木板铺装（按 u+v 从后往前绘制）
        for u, v in sorted(cells, key=lambda p: p[0] + p[1]):
            px, py = iso(u, v, 0)
            is_front_u = (u + 1, v) not in cells
            is_front_v = (u, v + 1) not in cells
            is_edge = is_front_u or is_front_v or ((u - 1, v) not in cells) or ((u, v - 1) not in cells)
            # 侧边厚木沿
            if is_front_u or is_front_v:
                for z in range(deck_h):
                    side_c = RAFT_D if is_front_u else RAFT_M
                    if (u + v) % 3 == 0:
                        side_c = RAFT_XD if is_front_u else RAFT_D
                    for ox in (-1, 0, 1):
                        put(img, px + ox, py - z, side_c)
            # 顶面木板（含木纹拼缝与边缘压边）
            seam = (u % 2 == 0) if plank_axis == "u" else (v % 2 == 0)
            grain = ((u * 7 + v * 13) % 5) == 0
            if is_edge:
                top_c = RAFT_M if (is_front_u or is_front_v) else RAFT_L
            elif seam:
                top_c = RAFT_M
            elif grain:
                top_c = RAFT_HI
            else:
                top_c = RAFT_L
            for ox in (-1, 0, 1):
                put(img, px + ox, py - deck_h, top_c)
            put(img, px, py - deck_h - 1, top_c)

    def draw_bollard(img: Image.Image, u: float, v: float, z_base: int = 3) -> None:
        px, py = iso(u, v, z_base)
        put(img, px, py, RAFT_XD)
        put(img, px, py - 1, RAFT_D)
        put(img, px, py - 2, RAFT_M)
        put(img, px, py - 3, RAFT_HI)

    def draw_crate(img: Image.Image, u: float, v: float, z_base: int = 3, tall: bool = False) -> None:
        px, py = iso(u, v, z_base)
        h = 4 if tall else 3
        for dy in range(h):
            put(img, px - 2, py - dy, RAFT_M if dy % 2 == 0 else RAFT_L)
            put(img, px - 1, py - dy, RAFT_L)
            put(img, px, py - dy, RAFT_D)
            put(img, px + 1, py - dy, RAFT_M if dy % 2 == 0 else RAFT_D)
        put(img, px - 1, py - h, RAFT_HI)
        put(img, px, py - h, RAFT_L)

    def draw_lantern_post(img: Image.Image, u: float, v: float, z_base: int = 3) -> None:
        px, py = iso(u, v, z_base)
        for dy in range(7):
            put(img, px, py - dy, RAFT_XD)
        put(img, px + 1, py - 6, RAFT_D)
        put(img, px + 1, py - 5, WIN_GLOW)
        put(img, px + 1, py - 4, WIN_WARM)

    def draw_canopy_tent(
        img: Image.Image,
        u0: float,
        v0: float,
        du: float,
        dv: float,
        z_base: int = 3,
        h: int = 7,
    ) -> None:
        """四柱支撑的暖橙色作业遮阳布棚（内含木箱货物）"""
        # 后方两根木柱
        for cu, cv in ((u0, v0), (u0 + du, v0), (u0, v0 + dv)):
            px, py = iso(cu, cv, z_base)
            for dz in range(h):
                put(img, px, py - dz, RAFT_XD if dz % 2 == 0 else RAFT_D)
        # 棚下木箱货物
        draw_crate(img, u0 + du * 0.45, v0 + dv * 0.5, z_base, tall=False)
        # 前方木柱
        px_f, py_f = iso(u0 + du, v0 + dv, z_base)
        for dz in range(h):
            put(img, px_f, py_f - dz, RAFT_D)
        # 略带微坡的橙色帆布顶棚
        steps_u = max(6, int(du * 3))
        steps_v = max(6, int(dv * 3))
        for iu in range(steps_u + 1):
            tu = iu / steps_u
            u = u0 - 0.3 + (du + 0.6) * tu
            for iv in range(steps_v + 1):
                tv = iv / steps_v
                v = v0 - 0.3 + (dv + 0.6) * tv
                # 中间微拱，前缘微垂
                arch = (1.0 - abs(tv - 0.45) * 1.4) * 1.6
                px, py = iso(u, v, z_base + h + arch)
                is_front = (iu == steps_u) or (iv == steps_v)
                stripe = (iu % 4 == 0)
                if is_front:
                    c = AWN_D
                elif tv < 0.45:
                    c = AWN_H if (not stripe and tu < 0.5) else AWN_L
                else:
                    c = AWN_M if not stripe else AWN_D
                put(img, px, py, c)
                if is_front:
                    put(img, px, py + 1, AWN_D)

    def draw_pitched_cabin(
        img: Image.Image,
        u0: float,
        v0: float,
        du: float,
        dv: float,
        z_base: int,
        wall_h: int,
        roof_h: int,
        ridge_axis: str,
        roof_pal: tuple[RGBA, RGBA, RGBA, RGBA],
        door_side: str = "front_right",
        windows: bool = True,
        chimney: bool = False,
        two_story: bool = False,
    ) -> None:
        """
        真 2:1 等距人字坡顶木屋（垂直木板墙 + 三角山墙 + 檐下阴影 + 出檐坡屋顶 + 暖光窗与木门）
        - ridge_axis='u'：屋脊沿 u 轴（东南-西北），前右面 (u=u1) 为三角山墙，前左面 (v=v1) 为亮坡屋顶
        - ridge_axis='v'：屋脊沿 v 轴（西南-东北），前左面 (v=v1) 为三角山墙，前右面 (u=u1) 为暗坡屋顶
        """
        u1 = u0 + du
        v1 = v0 + dv
        u_mid = (u0 + u1) * 0.5
        v_mid = (v0 + v1) * 0.5

        # 1. 前左墙 (v = v1, u 从 u0 -> u1，受光面)
        n_u = max(8, int(round(du * 4)))
        for iu in range(n_u + 1):
            tu = iu / n_u
            u = u0 + du * tu
            # 若山墙在前左面 (ridge_axis=='v')，则顶部呈三角形抬升至屋脊
            extra_h = int(round(roof_h * max(0.0, 1.0 - abs(tu - 0.5) * 2.0))) if ridge_axis == "v" else 0
            tot_h = wall_h + extra_h
            px, py = iso(u, v1, z_base)
            plank_seam = (iu % 4 == 0)
            for dz in range(tot_h):
                if ridge_axis == "u" and dz >= wall_h - 2:
                    c = WALL_XD
                elif dz == 0:
                    c = WALL_D
                elif two_story and dz == wall_h // 2:
                    c = WALL_XD
                else:
                    c = WALL_D if plank_seam else (WALL_M if (iu % 4 == 1) else WALL_L)
                put(img, px, py - dz, c)
                put(img, px + 1, py - dz, c)

        # 2. 前右墙 (u = u1, v 从 v0 -> v1，背光暖暗面)
        n_v = max(8, int(round(dv * 4)))
        for iv in range(n_v + 1):
            tv = iv / n_v
            v = v0 + dv * tv
            extra_h = int(round(roof_h * max(0.0, 1.0 - abs(tv - 0.5) * 2.0))) if ridge_axis == "u" else 0
            tot_h = wall_h + extra_h
            px, py = iso(u1, v, z_base)
            plank_seam = (iv % 4 == 0)
            for dz in range(tot_h):
                if ridge_axis == "v" and dz >= wall_h - 2:
                    c = WALL_XD
                elif dz == 0:
                    c = WALL_XD
                elif two_story and dz == wall_h // 2:
                    c = WALL_XD
                else:
                    c = WALL_XD if plank_seam else (WALL_D if iv % 2 == 0 else WALL_M)
                put(img, px, py - dz, c)
                put(img, px - 1, py - dz, c)

        # 3. 墙角立柱（强化立体转角）
        px_c, py_c = iso(u1, v1, z_base)
        for dz in range(wall_h):
            put(img, px_c, py_c - dz, WALL_D)

        # 4. 木门与暖光窗户
        if door_side == "front_right":
            dm_px, dm_py = iso(u1, v_mid, z_base)
            for dx in (-1, 0, 1):
                for dz in range(5):
                    put(img, dm_px + dx, dm_py - dz, WALL_XD if (dx == 0 or dz == 4) else RAFT_D)
            if windows and dv >= 4.5:
                for vw in (v0 + dv * 0.24, v0 + dv * 0.76):
                    wx, wy = iso(u1, vw, z_base + 3)
                    put(img, wx, wy, WIN_GLOW)
                    put(img, wx, wy - 1, WIN_WARM)
            if windows and du >= 4.5:
                wx, wy = iso(u_mid, v1, z_base + 3)
                put(img, wx, wy, WIN_GLOW)
                put(img, wx + 1, wy, WIN_WARM)
                put(img, wx, wy - 1, WIN_GLOW)
                put(img, wx + 1, wy - 1, WIN_WARM)
        else:
            dm_px, dm_py = iso(u_mid, v1, z_base)
            for dx in (-1, 0, 1):
                for dz in range(5):
                    put(img, dm_px + dx, dm_py - dz, WALL_XD if (dx == 0 or dz == 4) else RAFT_D)
            if windows and dv >= 4.5:
                wx, wy = iso(u1, v_mid, z_base + 3)
                put(img, wx, wy, WIN_GLOW)
                put(img, wx, wy - 1, WIN_WARM)

        if two_story:
            # 二层高窗与阁楼气窗
            for wt in (0.3, 0.7):
                wx, wy = iso(u0 + du * wt, v1, z_base + wall_h - 4)
                put(img, wx, wy, WIN_GLOW)
                put(img, wx + 1, wy, WIN_WARM)
            gx, gy = iso(u1, v_mid, z_base + wall_h + max(2, roof_h // 2 - 1))
            put(img, gx, gy, WIN_GLOW)
            put(img, gx - 1, gy, WALL_XD)

        # 5. 出檐人字坡屋顶（按 u+v 从后往前光栅化，确保前坡自然遮挡后坡，零缝隙！）
        ov_u = 0.45 if ridge_axis == "u" else 0.75
        ov_v = 0.75 if ridge_axis == "u" else 0.45
        ru0, ru1 = u0 - ov_u, u1 + ov_u
        rv0, rv1 = v0 - ov_v, v1 + ov_v
        su = max(12, int(round((ru1 - ru0) * 4)))
        sv = max(12, int(round((rv1 - rv0) * 4)))
        samples: list[tuple[float, float, float, int]] = []
        for iu in range(su + 1):
            u = ru0 + (ru1 - ru0) * (iu / su)
            for iv in range(sv + 1):
                v = rv0 + (rv1 - rv0) * (iv / sv)
                if ridge_axis == "u":
                    dist = abs(v - v_mid) / max(0.5, dv * 0.5)
                    side = 1 if v >= v_mid else -1  # 1=前左亮坡, -1=后右暗坡
                    rib = (iu % 4 == 0)
                else:
                    dist = abs(u - u_mid) / max(0.5, du * 0.5)
                    side = 1 if u <= u_mid else -1  # 1=后左亮坡, -1=前右暗坡
                    rib = (iv % 4 == 0)
                rz = z_base + wall_h + roof_h * (1.0 - dist)
                is_ridge = dist < 0.14
                samples.append((u + v, u, v, 2 if is_ridge else (1 if side > 0 else 0) + (4 if rib else 0)))

        samples.sort(key=lambda s: s[0])
        for _, u, v, flag in samples:
            if ridge_axis == "u":
                dist = abs(v - v_mid) / max(0.5, dv * 0.5)
            else:
                dist = abs(u - u_mid) / max(0.5, du * 0.5)
            rz = z_base + wall_h + roof_h * (1.0 - dist)
            px, py = iso(u, v, rz)
            is_ridge = (flag & 3) == 2
            is_lit = (flag & 3) == 1
            is_rib = (flag & 4) != 0
            if is_ridge:
                c = roof_pal[3]
            elif is_lit:
                c = roof_pal[1] if is_rib else roof_pal[2]
            else:
                c = roof_pal[0] if is_rib else roof_pal[1]
            put(img, px, py, c)
            put(img, px, py + 1, roof_pal[0] if not is_lit else roof_pal[1])

        # 6. 可选小烟囱
        if chimney:
            ch_u = u_mid - (du * 0.15 if ridge_axis == "u" else 0.0)
            ch_v = v_mid - (0.0 if ridge_axis == "u" else dv * 0.15)
            cx_p, cy_p = iso(ch_u, ch_v, z_base + wall_h + roof_h)
            for dz in range(4):
                put(img, cx_p, cy_p - dz, PAL["stone_l"] if dz < 3 else PAL["stone_h"])
                put(img, cx_p + 1, cy_p - dz, PAL["stone_d"])

    def draw_rowboat(img: Image.Image, cu: float, cv: float, axis: str = "u", half_len: float = 4.2) -> None:
        """浮在水面的木质小舟（深色船壳 + 暖木船舱与坐板 + 吃水白浪）"""
        steps = int(round(half_len * 6))
        for i in range(-steps, steps + 1):
            t = i / max(1, steps)
            w_hull = (1.0 - t * t) * 1.65
            for iw in range(-3, 4):
                tw = iw / 3.0
                off = tw * w_hull
                if axis == "u":
                    u, v = cu + t * half_len, cv + off
                else:
                    u, v = cu + off, cv + t * half_len
                px, py = iso(u, v, 1.0)
                is_rim = abs(tw) > 0.62 or abs(t) > 0.82
                if is_rim:
                    put(img, px, py, RAFT_D)
                    put(img, px, py + 1, RAFT_XD)
                    put(img, px, py + 2, WATER_SHAD)
                    if abs(t) > 0.55 or (i % 3 == 0 and tw > 0.5):
                        put(img, px, py + 3, FOAM_M if i % 2 == 0 else FOAM_H)
                else:
                    seat = abs(t) < 0.16 or abs(abs(t) - 0.48) < 0.12
                    put(img, px, py, RAFT_HI if seat else RAFT_M)

    def draw_sailboat(img: Image.Image, cu: float, cv: float) -> None:
        """停泊在船埠外侧的白帆小渔船（稳稳浮于水面 + 吃水浪花 + 三角白帆）"""
        draw_rowboat(img, cu, cv, axis="u", half_len=4.8)
        mx, my = iso(cu - 0.5, cv, 1.5)
        # 桅杆
        for dz in range(15):
            put(img, mx, my - dz, RAFT_D if dz % 2 == 0 else RAFT_XD)
        # 主三角白帆（向左后迎风鼓起）
        for dz in range(2, 14):
            frac = (dz - 2) / 12.0
            span = max(1, int(round((1.0 - frac) * 8.5)))
            for dx in range(1, span + 1):
                c = SAIL_H if dx <= 2 else (SAIL_M if dx < span else SAIL_D)
                put(img, mx - dx, my - dz, c)
        # 前小三角帆
        for dz in range(3, 12):
            frac = (dz - 3) / 9.0
            span = max(1, int(round((1.0 - frac) * 4.2)))
            for dx in range(1, span + 1):
                put(img, mx + dx, my - dz, SAIL_M if dx < span else SAIL_D)

    # =========================================================================
    # S1：独屋木排（中央紧凑漂浮木排 + 暖橙坡顶独屋 + 前小栈道与木箱）
    # =========================================================================
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_raft_decks(s1, [(-7, -6, 6, 5), (0, 1, 9, 7)], deck_h=3, pilings=True, plank_axis="u")
    draw_pitched_cabin(
        s1, -5.5, -5.0, 7.5, 6.5, z_base=3, wall_h=8, roof_h=6,
        ridge_axis="u", roof_pal=ROOF_ORANGE, door_side="front_right", windows=True,
    )
    draw_crate(s1, 5.2, 2.2, 3)
    draw_bollard(s1, 8.2, 6.2, 3)
    draw_bollard(s1, -6.2, 4.2, 3)

    # =========================================================================
    # S2：折角作业台（L形浮排 + 左橙顶木屋 + 转角橙棚作业区 + 右青绿木屋 + 内弯小舟）
    # =========================================================================
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_raft_decks(
        s2,
        [(-15, -6, -1, 7), (-10, -12, 8, -3), (4, -10, 16, 4)],
        deck_h=3,
        pilings=True,
        plank_axis="u",
    )
    # 折角内侧小木舟（先于最前侧道具绘于水面）
    draw_rowboat(s2, 4.5, 9.0, axis="u", half_len=4.4)
    # 后转角橙色遮阳棚作业台
    draw_canopy_tent(s2, -2.5, -10.8, 6.2, 5.2, z_base=3, h=7)
    # 左翼暖橙屋顶木屋
    draw_pitched_cabin(
        s2, -13.5, -4.5, 8.2, 7.2, z_base=3, wall_h=9, roof_h=6,
        ridge_axis="u", roof_pal=ROOF_ORANGE, door_side="front_right", windows=True, chimney=True,
    )
    # 右翼青绿屋顶木屋
    draw_pitched_cabin(
        s2, 5.5, -8.5, 7.5, 6.8, z_base=3, wall_h=8, roof_h=6,
        ridge_axis="v", roof_pal=ROOF_TEAL, door_side="front_left", windows=True,
    )
    draw_crate(s2, -3.5, 3.8, 3)
    draw_crate(s2, 13.5, 1.5, 3)
    draw_bollard(s2, -13.5, 6.2, 3)
    draw_bollard(s2, 15.0, 3.2, 3)

    # =========================================================================
    # S3：回湾船埠（U形回湾木埠 + 四座撞色坡顶木屋 + 作业布棚 + 湾内木舟 + 湾外白帆船）
    # =========================================================================
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_raft_decks(
        s3,
        [
            (-18, -16, 13, -5),   # 后排主栈道
            (-19, -7, -8, 15),    # 左前长臂船埠
            (5, -8, 19, 6),       # 右侧船屋臂
        ],
        deck_h=3,
        pilings=True,
        plank_axis="u",
    )
    # 后排左：暖橙坡顶屋
    draw_pitched_cabin(
        s3, -16.5, -12.5, 7.5, 6.5, z_base=3, wall_h=8, roof_h=6,
        ridge_axis="u", roof_pal=ROOF_ORANGE, door_side="front_right", windows=True,
    )
    # 后排中：浅麦高屋顶主木屋
    draw_pitched_cabin(
        s3, -7.5, -15.5, 9.5, 8.0, z_base=3, wall_h=10, roof_h=7,
        ridge_axis="u", roof_pal=ROOF_CREAM, door_side="front_right", windows=True, chimney=True,
    )
    # 右臂：砖红顶大船屋
    draw_pitched_cabin(
        s3, 6.5, -7.2, 9.2, 8.2, z_base=3, wall_h=10, roof_h=7,
        ridge_axis="v", roof_pal=ROOF_RED, door_side="front_left", windows=True,
    )
    # 湾内停泊木舟
    draw_rowboat(s3, -1.5, 4.5, axis="u", half_len=4.4)
    # 左前长臂：橙色遮阳棚 + 青绿顶临水小屋 + 货箱栓桩
    draw_canopy_tent(s3, -17.5, -2.5, 5.8, 5.2, z_base=3, h=7)
    draw_pitched_cabin(
        s3, -16.5, 4.5, 7.2, 6.8, z_base=3, wall_h=8, roof_h=5,
        ridge_axis="u", roof_pal=ROOF_TEAL, door_side="front_right", windows=True,
    )
    draw_crate(s3, -11.5, 13.0, 3, tall=True)
    draw_lantern_post(s3, -9.2, 13.5, 3)
    draw_bollard(s3, 17.8, 4.8, 3)
    # 湾外前右：迎风白帆小船
    draw_sailboat(s3, 10.5, 12.5)

    # =========================================================================
    # S4：双翼水巷（南北双翼水上聚落 + 二层浅麦大仓 + 多色坡顶屋群 + 遮阳集市 + 中央水巷双舟 + 白帆船）
    # =========================================================================
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # --- 1. 后翼与左右双翼甲板 ---
    draw_raft_decks(
        s4,
        [
            (-22, -20, 17, -6),   # 北翼主平台
            (-25, -9, -11, 10),   # 左翼弧形水街
            (10, -9, 22, 3),      # 右翼阶梯泊船台
        ],
        deck_h=3,
        pilings=True,
        plank_axis="u",
    )
    # 北翼左：灰绿顶仓库屋
    draw_pitched_cabin(
        s4, -20.5, -17.5, 8.2, 7.2, z_base=3, wall_h=9, roof_h=6,
        ridge_axis="v", roof_pal=ROOF_SAGE, door_side="front_left", windows=True,
    )
    # 北翼中：高大二层浅麦主仓大屋（核心视觉制高点！）
    draw_pitched_cabin(
        s4, -10.5, -19.5, 13.5, 10.2, z_base=3, wall_h=14, roof_h=9,
        ridge_axis="u", roof_pal=ROOF_CREAM, door_side="front_right", windows=True, chimney=True, two_story=True,
    )
    # 北翼右：青绿顶港务屋（俯瞰右侧泊船栈台）
    draw_pitched_cabin(
        s4, 5.5, -13.0, 9.2, 7.8, z_base=3, wall_h=9, roof_h=6,
        ridge_axis="v", roof_pal=ROOF_TEAL, door_side="front_left", windows=True,
    )
    # 左翼：暖橙顶木屋 + 临水橙色集市布棚
    draw_pitched_cabin(
        s4, -23.0, -7.5, 8.0, 7.0, z_base=3, wall_h=9, roof_h=6,
        ridge_axis="u", roof_pal=ROOF_ORANGE, door_side="front_right", windows=True,
    )
    draw_canopy_tent(s4, -22.5, 1.8, 6.5, 5.6, z_base=3, h=7)
    draw_crate(s4, -14.5, 7.2, 3, tall=True)
    draw_lantern_post(s4, -12.5, 8.5, 3)
    # 右翼泊船台货箱与系缆桩
    draw_crate(s4, 17.5, -2.0, 3, tall=True)
    draw_crate(s4, 15.2, 0.2, 3, tall=False)
    draw_bollard(s4, 21.0, 2.2, 3)
    draw_lantern_post(s4, 12.0, 1.5, 3)

    # --- 2. 中央水巷：双舟并行 ---
    draw_rowboat(s4, -5.0, 1.2, axis="u", half_len=4.6)
    draw_rowboat(s4, 4.2, 4.2, axis="u", half_len=4.0)

    # --- 3. 南翼前岛浮排（隔水巷与北翼遥相呼应） ---
    draw_raft_decks(
        s4,
        [(-9, 10, 15, 22)],
        deck_h=3,
        pilings=True,
        plank_axis="v",
    )
    # 南翼左橙色集市棚
    draw_canopy_tent(s4, -7.5, 11.5, 5.5, 5.2, z_base=3, h=6)
    # 南翼中浅麦坡顶木屋
    draw_pitched_cabin(
        s4, -1.0, 11.5, 8.5, 7.5, z_base=3, wall_h=9, roof_h=6,
        ridge_axis="v", roof_pal=ROOF_CREAM, door_side="front_left", windows=True,
    )
    # 南翼右橙色集市棚 + 码头灯笼与货箱
    draw_canopy_tent(s4, 8.2, 13.0, 5.5, 5.2, z_base=3, h=6)
    draw_crate(s4, 12.2, 19.8, 3)
    draw_lantern_post(s4, -7.5, 19.5, 3)
    draw_lantern_post(s4, 13.8, 19.5, 3)

    # --- 4. 港外前右：白帆渔船 ---
    draw_sailboat(s4, 22.0, 9.2)

    base_url = "/assets/landmarks/water/floating-raft-village"
    return save_landmark(
        pub / "water/floating-raft-village",
        [s1, s2, s3, s4],
        {
            "id": "floating-raft-village",
            "name": "水上浮排渔村",
            "subtitle": "独屋木排 → 折角作业台 → 回湾船埠 → 双翼水巷",
            "theme": "water",
            "medium": "water",
            "category": "sanctuary",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.34,
            "groundShadow": "none",
            "stages": [
                {
                    "stage": 1,
                    "label": "独屋木排",
                    "minRichness": 0.0,
                    "src": f"{base_url}/stage_1.png",
                    "animFx": [
                        {"type": "swimming_fish", "dx": 0, "dy": 14, "rx": 28, "ry": 10, "count": 4, "color": "#a8ecff"},
                    ],
                },
                {
                    "stage": 2,
                    "label": "折角作业台",
                    "minRichness": 0.28,
                    "src": f"{base_url}/stage_2.png",
                    "glows": [{"dx": -14, "dy": -8, "color": "#ffe28a"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -18, "dy": -26, "seed": 11},
                        {"type": "swimming_fish", "dx": 4, "dy": 16, "rx": 34, "ry": 11, "count": 5, "color": "#a8ecff"},
                    ],
                },
                {
                    "stage": 3,
                    "label": "回湾船埠",
                    "minRichness": 0.58,
                    "src": f"{base_url}/stage_3.png",
                    "glows": [
                        {"dx": 14, "dy": -24, "color": "#ffe28a"},
                        {"dx": -42, "dy": -4, "color": "#ffd26a"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 12, "dy": -36, "seed": 23},
                        {"type": "swimming_fish", "dx": 6, "dy": 18, "rx": 42, "ry": 13, "count": 6, "color": "#ffd87a"},
                    ],
                },
                {
                    "stage": 4,
                    "label": "双翼水巷",
                    "minRichness": 0.82,
                    "src": f"{base_url}/stage_4.png",
                    "glows": [
                        {"dx": 18, "dy": -36, "color": "#ffe89a"},
                        {"dx": -40, "dy": -10, "color": "#ffd26a"},
                        {"dx": -52, "dy": 12, "color": "#ffe28a"},
                        {"dx": -8, "dy": 28, "color": "#ffe28a"},
                    ],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 14, "dy": -46, "seed": 37},
                        {"type": "swimming_fish", "dx": 2, "dy": 16, "rx": 52, "ry": 16, "count": 8, "color": "#ffd87a"},
                        {"type": "fireflies", "dx": 0, "dy": -8, "rx": 48, "ry": 18, "count": 8, "color": "#ffe48c"},
                    ],
                },
            ],
        },
    )


def build_nature_biomes(pub: Path) -> list[dict]:
    return [
        # land (4)
        craft_hexia_bamboo_pavilion(pub),
        craft_sakura_shrine_hill(pub),
        craft_vending_caravan(pub),
        craft_terraced_rice_mill(pub),
        # coast (4)
        craft_coral_lighthouse(pub),
        craft_stilt_fishing_village(pub),
        craft_shell_amphitheater(pub),
        craft_pirate_shipwreck_cove(pub),
        # water (5)
        craft_floating_torii_sanctuary(pub),
        craft_giant_lotus_island(pub),
        craft_leviathan_coral_reef(pub),
        craft_salt_stack_whirlpool(pub),
        craft_floating_raft_village(pub),
    ]
