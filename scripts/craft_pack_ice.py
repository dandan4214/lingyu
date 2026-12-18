"""
灵屿 · 冰海（ice）5 套旗舰新奇观：
1. 极地蒸汽破冰船港（polar-icebreaker-harbor）
2. 雪原沸腾蓝冰温泉谷（blue-ice-hotspring-valley）
3. 远古猛犸象冰封遗迹（frozen-mammoth-glacier）
4. 极光驯鹿雪橇驿站（aurora-reindeer-sleigh-post）
5. 冰川鲸尾破冰奇观（glacial-whale-breach）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image

from landmark_engine import (
    PAL,
    draw_3d_tapered_tube,
    draw_banner,
    draw_crystal,
    draw_gable_roof,
    draw_ground_shadow,
    draw_iso_box,
    draw_line,
    draw_pool,
    draw_thick_seg,
    hash2,
    put,
    save_landmark,
)

RGBA = tuple[int, int, int, int]

ICE4 = (PAL["ice_d"], PAL["ice_m"], PAL["ice_l"], PAL["ice_h"])
WOOD_TOP = (PAL["wood_h"], PAL["wood_l"])
WOOD_L = (PAL["wood_l"], PAL["wood_m"])
WOOD_R = (PAL["wood_m"], PAL["wood_d"])
RED_TOP = (PAL["cloth_h"], PAL["cloth_m"])
RED_L = (PAL["cloth_m"], PAL["cloth_d"])
RED_R = (PAL["cloth_d"], PAL["obs_m"])


def _ellipse(img: Image.Image, cx: float, cy: float, rx: float, ry: float, fn) -> None:
    for y in range(int(math.floor(cy - ry - 1)), int(math.ceil(cy + ry + 1)) + 1):
        for x in range(int(math.floor(cx - rx - 1)), int(math.ceil(cx + rx + 1)) + 1):
            nx = (x - cx) / max(0.5, rx)
            ny = (y - cy) / max(0.5, ry)
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny)
                if c is not None:
                    put(img, x, y, c)


def _pine_snow(img: Image.Image, cx: int, by: int, h: int) -> None:
    for dy in range(4):
        put(img, cx, by - dy, PAL["wood_d"])
    for layer in range(3):
        ly = by - 4 - layer * (h // 4)
        w = max(2, int(round((h * 0.36) * (1.0 - layer * 0.28))))
        lh = max(3, h // 3)
        for dy in range(lh):
            hw = max(0, int(round(w * (1.0 - dy / max(1, lh)))))
            for dx in range(-hw, hw + 1):
                c = PAL["snow"] if (dy >= lh - 2 or (dx <= 0 and dy % 2 == 0)) else (PAL["pine_l"] if dx <= 0 else PAL["pine_d"])
                put(img, cx + dx, ly - dy, c)


# =============================================================================
# 1. 极地蒸汽破冰船港
# =============================================================================
def craft_polar_icebreaker_harbor(pub: Path) -> dict:
    """冰海 06：极地蒸汽破冰船港：冰面浮标 → 冰间水道 → 破冰船首 → 蒸汽破冰科考船港"""
    W, H = 180, 144
    CX, CY = 90, 92

    HULL_D = (52, 54, 66, 255)
    HULL_M = (78, 82, 98, 255)
    HULL_RED = (188, 52, 44, 255)
    HULL_RED_L = (224, 82, 66, 255)

    def draw_ice_channel(img: Image.Image, cx: int, cy: int, rx: int, ry: int) -> None:
        _ellipse(
            img, cx, cy, rx, ry,
            lambda x, y, nx, ny: PAL["snow"] if (nx * nx + ny * ny) > 0.78 else (PAL["water_m"] if (x + y) % 3 == 0 else PAL["water_d"]),
        )

    def draw_icebreaker(img: Image.Image, cx: int, cy: int, scale: float, full: bool = True) -> None:
        # 2:1 斜向重型黑红破冰船体（船首向左前劈开冰层！）
        L = int(round(36 * scale))
        B = int(round(12 * scale))
        for i in range(-L, L + 1):
            t = i / max(1, L)  # -1 = 尖船首(左下), +1 = 船尾(右上)
            bx = cx + int(round(i * 0.92))
            by = cy - int(round(i * 0.44))
            width = max(1, int(round(B * (1.0 - max(0.0, (-t - 0.25) / 0.75) ** 1.3))))
            deck_h = int(round((10 if t < -0.5 else 8) * scale))
            for w_i in range(-width // 2, width // 2 + 1):
                px = bx + w_i
                py = by + w_i // 2
                for dz in range(deck_h):
                    if dz < 3:
                        c = HULL_RED_L if w_i < 0 else HULL_RED
                    elif dz < deck_h - 1:
                        c = HULL_M if w_i <= 0 else HULL_D
                    else:
                        c = PAL["ivory_h"] if abs(w_i) < width // 2 else PAL["snow"]
                    put(img, px, py - dz, c)
        # 船首飞溅碎冰块
        for sx, sy in ((-L - 2, L // 2), (-L + 2, L // 2 + 4), (-L - 5, L // 2 + 2)):
            put(img, cx + sx, cy + sy, PAL["snow"])
            put(img, cx + sx + 1, cy + sy, PAL["ice_l"])
        # 白色上层舰桥与双红黑大烟囱
        if full:
            draw_iso_box(img, cx + 6, cy - 10, int(round(11 * scale)), int(round(6 * scale)), int(round(11 * scale)),
                         (PAL["snow"], PAL["ivory_h"]), (PAL["ivory_h"], PAL["ivory_m"]), (PAL["ivory_m"], PAL["stone_m"]), PAL["stone_d"], 61)
            # 暖光驾驶舱舷窗
            for wx in range(-5, 6, 3):
                put(img, cx + 6 + wx, cy - 16, PAL["gold_h"])
            # 红黑双蒸汽烟囱
            for fx in (cx + 3, cx + 12):
                for dz in range(int(round(11 * scale))):
                    c = HULL_D if dz >= int(round(8 * scale)) else (HULL_RED_L if dz % 2 == 0 else HULL_RED)
                    put(img, fx, cy - 20 - dz, c)
                    put(img, fx + 1, cy - 20 - dz, c)
                    put(img, fx + 2, cy - 20 - dz, HULL_D)

    # S1：冰面裂痕与极地信标浮标
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_channel(s1, CX, CY + 4, 18, 8)
    draw_iso_box(s1, CX - 10, CY, 5, 3, 5, RED_TOP, RED_L, RED_R, PAL["obs_m"], 1)
    put(s1, CX - 10, CY - 7, PAL["gold_h"])

    # S2：冰间水道 + 冰上补给箱与吊臂
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_channel(s2, CX + 4, CY + 4, 30, 13)
    draw_iso_box(s2, CX - 26, CY + 6, 9, 5, 6, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 2)
    draw_iso_box(s2, CX - 16, CY - 2, 6, 3, 5, RED_TOP, RED_L, RED_R, PAL["obs_m"], 3)
    draw_icebreaker(s2, CX + 8, CY + 2, 0.55, full=False)

    # S3：重型破冰船破冰进港 + 科考补给站
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_channel(s3, CX + 4, CY + 4, 44, 18)
    draw_icebreaker(s3, CX + 4, CY + 2, 0.85, full=True)
    draw_iso_box(s3, CX - 38, CY + 12, 10, 5, 8, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 4)
    draw_gable_roof(s3, CX - 38, CY + 4, 12, 6, 5, PAL["cloth_h"], PAL["cloth_m"], PAL["snow"])

    # S4：巨型蒸汽破冰科考船港（双烟囱重船+冰上吊车+极地科考屋+彩旗）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_channel(s4, CX + 6, CY + 6, 56, 22)
    draw_icebreaker(s4, CX + 8, CY + 4, 1.15, full=True)
    # 冰岸木栈码头与极地科考屋
    draw_iso_box(s4, CX - 42, CY + 12, 16, 8, 3, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 5)
    draw_iso_box(s4, CX - 44, CY + 9, 10, 5, 9, RED_TOP, RED_L, RED_R, PAL["obs_m"], 6)
    draw_gable_roof(s4, CX - 44, CY, 12, 6, 5, PAL["snow"], PAL["ice_l"], PAL["snow"])
    # 黄色冰上吊臂
    draw_line(s4, CX - 30, CY + 8, CX - 30, CY - 14, PAL["gold_m"])
    draw_line(s4, CX - 30, CY - 14, CX - 14, CY - 18, PAL["gold_h"])
    draw_line(s4, CX - 14, CY - 18, CX - 14, CY - 6, PAL["stone_h"])
    # 旗杆与飘扬彩旗（与舰桥无缝连接，零悬空！）
    draw_line(s4, CX + 14, CY - 20, CX + 14, CY - 34, PAL["stone_h"])
    draw_banner(s4, CX + 14, CY - 34, 10, 3)

    base = "/assets/landmarks/ice/polar-icebreaker-harbor"
    return save_landmark(
        pub / "ice/polar-icebreaker-harbor",
        [s1, s2, s3, s4],
        {
            "id": "polar-icebreaker-harbor",
            "name": "极地蒸汽破冰船港",
            "subtitle": "冰面浮标 → 冰间水道 → 破冰船首 → 蒸汽破冰科考船港",
            "theme": "ice",
            "medium": "ice",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "冰面浮标", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": -10, "dy": -7, "color": "#ffe28a"}]},
                {"stage": 2, "label": "冰间水道", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "破冰进港", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 10, "dy": -14, "color": "#fff0a0"}],
                 "animFx": [{"type": "chimney_smoke", "dx": 7, "dy": -28, "seed": 61}]},
                {
                    "stage": 4,
                    "label": "破冰科考港",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 14, "dy": -14, "color": "#fff0a0"}, {"dx": -44, "dy": 4, "color": "#ffe28a"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 11, "dy": -32, "seed": 62},
                        {"type": "chimney_smoke", "dx": 20, "dy": -32, "seed": 63},
                        {"type": "snowfall", "dx": 0, "dy": -34, "span": 64, "count": 12},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 2. 雪原沸腾蓝冰温泉谷
# =============================================================================
def craft_blue_ice_hotspring_valley(pub: Path) -> dict:
    """冰海 07：雪原沸腾蓝冰温泉谷：雪地热泉眼 → 蓝冰温泉池 → 雾汽温泉石潭 → 极地蓝冰温泉圣谷"""
    W, H = 180, 138
    CX, CY = 90, 90

    SPA4 = ((52, 168, 206, 255), (86, 206, 232, 255), (146, 236, 248, 255), (226, 252, 255, 255))

    def draw_ice_cliff(img: Image.Image, cx: int, by: int, rx: int, h: int, seed: int) -> None:
        for dz in range(h):
            t = dz / max(1, h - 1)
            crx = max(2, int(round(rx * (1.0 - t * 0.48))))
            for dx in range(-crx, crx + 1):
                c = PAL["snow"] if dz >= h - 3 else (PAL["ice_h"] if dx < -crx // 3 else (PAL["ice_l"] if dx <= crx // 3 else PAL["ice_d"]))
                put(img, cx + dx, by - dz, c)

    def draw_lantern_stone(img: Image.Image, cx: int, by: int) -> None:
        for dy in range(6):
            put(img, cx, by - dy, PAL["stone_m"] if dy < 4 else PAL["gold_h"])
            put(img, cx - 1, by - dy, PAL["stone_l"] if dy < 4 else PAL["gold_l"])
        put(img, cx, by - 6, PAL["snow"])

    # S1：雪地冒热气的碧蓝小泉眼
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_pool(s1, CX, CY + 2, 15, 7, SPA4, PAL["snow"], PAL["ice_m"])
    draw_lantern_stone(s1, CX - 14, CY + 2)

    # S2：阶梯蓝冰温泉池 + 积雪冰崖
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_cliff(s2, CX - 24, CY - 2, 12, 16, 21)
    draw_pool(s2, CX + 2, CY + 4, 28, 12, SPA4, PAL["snow"], PAL["ice_m"])
    draw_lantern_stone(s2, CX - 18, CY + 10)
    draw_lantern_stone(s2, CX + 26, CY + 4)

    # S3：双层雾汽蓝冰温泉潭（上下池严格分离零重合！中间由雪岩坝与温泉白瀑衔接）
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_cliff(s3, CX - 38, CY - 10, 15, 22, 31)
    draw_ice_cliff(s3, CX + 38, CY - 10, 14, 18, 32)
    draw_pool(s3, CX - 18, CY - 12, 18, 7, SPA4, PAL["snow"], PAL["ice_m"])
    draw_pool(s3, CX + 10, CY + 12, 28, 11, SPA4, PAL["snow"], PAL["ice_m"])
    # 连接上下温泉池的洁白跌水小瀑
    for dy in range(11):
        put(s3, CX - 6, CY - 6 + dy, PAL["snow"] if dy % 2 == 0 else SPA4[3])
        put(s3, CX - 5, CY - 6 + dy, SPA4[2])
    _pine_snow(s3, CX - 48, CY + 6, 16)
    _pine_snow(s3, CX + 46, CY + 2, 15)
    draw_lantern_stone(s3, CX - 24, CY + 14)
    draw_lantern_stone(s3, CX + 38, CY + 12)

    # S4：极地蓝冰温泉圣谷（上下双池严格错位零重合 + 阶梯雪岩瀑布 + 暖木汤屋 + 雪松环绕）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_cliff(s4, CX - 46, CY - 12, 17, 28, 41)
    draw_ice_cliff(s4, CX + 44, CY - 12, 16, 24, 42)
    draw_crystal(s4, CX - 48, CY - 36, 12, 3, ICE4)
    draw_crystal(s4, CX + 46, CY - 32, 10, 3, ICE4)
    # 上层高位蓝冰温泉池（后左，与下池清晰错开绝不重叠！）
    draw_pool(s4, CX - 22, CY - 14, 20, 8, SPA4, PAL["snow"], PAL["ice_m"])
    # 阶梯雪岩分隔坝
    draw_iso_box(s4, CX - 10, CY - 2, 16, 4, 4, (PAL["snow"], PAL["ice_h"]), (PAL["ice_h"], PAL["ice_l"]), (PAL["ice_l"], PAL["ice_m"]), PAL["ice_d"], 44)
    # 下层主碧蓝温泉池（前右）
    draw_pool(s4, CX + 12, CY + 14, 32, 12, SPA4, PAL["snow"], PAL["ice_m"])
    # 温泉白瀑从上池倾泻至下池
    for dy in range(13):
        put(s4, CX - 8, CY - 7 + dy, PAL["snow"] if dy % 2 == 0 else SPA4[3])
        put(s4, CX - 7, CY - 7 + dy, SPA4[2])
        put(s4, CX - 6, CY - 7 + dy, PAL["snow"] if dy % 2 == 1 else SPA4[3])
    # 池畔暖木汤亭（独立落于后右雪岸）
    draw_iso_box(s4, CX + 28, CY - 8, 10, 5, 9, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 43)
    draw_gable_roof(s4, CX + 28, CY - 17, 13, 7, 6, PAL["snow"], PAL["ice_l"], PAL["snow"])
    put(s4, CX + 28, CY - 12, PAL["gold_h"])
    _pine_snow(s4, CX - 56, CY + 8, 18)
    _pine_snow(s4, CX + 54, CY + 8, 17)
    for lx, ly in ((-30, 12), (-10, 22), (44, 14)):
        draw_lantern_stone(s4, CX + lx, CY + ly)

    base = "/assets/landmarks/ice/blue-ice-hotspring-valley"
    return save_landmark(
        pub / "ice/blue-ice-hotspring-valley",
        [s1, s2, s3, s4],
        {
            "id": "blue-ice-hotspring-valley",
            "name": "雪原沸腾蓝冰温泉谷",
            "subtitle": "雪地热泉眼 → 蓝冰温泉池 → 雾汽温泉石潭 → 极地蓝冰温泉圣谷",
            "theme": "ice",
            "medium": "ice",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "雪地热泉眼", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": -14, "dy": -2, "color": "#ffe28a"}]},
                {"stage": 2, "label": "蓝冰温泉池", "minRichness": 0.28, "src": f"{base}/stage_2.png",
                 "animFx": [{"type": "chimney_smoke", "dx": 2, "dy": 0, "seed": 71}]},
                {"stage": 3, "label": "雾汽温泉潭", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "chimney_smoke", "dx": -6, "dy": -6, "seed": 72}, {"type": "chimney_smoke", "dx": 10, "dy": 8, "seed": 73}]},
                {
                    "stage": 4,
                    "label": "蓝冰温泉圣谷",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 28, "dy": -12, "color": "#fff0a0"}, {"dx": -30, "dy": 10, "color": "#ffe28a"}, {"dx": 0, "dy": 18, "color": "#ffe28a"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": -8, "dy": -10, "seed": 74},
                        {"type": "chimney_smoke", "dx": 8, "dy": 6, "seed": 75},
                        {"type": "aurora_ribbon", "dx": 0, "dy": -46, "span": 64, "intensity": 0.9},
                        {"type": "snowfall", "dx": 0, "dy": -36, "span": 64, "count": 10},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 3. 远古猛犸象冰封遗迹
# =============================================================================
def craft_frozen_mammoth_glacier(pub: Path) -> dict:
    """冰海 08：远古猛犸象冰封遗迹：冰尖象牙 → 融冰象首 → 冰壁巨影 → 冰川猛犸象遗迹"""
    W, H = 180, 144
    CX, CY = 90, 92

    FUR_D = (74, 46, 32, 255)
    FUR_M = (112, 72, 46, 255)
    FUR_L = (148, 98, 62, 255)

    def draw_tusk(img: Image.Image, sx: int, sy: int, scale: float, side: int = -1) -> None:
        """标志性先下弯、再向前高高上翘的巨大猛犸象牙！"""
        pts = [
            (sx, sy, 2.8 * scale),
            (sx + side * 8 * scale, sy + 6 * scale, 2.5 * scale),
            (sx + side * 17 * scale, sy + 4 * scale, 2.0 * scale),
            (sx + side * 22 * scale, sy - 6 * scale, 1.3 * scale),
            (sx + side * 20 * scale, sy - 14 * scale, 0.8 * scale),
        ]
        draw_3d_tapered_tube(img, pts, (PAL["stone_m"], PAL["ivory_d"], PAL["ivory_m"], PAL["ivory_h"], PAL["snow"]))

    def draw_mammoth(img: Image.Image, cx: int, cy: int, scale: float, reveal: int = 4) -> None:
        """
        一眼认出的真实长毛猛犸象解剖造型（高耸圆拱头顶 + 明显斜坡驼背肩峰 + 蓬松长棕毛裙边 + 粗长卷鼻 + 巨型上翘双象牙 + 小圆耳！）：
        """
        ICE_SHAD = (108, 152, 182, 255)
        FUR_XD = (52, 30, 20, 255)
        FUR_H = (178, 122, 76, 255)
        FUR5 = (FUR_XD, FUR_D, FUR_M, FUR_L, FUR_H)
        draw_ground_shadow(img, cx + 4 * scale, cy + 16 * scale, 24 * scale, 8 * scale, ICE_SHAD, PAL["ice_m"])
        if reveal >= 3:
            # 1. 四条粗壮柱状象腿（加高直连躯干内部，绝不和身子脱节！）
            for lx, ly_off in ((-4, 15), (4, 16), (16, 15), (23, 14)):
                ix = int(round(cx + lx * scale))
                iy = int(round(cy + ly_off * scale))
                draw_ground_shadow(img, ix, iy + 1, 4.5 * scale, 2 * scale, ICE_SHAD)
                for dz in range(int(round(18 * scale))):
                    w_leg = 2.8 + (dz / max(1.0, 18 * scale)) * 1.4
                    for dx in range(-int(round(w_leg * scale)), int(round(w_leg * scale)) + 1):
                        c = FUR_L if (dx < 0 and (dx + dz) % 3 != 0) else (FUR_M if dx <= 1 else FUR_XD)
                        put(img, ix + dx, iy - dz, c)
                put(img, ix - 1, iy, PAL["ivory_d"])
                put(img, ix + 1, iy, PAL["ivory_d"])
            # 2. 雄壮饱满的猛犸象躯干（高耸肩峰 + 饱满圆润臀部，与腿根完全融合一体！）
            draw_3d_tapered_tube(
                img,
                [
                    (cx + 23 * scale, cy - 3 * scale, 11.4 * scale),
                    (cx + 12 * scale, cy - 6 * scale, 13.2 * scale),
                    (cx + 1 * scale, cy - 10 * scale, 14.2 * scale),
                ],
                FUR5,
            )
            # 躯干下摆与腿根无缝融合的波浪长毛裙边（自躯干下部自然过渡覆盖大腿，彻底消除脱节断层！）
            for mx in range(-int(round(6 * scale)), int(round(27 * scale))):
                hang = int(round((5.0 + math.sin(mx * 0.7) * 1.8) * scale))
                for dy in range(hang):
                    c = FUR_M if dy < hang * 0.45 else (FUR_D if dy < hang - 1 else FUR_XD)
                    put(img, cx + mx, int(round(cy + 1 * scale)) + dy, c)
            # 自然垂落的长毛短尾（绝无杂物遮挡！）
            draw_thick_seg(
                img,
                cx + 31 * scale, cy - 3 * scale,
                cx + 35 * scale, cy + 6 * scale,
                1.6 * scale, 1.0 * scale, (FUR_XD, FUR_D, FUR_M, FUR_L),
            )
        # 3. 标志性高耸圆顶头冠 + 清晰立体扇形象耳 + 灵动眼睛
        hx = int(round(cx - 8 * scale))
        hy = int(round(cy - 13 * scale))
        _ellipse(img, hx, hy, 9.5 * scale, 11.5 * scale,
                 lambda x, y, nx, ny: FUR_H if (ny < -0.4 and nx < 0.1) else (FUR_L if ny < 0.05 else (FUR_M if ny < 0.5 else FUR_XD)))
        # 清晰立体高辨识度猛犸扇形耳（深棕耳廓内影 + 浅棕高光耳缘，立在头侧绝不塌陷！）
        _ellipse(img, hx + 6.5 * scale, hy - 1.5 * scale, 4.2 * scale, 5.8 * scale,
                 lambda x, y, nx, ny: FUR_XD if (nx < -0.25) else (FUR_H if nx > 0.45 else FUR_M))
        put(img, hx - int(round(4 * scale)), hy + int(round(1 * scale)), (24, 18, 16, 255))
        put(img, hx - int(round(4 * scale)), hy, PAL["snow"])
        # 4. 粗壮长卷象鼻（末端优雅向前勾起）
        trunk_pts = [
            (hx - 6 * scale, hy + 4 * scale, 3.6 * scale),
            (hx - 10 * scale, hy + 12 * scale, 2.7 * scale),
            (hx - 9 * scale, hy + 20 * scale, 2.0 * scale),
            (hx - 14 * scale, hy + 22 * scale, 1.5 * scale),
        ]
        draw_3d_tapered_tube(img, trunk_pts, FUR5)
        # 5. 一对标志性巨大弯翘象牙！
        draw_tusk(img, hx - int(round(5 * scale)), hy + int(round(7 * scale)), scale, side=-1)
        draw_tusk(img, hx + int(round(1 * scale)), hy + int(round(8 * scale)), scale * 0.88, side=-1)

    def draw_glacier_wall(img: Image.Image, cx: int, by: int, rx: int, h: int) -> None:
        for dz in range(h):
            t = dz / max(1, h - 1)
            crx = max(3, int(round(rx * (1.0 - t * 0.36))))
            for dx in range(-crx, crx + 1):
                # 半冰晶折射切面纹路
                facet = (dx + dz) % 7 == 0
                c = PAL["snow"] if (dz >= h - 3 or facet) else (PAL["ice_h"] if dx < 0 else (PAL["ice_l"] if dx < crx // 2 else PAL["ice_m"]))
                put(img, cx + dx, by - dz, c)

    # S1：冰封雪丘露出弯曲象牙尖
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_glacier_wall(s1, CX + 4, CY + 4, 18, 16)
    draw_tusk(s1, CX - 6, CY - 2, 0.85, side=-1)

    # S2：冰层融出猛犸象头与双牙
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_glacier_wall(s2, CX + 10, CY + 4, 24, 24)
    draw_mammoth(s2, CX + 2, CY + 2, 0.85, reveal=2)

    # S3：透明蓝冰裂壁显露大半身躯 + 科考帐篷
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_glacier_wall(s3, CX + 16, CY + 2, 30, 32)
    draw_mammoth(s3, CX - 2, CY + 2, 1.05, reveal=3)
    draw_gable_roof(s3, CX - 38, CY + 12, 9, 5, 7, PAL["cloth_h"], PAL["cloth_m"], PAL["gold_h"])

    # S4：冰川裂谷完全揭开完整远古猛犸巨像 + 晶莹冰柱拱壁（干净纯粹，去掉尾巴旁干扰视觉的木箱与帐篷！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_glacier_wall(s4, CX + 20, CY - 2, 34, 42)
    draw_crystal(s4, CX + 38, CY - 34, 15, 4, ICE4)
    draw_crystal(s4, CX - 36, CY - 14, 12, 3, ICE4)
    draw_crystal(s4, CX - 44, CY + 12, 9, 3, ICE4)
    draw_mammoth(s4, CX - 4, CY + 2, 1.32, reveal=4)

    base = "/assets/landmarks/ice/frozen-mammoth-glacier"
    return save_landmark(
        pub / "ice/frozen-mammoth-glacier",
        [s1, s2, s3, s4],
        {
            "id": "frozen-mammoth-glacier",
            "name": "远古猛犸象冰封遗迹",
            "subtitle": "冰尖象牙 → 融冰象首 → 冰壁巨影 → 冰川猛犸象遗迹",
            "theme": "ice",
            "medium": "ice",
            "category": "wonder",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "soft",
            "stages": [
                {"stage": 1, "label": "冰尖象牙", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "融冰象首", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "冰壁巨影", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "snowfall", "dx": 0, "dy": -34, "span": 52, "count": 8}]},
                {
                    "stage": 4,
                    "label": "冰封猛犸遗迹",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -44, "dy": 12, "color": "#ffe28a"}, {"dx": 38, "dy": -40, "color": "#ccf8ff"}],
                    "animFx": [
                        {"type": "aurora_ribbon", "dx": 0, "dy": -48, "span": 66, "intensity": 0.95},
                        {"type": "snowfall", "dx": 0, "dy": -38, "span": 64, "count": 12},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 4. 极光驯鹿雪橇驿站
# =============================================================================
def craft_aurora_reindeer_sleigh_post(pub: Path) -> dict:
    """冰海 09：极光驯鹿雪橇驿站：雪地路标 → 驯鹿围栏 → 木构雪橇库 → 极光驯鹿起飞驿站"""
    W, H = 182, 140
    CX, CY = 91, 90

    def draw_reindeer(img: Image.Image, cx: int, cy: int) -> None:
        draw_ground_shadow(img, cx, cy + 4, 5, 2, (118, 160, 188, 255))
        for dx in range(-4, 5):
            for dy in range(-2, 2):
                put(img, cx + dx, cy + dy, PAL["wood_l"] if dy < 0 else PAL["wood_m"])
        for lx in (-3, -1, 2, 4):
            put(img, cx + lx, cy + 2, PAL["wood_d"])
            put(img, cx + lx, cy + 3, PAL["wood_d"])
        put(img, cx - 5, cy - 3, PAL["wood_l"])
        put(img, cx - 6, cy - 3, PAL["cloth_h"])
        put(img, cx - 5, cy - 5, PAL["ivory_h"])
        put(img, cx - 6, cy - 6, PAL["ivory_h"])
        put(img, cx - 4, cy - 6, PAL["ivory_h"])

    def draw_sleigh(img: Image.Image, cx: int, cy: int) -> None:
        draw_ground_shadow(img, cx, cy + 5, 11, 3, (118, 160, 188, 255))
        draw_line(img, cx - 10, cy + 4, cx + 10, cy + 4, PAL["gold_h"])
        put(img, cx - 11, cy + 3, PAL["gold_h"])
        put(img, cx - 12, cy + 2, PAL["gold_h"])
        for dx in range(-8, 9):
            for dy in range(-4, 3):
                put(img, cx + dx, cy + dy, PAL["cloth_h"] if dy < 0 else PAL["cloth_d"])
        # 发光彩礼盒
        for gx, gc in ((-4, PAL["gold_h"]), (0, PAL["tech_m"]), (4, PAL["leaf_h"])):
            for dy in range(4):
                put(img, cx + gx, cy - 5 - dy, gc)
                put(img, cx + gx + 1, cy - 5 - dy, gc)

    # S1：雪地暖灯路标与雪松
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _pine_snow(s1, CX - 10, CY + 2, 16)
    for dy in range(12):
        put(s1, CX + 6, CY + 4 - dy, PAL["wood_d"])
    put(s1, CX + 8, CY - 6, PAL["gold_h"])

    # S2：驯鹿围栏 + 2 只驯鹿
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _pine_snow(s2, CX - 26, CY - 2, 18)
    draw_line(s2, CX - 18, CY + 10, CX + 22, CY + 10, PAL["wood_m"])
    draw_reindeer(s2, CX - 6, CY + 2)
    draw_reindeer(s2, CX + 12, CY + 4)

    # S3：北欧木构雪橇库 + 停泊红雪橇与驯鹿队
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _pine_snow(s3, CX - 42, CY - 4, 20)
    _pine_snow(s3, CX + 40, CY - 6, 18)
    draw_iso_box(s3, CX + 12, CY - 4, 16, 8, 12, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 91)
    draw_gable_roof(s3, CX + 12, CY - 16, 19, 10, 8, PAL["snow"], PAL["ice_l"], PAL["snow"])
    put(s3, CX + 12, CY - 9, PAL["gold_h"])
    draw_sleigh(s3, CX - 8, CY + 12)
    draw_reindeer(s3, CX - 28, CY + 12)

    # S4：极光驯鹿雪橇起飞驿站（双层尖顶驿站+发光跑道+四驯鹿牵引满载彩礼雪橇！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    _pine_snow(s4, CX - 56, CY - 4, 22)
    _pine_snow(s4, CX + 54, CY - 6, 20)
    _pine_snow(s4, CX + 40, CY - 18, 16)
    # 主双层木构雪橇驿站（偏后右）
    draw_iso_box(s4, CX + 18, CY - 8, 20, 10, 14, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 92)
    draw_gable_roof(s4, CX + 18, CY - 22, 23, 12, 9, PAL["cloth_h"], PAL["cloth_d"], PAL["snow"])
    draw_iso_box(s4, CX + 10, CY - 26, 9, 5, 10, WOOD_TOP, WOOD_L, WOOD_R, PAL["wood_d"], 93)
    draw_gable_roof(s4, CX + 10, CY - 36, 11, 6, 6, PAL["snow"], PAL["ice_l"], PAL["snow"])
    put(s4, CX + 10, CY - 31, PAL["gold_h"])
    put(s4, CX + 22, CY - 14, PAL["gold_h"])
    draw_banner(s4, CX + 12, CY - 44, 11, 3)
    # 发光跑道灯柱与雪橇导轨（连续贯通无断层）
    draw_line(s4, CX - 44, CY + 19, CX + 28, CY + 19, PAL["ice_h"])
    for lx in (-44, -26, -8, 10, 28):
        for dy in range(4):
            put(s4, CX + lx, CY + 19 - dy, PAL["wood_d"] if dy < 3 else PAL["gold_h"])
    # 满载彩礼的华丽雪橇 + 4 只排成双列的驯鹿队！
    draw_sleigh(s4, CX + 6, CY + 12)
    draw_line(s4, CX - 4, CY + 12, CX - 44, CY + 10, PAL["gold_l"])
    draw_reindeer(s4, CX - 16, CY + 12)
    draw_reindeer(s4, CX - 26, CY + 6)
    draw_reindeer(s4, CX - 34, CY + 14)
    draw_reindeer(s4, CX - 44, CY + 8)

    base = "/assets/landmarks/ice/aurora-reindeer-sleigh-post"
    return save_landmark(
        pub / "ice/aurora-reindeer-sleigh-post",
        [s1, s2, s3, s4],
        {
            "id": "aurora-reindeer-sleigh-post",
            "name": "极光驯鹿雪橇驿站",
            "subtitle": "雪地路标 → 驯鹿围栏 → 木构雪橇库 → 极光驯鹿起飞驿站",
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
                {"stage": 1, "label": "雪地路标", "minRichness": 0.0, "src": f"{base}/stage_1.png", "glows": [{"dx": 8, "dy": -6, "color": "#ffe28a"}]},
                {"stage": 2, "label": "驯鹿围栏", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "木构雪橇库", "minRichness": 0.58, "src": f"{base}/stage_3.png", "glows": [{"dx": 12, "dy": -9, "color": "#fff0a0"}],
                 "animFx": [{"type": "chimney_smoke", "dx": 16, "dy": -24, "seed": 81}]},
                {
                    "stage": 4,
                    "label": "极光雪橇驿站",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": 10, "dy": -31, "color": "#fff0a0"}, {"dx": 22, "dy": -14, "color": "#ffe28a"}, {"dx": -26, "dy": 24, "color": "#ffd26a"}],
                    "animFx": [
                        {"type": "chimney_smoke", "dx": 18, "dy": -32, "seed": 82},
                        {"type": "aurora_ribbon", "dx": 0, "dy": -48, "span": 66, "intensity": 1.0},
                        {"type": "snowfall", "dx": 0, "dy": -38, "span": 66, "count": 14},
                    ],
                },
            ],
        },
    )


# =============================================================================
# 5. 冰川鲸尾破冰奇观
# =============================================================================
def craft_glacial_whale_breach(pub: Path) -> dict:
    """冰海 10：冰川鲸尾破冰奇观：冰裂水圈 → 巨鲸背鳍 → 破冰巨尾 → 极地蓝鲸跃冰奇观"""
    W, H = 184, 148
    CX, CY = 92, 96

    WH_XD = (28, 56, 98, 255)
    WH_D = (44, 88, 142, 255)
    WH_M = (74, 134, 194, 255)
    WH_L = (128, 186, 232, 255)
    WH_BELLY = (218, 238, 252, 255)

    def draw_ice_hole(img: Image.Image, cx: int, cy: int, rx: int, ry: int) -> None:
        """锯齿状碎裂冰面 + 放射状深蓝裂纹 + 向四周翻起飞溅的碎冰块（绝非规整圆洞！）"""
        # 1. 放射状暗蓝冰面裂纹（向四周冰原延伸）
        for deg in range(15, 360, 42):
            rad = math.radians(deg)
            x1 = cx + int(round(math.cos(rad) * (rx + 18)))
            y1 = cy + int(round(math.sin(rad) * (ry + 9)))
            draw_line(img, cx, cy, x1, y1, (32, 74, 118, 255))
        # 2. 不规则锯齿裂冰水洞
        for dy in range(-ry - 4, ry + 5):
            for dx in range(-rx - 4, rx + 5):
                ang = math.atan2(dy / max(1, ry), dx / max(1, rx))
                jag = 1.0 + 0.14 * math.sin(ang * 7.0 + 0.5) + 0.08 * math.cos(ang * 11.0)
                d = math.hypot(dx / max(1, rx * jag), dy / max(1, ry * jag))
                if d <= 1.0:
                    if d > 0.84:
                        c = PAL["snow"] if dy < 0 else PAL["ice_h"]
                    else:
                        c = PAL["water_m"] if (dx + dy) % 3 == 0 else PAL["water_d"]
                    put(img, cx + dx, cy + dy, c)
        # 3. 沿裂口四周向斜上方翘起的碎冰板！
        for deg in range(0, 360, 48):
            rad = math.radians(deg)
            fx = cx + int(round(math.cos(rad) * (rx * 0.96)))
            fy = cy + int(round(math.sin(rad) * (ry * 0.96)))
            for dz in range(5):
                for ox in range(-3, 4):
                    if abs(ox) + dz <= 5:
                        put(img, fx + ox, fy - dz, PAL["snow"] if dz >= 3 else (PAL["ice_h"] if ox <= 0 else PAL["ice_m"]))

    def draw_breaching_whale(img: Image.Image, cx: int, cy: int, scale: float) -> None:
        """
        经典写实鲸鱼破冰奇观（100% 一眼认出的座头鲸标志剪影！）：
        - 主角：高高垂直竖起、优雅宽展的双叶弧形巨型鲸尾（Fluke），带清晰中央 V 型尾缺口、浅白尾腹花纹与飞溅冰浪！
        - 左侧破冰水面：圆润光滑的蓝鲸拱背与高耸洁白呼吸喷泉水柱！
        """
        # 1. 左侧冰水洞中微微浮出的蓝鲸拱背 + 高耸喷泉水柱
        _ellipse(img, cx - int(round(22 * scale)), cy + int(round(5 * scale)), 16 * scale, 7 * scale,
                 lambda x, y, nx, ny: None if ny > 0.35 else (WH_L if ny < -0.35 else (WH_M if ny < 0.05 else WH_D)))
        for dz in range(int(round(20 * scale))):
            px = cx - int(round(26 * scale))
            py = cy - int(round(1 * scale)) - dz
            put(img, px, py, PAL["snow"] if dz % 2 == 0 else PAL["water_p"])
            if dz > int(round(12 * scale)):
                sp = dz - int(round(12 * scale))
                put(img, px - sp, py, PAL["snow"])
                put(img, px + sp, py, PAL["snow"])

        # 2. 绝对主角：右侧破冰高高竖起的巨大优雅双叶座头鲸尾鳍（经典鲸尾剪影！）
        tx = cx + int(round(12 * scale))
        ty = cy + int(round(6 * scale))
        stem_h = int(round(24 * scale))
        # 粗壮优雅微弯的尾柄（自水面向上平滑收细）
        for dz in range(stem_h):
            t = dz / max(1, stem_h - 1)
            ox = int(round(math.sin(t * 1.8) * 3.5 * scale))
            hw = max(2, int(round((7.5 - t * 3.8) * scale)))
            for dx in range(-hw, hw + 1):
                c = WH_L if dx < -hw // 3 else (WH_M if dx <= hw // 3 else (WH_D if dx < hw - 1 else WH_XD))
                put(img, tx + ox + dx, ty - dz, c)
        # 宽大宏伟的弧形双叶尾鳍（左叶略高、右叶略展，中间经典 V 字缺口，尾缘波浪曲线！）
        fx0 = tx + int(round(math.sin(1.8) * 3.5 * scale))
        fy0 = ty - stem_h + 2
        for side in (-1, 1):
            span = int(round(30 * scale))
            for i in range(span):
                u = i / max(1, span - 1)
                px = fx0 + side * i
                # 经典优雅海鸥翼形鲸尾曲线（先微上扬再外掠收尖）
                wing_y = fy0 - int(round((math.sin(u * math.pi * 0.72) * 10 - u * 4 + (3 if side < 0 else 0)) * scale))
                # 翼宽：近中轴厚实，向翼尖流畅收尖
                h_blade = max(1, int(round(((1.0 - u ** 1.15) * 12.5 + 1.5) * scale)))
                # 中央 V 字尾缺口
                if i < int(round(3 * scale)):
                    wing_y += int(round((3 - i) * 0.8))
                for dy in range(h_blade):
                    frac = dy / max(1, h_blade - 1)
                    if frac < 0.16:
                        c = WH_L
                    elif frac < 0.55:
                        c = WH_M if u < 0.7 else WH_D
                    elif frac < 0.82 and u < 0.65:
                        c = WH_BELLY if (px + dy) % 3 != 0 else WH_L  # 座头鲸标志性雪白尾腹斑纹！
                    else:
                        c = WH_XD
                    put(img, px, wing_y + dy, c)
        # 尾柄入水处激起的洁白浪花飞沫
        for sx in range(-18, 22, 3):
            put(img, tx + int(round(sx * scale)), ty + 1, PAL["snow"] if sx % 6 == 0 else PAL["water_p"])

    def draw_whale_tail(img: Image.Image, cx: int, cy: int, scale: float) -> None:
        # 高高扬起的经典双叶蓝鲸尾鳍
        for dz in range(int(round(18 * scale))):
            t = dz / max(1.0, 18 * scale)
            w = max(2, int(round((4.5 - t * 2.0) * scale)))
            for dx in range(-w, w + 1):
                put(img, cx + dx, cy - dz, WH_M if dx <= 0 else WH_XD)
        ty = cy - int(round(17 * scale))
        for side in (-1, 1):
            for i in range(int(round(16 * scale))):
                u = i / max(1.0, 16 * scale)
                fx = cx + side * int(round(i * 1.1))
                fy = ty - int(round(math.sin(u * math.pi * 0.8) * 6 * scale))
                h = max(1, int(round((1.0 - u) * 6.5 * scale)))
                for dy in range(h):
                    put(img, fx, fy + dy, WH_L if dy < 2 else (WH_M if dy < h - 1 else WH_XD))

    # S1：冰裂圆孔与蓝鲸呼吸水柱
    s1 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_hole(s1, CX, CY + 4, 20, 9)
    for dy in range(14):
        put(s1, CX, CY - dy, PAL["snow"] if dy % 2 == 0 else PAL["water_h"])
        if dy > 9:
            put(s1, CX - (dy - 9), CY - dy, PAL["water_p"])
            put(s1, CX + (dy - 9), CY - dy, PAL["water_p"])

    # S2：宽大冰裂洞口 + 蓝鲸光滑背部浮出
    s2 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_hole(s2, CX, CY + 4, 32, 13)
    _ellipse(s2, CX, CY + 1, 18, 8, lambda x, y, nx, ny: WH_L if ny < -0.2 else (WH_M if ny < 0.35 else WH_D))
    draw_crystal(s2, CX - 34, CY + 4, 12, 3, ICE4)

    # S3：巨鲸破冰甩尾奇观 + 浮冰晶柱
    s3 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_hole(s3, CX, CY + 6, 44, 17)
    draw_whale_tail(s3, CX + 4, CY + 2, 1.1)
    draw_crystal(s3, CX - 44, CY + 2, 16, 4, ICE4)
    draw_crystal(s3, CX + 44, CY + 4, 14, 4, ICE4)

    # S4：极地巨型蓝鲸破冰平游奇观（一整条比例完全协调的破冰巨鲸 + 连贯宽大浮水鲸尾 + 喷涌水柱 + 碎冰柱！）
    s4 = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw_ice_hole(s4, CX, CY + 8, 56, 21)
    draw_crystal(s4, CX - 54, CY + 4, 20, 5, ICE4)
    draw_crystal(s4, CX + 52, CY, 18, 4, ICE4)
    draw_breaching_whale(s4, CX - 4, CY + 2, 1.24)

    base = "/assets/landmarks/ice/glacial-whale-breach"
    return save_landmark(
        pub / "ice/glacial-whale-breach",
        [s1, s2, s3, s4],
        {
            "id": "glacial-whale-breach",
            "name": "冰川鲸尾破冰奇观",
            "subtitle": "冰裂水圈 → 巨鲸背鳍 → 破冰巨尾 → 极地蓝鲸跃冰奇观",
            "theme": "ice",
            "medium": "ice",
            "category": "nature",
            "logicalWidth": W,
            "logicalHeight": H,
            "anchorX": CX,
            "anchorY": CY,
            "footprintRadius": 0.36,
            "groundShadow": "none",
            "stages": [
                {"stage": 1, "label": "冰裂水圈", "minRichness": 0.0, "src": f"{base}/stage_1.png"},
                {"stage": 2, "label": "巨鲸背鳍", "minRichness": 0.28, "src": f"{base}/stage_2.png"},
                {"stage": 3, "label": "破冰巨尾", "minRichness": 0.58, "src": f"{base}/stage_3.png",
                 "animFx": [{"type": "snowfall", "dx": 0, "dy": -34, "span": 54, "count": 10}]},
                {
                    "stage": 4,
                    "label": "蓝鲸跃冰奇观",
                    "minRichness": 0.82,
                    "src": f"{base}/stage_4.png",
                    "glows": [{"dx": -14, "dy": -24, "color": "#ccf8ff"}, {"dx": 28, "dy": -12, "color": "#96e8ff"}],
                    "animFx": [
                        {"type": "aurora_ribbon", "dx": 0, "dy": -48, "span": 66, "intensity": 1.0},
                        {"type": "snowfall", "dx": 0, "dy": -36, "span": 64, "count": 12},
                        {"type": "fireflies", "dx": -6, "dy": -14, "rx": 46, "ry": 22, "count": 10, "color": "#e2fbff"},
                    ],
                },
            ],
        },
    )


def build_pack_ice(pub: Path) -> list[dict]:
    return [
        craft_polar_icebreaker_harbor(pub),
        craft_blue_ice_hotspring_valley(pub),
        craft_frozen_mammoth_glacier(pub),
        craft_aurora_reindeer_sleigh_post(pub),
        craft_glacial_whale_breach(pub),
    ]
